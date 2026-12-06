# 0002. Scope direct-upload CORS and CSP to the configured origins

- **Date:** 2026-12-04
- **Status:** Proposed

## Context

In a browser direct multipart upload, the page at `WEB_ORIGIN` sends each
8 MiB part with `fetch(PUT)` to a presigned URL on the object store and must
read the part's `ETag` to complete the upload. Three things have to agree:

1. The web app's Content Security Policy must allow the storage origin in
   `connect-src`. Before this change it was `'self' ws: wss:`, so the browser
   blocked every part upload and direct upload could not work at all.
2. The store's CORS policy must allow `WEB_ORIGIN` to `PUT` and must expose
   `ETag`.
3. That policy should allow nothing more than it needs.

Measured against the pinned development MinIO
(`RELEASE.2025-10-15T17-29-55Z`):

- `PutBucketCors` returns `501 NotImplemented`. Per-bucket CORS cannot be
  configured.
- By default MinIO reflects **any** `Origin` with
  `Access-Control-Allow-Credentials: true`, for every method.
- `MINIO_API_CORS_ALLOW_ORIGIN` restricts origins server-wide. Methods cannot
  be restricted.

## Decision

- **CSP:** `apps/web/proxy.ts` adds exactly one origin to `connect-src`, the
  origin that presigned URLs use, derived from `S3_ENDPOINT`, `S3_BUCKET` and
  `S3_FORCE_PATH_STYLE` (`apps/web/lib/storage-origin.ts`, unit-tested).
  There are no wildcards. If the endpoint is missing or isn't http(s), the
  policy stays `'self'`.
- **Development MinIO:** set `MINIO_API_CORS_ALLOW_ORIGIN` to `${WEB_ORIGIN}`
  in `docker-compose.yml`.
- **Initializer:** `infra/scripts/init-storage.ts` first tries a bucket CORS
  rule (`WEB_ORIGIN`, `PUT`, header `content-type`, expose `ETag`) for stores
  that support it, and accepts `NotImplemented`. It then **verifies the
  policy the store actually enforces** with two preflights. It fails, and
  stops the stack, if `WEB_ORIGIN` cannot `PUT` or if a foreign origin is
  allowed.

## Alternatives considered

- **Leave MinIO's reflect-everything default.** Signatures still protect the
  objects, but any site could drive credentialed cross-origin requests at the
  store. Rejected.
- **A wildcard (`*`) in CSP `connect-src` or in CORS.** Rejected. The task
  forbids it, and it would remove the protection both policies exist for.
- **Proxy-only uploads.** These already exist as the compatibility path, but
  they would drop the main reason for direct upload: keeping large bodies off
  the API. Rejected as the default.
- **A different MinIO build or another S3 emulator with bucket CORS.** This
  would change the storage image, licensing review and behaviour for a single
  feature. Deferred.

## Consequences and risks

- With the pinned MinIO, `WEB_ORIGIN` may also send preflighted `GET`,
  `DELETE` and similar requests. These still require valid signatures, which
  are only issued for part uploads. The limitation is recorded here and in
  `docs/storage.md`.
- Production stores (S3, R2) need their own bucket CORS configured by the
  operator. The initializer's checks only run against the development store.
  No provider-specific verification has been done.
- If `WEB_ORIGIN` changes, MinIO must be recreated to pick up the new
  allow-list, and the initializer will fail until it is.

## References

- `apps/web/proxy.ts`, `apps/web/lib/storage-origin.ts`,
  `tests/direct-upload-csp.test.ts`
- `infra/scripts/init-storage.ts`, `docker-compose.yml` (`minio`)
- `tests/e2e/storage-cors.spec.ts`, `tests/e2e/journey.spec.ts`
- MinIO `MINIO_API_CORS_ALLOW_ORIGIN` server setting
