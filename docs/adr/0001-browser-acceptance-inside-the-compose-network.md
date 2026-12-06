# 0001. Run browser acceptance tests inside the Compose network

- **Date:** 2026-12-04
- **Status:** Proposed

## Context

The browser journey (registration, emailed verification, direct multipart
upload, processing, signed HLS playback) touches every service. Two addresses
the browser must reach are only meaningful inside the Compose network:

- Presigned multipart part URLs are signed for `S3_ENDPOINT`
  (`http://minio:9000`). The signature covers the host, so the URL cannot be
  rewritten, and `minio` does not resolve on the host.
- Mailpit's API (`mailpit:8025`) holds the real verification email.

At the same time the browser must use the configured `WEB_ORIGIN`
(`http://localhost:8080`): CORS, CSP, embed checks and the emailed links are
all built from it, and `localhost` is a secure context (required by
`crypto.subtle`, which the proxy upload path uses).

Publishing MinIO, PostgreSQL or Redis on the host just for tests would widen
the development attack surface and would not match how the stack is meant to
run.

## Decision

Run Playwright in a dedicated `e2e` Compose service (profile `test`) built
from the pinned image `mcr.microsoft.com/playwright:v1.65.2-noble` (by
digest) plus FFmpeg, attached to the internal network.

- Playwright's global setup listens on `127.0.0.1:8080` and `[::1]:8080`
  inside the runner and forwards raw TCP to `caddy:80`
  (`E2E_FORWARD=8080=caddy:80`). The browser therefore loads exactly
  `http://localhost:8080`, the configured origin, and reaches `minio:9000`
  and `mailpit:8025` through the network's own DNS.
- The source video is generated at runtime with FFmpeg; no media is
  committed.
- The suite never writes to PostgreSQL (its query helper refuses non-`SELECT`
  statements). Accounts are verified through the emailed link, and videos
  reach `ready` only through the real workers. Read-only queries and S3
  `ListParts`/`HeadObject`/`GetObject` are used to check what the browser
  and workers really did.
- Cleanup goes through the public API (workspace tombstoning). Every run uses
  unique account and workspace names, so repeated runs against one stack do
  not collide.

## Alternatives considered

- **Browser on the host, MinIO published on a host port.** Requires
  `S3_ENDPOINT` to be reachable under the same host name from both the API
  container and the host browser (for example via `/etc/hosts` edits) and
  exposes storage. Rejected.
- **A public presign endpoint (`S3_PUBLIC_ENDPOINT`) routed through Caddy.**
  Would also fix direct upload for a developer's host browser (see
  consequences), but it is a product change with its own security review.
  Deferred, not rejected.
- **Use `http://caddy` as the test origin.** Not a secure context, so
  `crypto.subtle` is unavailable and the test would diverge from real use.
  Rejected.
- **Chromium `--host-resolver-rules`.** Can remap host names but not ports,
  so it cannot map `localhost:8080` to `caddy:80`. Rejected.

## Consequences and risks

- The runner image is about 2 GB, and pulling it adds time to the first CI
  run on a fresh runner.
- The browser and `@playwright/test` versions must change together: the
  image tag, its digest and the exact version in `package.json` are pinned
  as a set.
- The suite covers what a browser *inside* the network sees. A developer's
  browser on the host still cannot resolve `minio`, so the direct-upload
  path does not work from the host with the default `.env`; the proxy path
  does. This is a known local-development limitation, documented in
  `docs/upload-system.md`.
- Provider behaviour (AWS S3, Cloudflare R2) is not covered: the run proves
  MinIO only.

## References

- `docker-compose.yml` (`e2e` service), `infra/docker/Dockerfile` (`e2e` target)
- `tests/e2e/global-setup.ts`, `tests/e2e/support/`
- [ADR 0002](0002-direct-upload-cors-and-csp-scoped-to-configured-origins.md), [ADR 0003](0003-browser-acceptance-in-the-required-stack-check.md)
