# Resumable uploads

StreamForge supports proxy chunks, direct S3-compatible multipart uploads, and tus 1.0. The sequence below describes the proxy chunk protocol. See the [capability matrix](status.md#browser-acceptance-suite) for current browser verification coverage.

## Direct multipart uploads

The browser hashes the file, creates the video and a direct upload session, then for each part asks the API to sign a 15-minute `UploadPart` URL and `PUT`s the bytes straight to object storage. It records each part's `ETag` in a `localStorage` resume manifest. After a reload, reselecting the same file (same workspace and SHA-256) resumes: stored parts are skipped. Completion sends the part list to the API, which completes the multipart upload, checks the final size and queues the probe worker, which re-hashes the whole object against the declared SHA-256 before processing.

Prerequisites, all enforced in the development stack:

- Object-storage CORS allows `PUT` from exactly `WEB_ORIGIN` and exposes `ETag` ([ADR 0002](adr/0002-direct-upload-cors-and-csp-scoped-to-configured-origins.md)).
- The web CSP's `connect-src` includes the storage origin, `script-src` includes `'wasm-unsafe-eval'` for the WebAssembly SHA-256 hasher, and `upgrade-insecure-requests` is only sent for an HTTPS `WEB_ORIGIN`.
- The browser can resolve the presigned URL's host. With the default `.env` that is `minio:9000`, reachable only on the Compose network, so a developer's own browser should use the proxy path.

The API does not record direct-upload parts; the browser manifest and the object store's multipart state are the record until completion.

## Proxy chunk protocol

The default proxy chunk size is exactly 8,388,608 bytes except for the last chunk. Parts are zero-indexed. The server accepts raw `application/octet-stream` with `X-Checksum-Sha256` containing lowercase SHA-256 hex.

```mermaid
sequenceDiagram
  participant Client
  participant API
  participant DB as PostgreSQL
  participant Store as Object storage
  Client->>API: Create upload, total bytes and SHA-256
  API->>DB: Lock workspace, reserve source quota
  loop Each missing part
    Client->>API: PUT part with checksum
    API->>DB: Lock upload row, check expiration and part state
    API->>Store: Persist validated part
    API->>DB: Insert part and increment confirmed bytes
    API-->>Client: Confirmed bytes
  end
  Client->>API: GET upload after interruption
  API-->>Client: Confirmed part numbers and checksums
  Client->>API: Complete
  API->>DB: Finalizing state plus durable outbox event
```

Pause aborts the browser request; a server-confirmed chunk may still finish. Resume fetches confirmed parts and safely replays duplicates. The browser incrementally hashes the source with a WASM SHA-256 implementation, never loading an entire multi-GB file into memory. Upload IDs are persisted locally by workspace plus full checksum; after reload the user reselects the same file. Hashing itself cannot instantly pause, but uploads do not begin after abort.

Identical duplicate parts are accepted without double-counting bytes. A changed checksum at the same index is rejected. Validation checks exact part size, index, expiration, upload state, workspace access, and chunk digest. Completion requires all bytes, then the worker rechecks each stored part and the complete source digest. The source is never trusted merely because a client supplied a checksum.

A failed object write does not insert a DB part. A DB rollback after object creation can leave an orphan at the deterministic part key; retry overwrites that key. Expired/cancelled/deleted videos are queued for prefix cleanup. Expiration applies to unfinished `uploading` sessions; finalizing jobs have their own retry lifecycle.

Maximum source size and duration are separate controls. See the [capability matrix](status.md) for source reservations, generated-output storage limits, and monthly upload and processing quotas. The upload API can cancel before finalization. Video deletion cancels the remaining lifecycle.
