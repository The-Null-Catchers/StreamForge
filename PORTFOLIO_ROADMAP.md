# StreamForge portfolio roadmap

Baseline reviewed on November 17, 2026. Repository roadmap published on November 18, 2026.

This roadmap applies to this repository and follows the shared Null Catchers portfolio plan. Verify the documented state against the current code and runs before starting work.

**Estimated initial demo effort** 30–50 hours for a developer familiar with the project. The estimate excludes external reviews, store accounts, target environment setup, and later milestones.

## Project priorities

**Documented state** The project implements resumable uploads, direct multipart and tus, FFmpeg, HLS/CMAF, audio tracks, subtitles, and analytics. Full browser coverage, Flutter verification, and external providers remain milestones.

**P0 — Demo** Verify signup, email verification, direct upload recovery, and playback with a generated or owned test video. Check uploaded hashes, output media, CORS, and ETag on the target store.

**P1 — Validation and depth** Change quality, audio, and subtitles. Verify token renewal and revocation after deletion. If a test HTTPS hook receiver is available, measure retry after a transient failure. Report processing and playback startup under a known setup.

**P2 — Later** Consider integrity-quarantine recovery, mobile parity, and live streaming. Full RTMP/SRT support is outside the first VOD demo.

**Acceptance criteria** Retry creates one upload, readiness requires all segments, authorized playback resumes after renewal, and deletion revokes access according to the published contract.

**Demo scenario** Upload → disconnect → resume → transcode → change quality or subtitles → webhook. [Capability Matrix](https://github.com/The-Null-Catchers/StreamForge/blob/main/docs/status.md), [Uploads](https://github.com/The-Null-Catchers/StreamForge/blob/main/docs/upload-system.md).

## Next milestones

The [upload guide](docs/upload-system.md) and [feature status](docs/status.md) document direct upload and file size and hash checks.

1. [x] Use a generated video, disconnect after the first part uploads, and resume in the same browser. Match the original size and hash. *(Automated: `tests/e2e/journey.spec.ts`, Chromium, development MinIO.)*
2. [x] Check CORS and ETag in the test store. Wait for readiness and verify playback starts and shows the right duration. *(Automated against development MinIO; S3/R2 not verified.)*
3. [x] Record the run with browser, storage target, and SHA. Document whether target-provider verification has run. *(A reviewed 73 s [recording](docs/evidence/streamforge-acceptance-run.mp4) of commit `9ad4976` on Chromium 159 and development MinIO, described in [feature status](docs/status.md#recorded-run--2026-12-17). Target-provider verification against S3/R2 has **not** run; that remains a release gate.)*

## Portfolio acceptance checklist

- [ ] Another person can reproduce the primary workflow from a clean checkout using the README and test credentials or fixtures.
- [ ] The demo tells one complete story with a defined user, problem, and saved result.
- [x] Tests cover the main flow, an important failure, and access boundaries when multiple accounts are involved. *(Browser suite: full journey, interrupted upload, cross-account isolation, playback-token rejection.)*
- [ ] Demo data is labeled synthetic and reproducible. Review screenshots and recordings for secrets and customer data.
- [ ] Include four to six real screenshots where appropriate, a 60–120 second recording, and working links. Identify the revision used for capture.
- [x] The README describes implemented capabilities, setup, architecture, limits, tests, and the demo.
- [x] A short case study explains two engineering decisions, a considered alternative, and how the system handles an actual failure. *(See the [case study](docs/case-study.md): the outbox and direct uploads, each with the alternative, and an upload interrupted by a page reload.)*
- [ ] Release evidence records the commit SHA, CI, prerequisites, and limits. Performance data includes workload, hardware, and method.
- [ ] Licensing and contributor attribution are settled before distribution. Choose the license for each repository individually.

A hosted demo is optional. Code execution, server administration, and secret management can be demonstrated through a recording and a reproducible isolated environment. Keep public demo access scoped to the activities it needs.

## Status update (December 2026)

Branch `claude/streamforge-browser-e2e` adds the browser acceptance suite to the required `stack` check and fixes the defects it found on `main`:

- The dashboard returned 502 through Caddy: the web container inherited `PORT=4000` from `.env`.
- No page hydrated: the nonce CSP blocked every prerendered Next.js script.
- Every browser upload failed: the CSP blocked the WebAssembly SHA-256 hasher.
- Direct upload was blocked by `connect-src`, and on plain HTTP `upgrade-insecure-requests` rewrote storage URLs to HTTPS.
- Development MinIO reflected any origin for CORS.
- Contrast and missing-label accessibility failures.
- Owner workspace deletion, restore and retention purge always failed (500): their audit insert bound one parameter to a `uuid` and a `text` column.

Still open: S3/R2 provider verification, an external HTTPS webhook receiver, a recording, screenshots, reproduction by another person, and licensing.

## Implementation and follow-up

- Break P0 into tasks with expected behavior, acceptance criteria, and a suitable test.
- Verify existing functionality first. Update this plan when evidence tied to a commit or PR closes a milestone.
- Record the fixture source, the revision used for evidence, and the tested limits.
- Review the final diff and verify required checks for its exact SHA before merging. Follow branch protection.
- For documentation-only changes with no applicable workflow, verify content and links and record the checks actually performed.
- Tie performance, security, and readiness claims to supporting evidence.
