#!/usr/bin/env python3
"""Refuse to publish browser-test results that could contain secrets.

Usage: python3 tests/e2e/scan-artifacts.py e2e-results

CI runs this before uploading e2e-results as a workflow artifact (public on a
public repository). It fails if the directory holds a Playwright trace, HAR,
video or any other archive, or if any text, including the attachments inside
results.json and the data zip embedded in the HTML report, matches a token
pattern. Findings name the pattern and file, never the matched value.
"""
import base64
import io
import json
import re
import sys
import zipfile
from pathlib import Path

PATTERNS = {
    "JWT (access, playback or embed token)": re.compile(r"eyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}"),
    "presigned S3 signature": re.compile(r"X-Amz-Signature=[0-9a-f]{16,}", re.I),
    "presigned S3 credential": re.compile(r"X-Amz-Credential=(?!REDACTED)[A-Za-z0-9%/_-]{8,}", re.I),
    "token query parameter": re.compile(r"[?&](?:token|access_token)=[\w.%-]{20,}"),
    "emailed verify/reset/invite token": re.compile(r"[?&](?:verify|reset|invite)=[\w%-]{20,}"),
    "bearer authorization": re.compile(r"Bearer\s+[\w.-]{20,}"),
    "refresh token field": re.compile(r'"?refreshToken"?\s*[:=]\s*"[\w-]{20,}'),
}
FORBIDDEN_SUFFIXES = {".zip", ".har", ".webm", ".mp4", ".network", ".trace"}
BASE64_BODY = re.compile(r'"body"\s*:\s*"([A-Za-z0-9+/=]{24,})"')
EMBEDDED_ZIP = re.compile(r"data:application/zip;base64,([A-Za-z0-9+/=]+)")


def texts_from(name: str, text: str):
    """Yield (label, text) for the text and any base64 bodies inside it."""
    yield name, text
    for index, body in enumerate(BASE64_BODY.findall(text)):
        try:
            yield f"{name} [attachment {index}]", base64.b64decode(body).decode("utf-8", "replace")
        except ValueError:
            continue


def scan_text(label: str, text: str, findings: list):
    for kind, pattern in PATTERNS.items():
        count = len(pattern.findall(text))
        if count:
            findings.append(f"{label}: {count} × {kind}")


def main(root: Path) -> int:
    if not root.is_dir():
        print(f"{root} does not exist; nothing to scan.")
        return 0
    findings: list = []
    scanned = 0
    for path in sorted(p for p in root.rglob("*") if p.is_file()):
        rel = path.relative_to(root)
        if path.suffix.lower() in FORBIDDEN_SUFFIXES:
            findings.append(f"{rel}: {path.suffix} files (traces, HAR, video, archives) must not be published")
            continue
        if path.suffix.lower() in {".png", ".jpg", ".jpeg"}:
            continue  # failure screenshots; the tested pages render no secrets
        text = path.read_text("utf-8", "replace")
        scanned += 1
        for label, part in texts_from(str(rel), text):
            scan_text(label, part, findings)
        for blob in EMBEDDED_ZIP.findall(text):
            with zipfile.ZipFile(io.BytesIO(base64.b64decode(blob))) as archive:
                for entry in archive.namelist():
                    inner = archive.read(entry).decode("utf-8", "replace")
                    for label, part in texts_from(f"{rel}!{entry}", inner):
                        scan_text(label, part, findings)
    if findings:
        print("Refusing to publish browser-test results:")
        for finding in findings:
            print(f"  - {finding}")
        return 1
    print(f"Scanned {scanned} files in {root}: no traces, archives or token patterns.")
    return 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1] if len(sys.argv) > 1 else "e2e-results")))
