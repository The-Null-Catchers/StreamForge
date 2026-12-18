# StreamForge: engineering case study

## Problem and user

A developer building a video product needs uploads that survive real networks, processing that survives worker restarts, and playback that only the right people can reach. StreamForge is that backend plus a dashboard: a user uploads a source file, real FFprobe and FFmpeg workers turn it into adaptive HLS, and the video plays through short-lived signed playback tokens. The saved result is a ready video, stored in private object storage, with renditions, a poster and analytics.

## Decision 1: a PostgreSQL outbox in front of the job queue

When an upload completes, the API must change the video's state and start the first worker stage. Writing to PostgreSQL and then enqueueing in Redis are two separate writes, so a crash or a Redis error between them leaves either a video that never processes or a job for a state change that never committed.

StreamForge writes the state change and an outbox row in one PostgreSQL transaction. A dispatcher claims rows with `FOR UPDATE SKIP LOCKED`, enqueues them into BullMQ with deterministic job IDs and only then marks them dispatched, so a dispatcher crash after enqueueing re-sends the same ID, which BullMQ ignores while the job is retained. Each worker stage commits its checkpoint and the next stage's outbox row together, and a reconciler returns dispatched rows whose job has disappeared from Redis to the queue (`tests/outbox-reconcile.test.ts`).

**Alternative considered:** enqueue directly from the API request. It is simpler and has lower latency, but it makes Redis part of the durability boundary, and Redis here is a work queue, not the record. The outbox costs a dispatcher loop and some delay. It is still not exactly-once: recovering from total Redis data loss requires replaying outbox rows deliberately ([architecture](architecture.md)).

## Decision 2: direct-to-storage multipart uploads, verified on the server

Large sources should not pass through the API process. In the default path the browser hashes the file with a WebAssembly SHA-256 implementation, asks the API to sign one `UploadPart` URL per 8 MiB part, and `PUT`s the bytes straight to object storage. It records each part's ETag in a `localStorage` manifest. The API never trusts the client's checksum: after completion the probe worker re-hashes the whole stored object and rejects a mismatch before any processing.

**Alternative considered:** proxy every byte through the API, which is still offered as a fallback and is the path used when the browser cannot reach the storage host. It is easier to deploy (no storage CORS, no CSP changes) and the server sees every part, but every upload then consumes API bandwidth and memory. The direct path costs configuration: storage CORS must allow `PUT` from exactly the web origin and expose `ETag`, and the CSP must allow the storage origin ([ADR 0002](adr/0002-direct-upload-cors-and-csp-scoped-to-configured-origins.md)).

## An actual failure: the page dies mid-upload

The browser acceptance suite reproduces the most common upload failure with a real browser and real storage (`tests/e2e/journey.spec.ts`, "direct multipart upload survives an interrupted page"). It holds every part after the first, waits until part 1 is stored and recorded in the manifest, and reloads the page while part 2 is in flight.

What the system does:

1. Object storage holds exactly one part; the held transfer never arrives. The manifest survives the reload.
2. The user selects the same file again. The browser matches it by workspace and SHA-256, shows "Resumed an existing direct upload: 1 of N", and uploads only the missing parts.
3. Across both page sessions each part is stored exactly once (part 1 in the first session, the rest in the second), and the manifest is deleted after completion.
4. The multipart upload is closed, and the stored object has the original file's size and SHA-256. Processing continues to a playable video.

A changed file under the same name does not resume into the old upload, because the manifest key includes the file's hash. The limits: the manifest lives in one browser's storage, so resuming from another device starts again; hashing cannot pause instantly; and this has been verified against development MinIO in Chromium only, not AWS S3 or Cloudflare R2.

The [73-second recording](evidence/streamforge-acceptance-run.mp4) shows this run at commit `9ad4976`. The [status page](status.md#browser-acceptance-suite) lists what the suite does and does not cover.
