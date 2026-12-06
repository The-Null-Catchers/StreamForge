import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { directUploadOrigin } from "../apps/web/lib/storage-origin.js";

test("direct-upload origin matches path-style presigned URLs", () => {
  assert.equal(
    directUploadOrigin({
      S3_ENDPOINT: "http://minio:9000",
      S3_BUCKET: "streamforge",
      S3_FORCE_PATH_STYLE: "true",
    }),
    "http://minio:9000",
  );
  assert.equal(
    directUploadOrigin({ S3_ENDPOINT: "https://storage.example.com/ignored/path" }),
    "https://storage.example.com",
  );
});

test("direct-upload origin matches virtual-hosted presigned URLs", () => {
  assert.equal(
    directUploadOrigin({
      S3_ENDPOINT: "https://abc123.r2.cloudflarestorage.com",
      S3_BUCKET: "media",
      S3_FORCE_PATH_STYLE: "false",
    }),
    "https://media.abc123.r2.cloudflarestorage.com",
  );
});

test("direct-upload origin is omitted for missing or unsafe endpoints", () => {
  for (const S3_ENDPOINT of [undefined, "", "not a url", "javascript:alert(1)", "file:///etc"])
    assert.equal(directUploadOrigin({ S3_ENDPOINT }), null);
});

test("web CSP allows exactly the storage origin for direct uploads", async () => {
  const source = await readFile("apps/web/proxy.ts", "utf8");
  assert.match(source, /directUploadOrigin\(\{\s*S3_ENDPOINT: process\.env\.S3_ENDPOINT/);
  assert.match(source, /connect-src 'self' ws: wss:\$\{storage \? ` \$\{storage\}` : ""\}/);
  assert.doesNotMatch(source, /connect-src[^;]*\*/);
});

test("web CSP allows WebAssembly compilation for upload hashing, not eval", async () => {
  const source = await readFile("apps/web/proxy.ts", "utf8");
  assert.match(source, /script-src 'self' 'nonce-\$\{nonceValue\}' 'strict-dynamic' 'wasm-unsafe-eval'/);
  assert.doesNotMatch(source, /'unsafe-eval'/);
});

test("web CSP upgrades insecure requests only for an HTTPS web origin", async () => {
  const source = await readFile("apps/web/proxy.ts", "utf8");
  assert.match(
    source,
    /process\.env\.WEB_ORIGIN\?\.startsWith\("https:"\) \? \["upgrade-insecure-requests"\] : \[\]/,
  );
});
