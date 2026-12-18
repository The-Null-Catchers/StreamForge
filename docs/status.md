# Capability matrix and verification scope

This document distinguishes code that performs real work from design groundwork and future work. It is not a claim that every item in the original product brief is finished.

| Area          | Current implementation                                                                                                       | Remaining work                                                                                          |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Auth          | Registration, verification/reset email, rotating refresh families, sessions/logout APIs, nonce-based CSP and browser security headers | External auth/security review |
| Workspaces    | Membership roles, member-management UI, owner-only role/remove API, atomic owner transfer with single-owner DB invariant, invitation email delivery/link acceptance, pending-invite review/revocation, owner-only rename API/UI, owner-confirmed workspace tombstoning with immediate access/integration revocation, configurable restore grace period with owner-only restore and video-state restoration, recoverable-workspace settings UX, automatic retention expiry with durable media cleanup scheduling and membership purge, audit/notification API | Hosted retention-policy administration and optional compliance export before purge |
| Uploads       | Real 8 MiB proxy chunks with checksums/resume/retry/pause/cancel, tus 1.0 creation/HEAD/PATCH/termination compatibility, direct S3-compatible multipart creation/presigned parts/completion/abort, browser direct-upload UX with local multipart resume manifests, exact final-size validation and end-to-end SHA verification in the media probe | Wider tus client interoperability testing and cross-device direct-upload resume |
| Media         | Real FFprobe, source-aware H.264/AAC HLS, selectable data-saver/balanced/high-quality transcoding profiles with profile-aware compute accounting, multitrack AAC HLS alternate-audio renditions with language/title metadata, production CMAF/fMP4 packaging with `init.mp4` + `.m4s` media fragments for video and alternate audio, object-store MIME metadata for HLS/CMAF/video/audio assets, generated poster, owner/editor-selected poster frame regeneration, production sprite-sheet timeline previews with signed WebVTT `#xywh` playback, reusable FFmpeg sprite CLI, readiness verification that parses every stored HLS/CMAF media playlist and checks every referenced fragment/init object before a video becomes ready, and bounded post-readiness integrity rescans that quarantine corrupted media and notify the workspace | Automated media repair/reprocessing after integrity quarantine |
| Reliability   | Durable outbox with completion acknowledgements and Redis-loss reconciliation, idempotent stages, leases, backoff, timeouts, progress, soft-delete cleanup, periodic stale worker-temp janitor, dedicated media/control worker pools, ledger reconciliation, paginated object-store output inventory reconciliation, and cursor-based periodic ready-media health scans | Pool autoscaling and per-queue SLO tuning |
| Playback      | Signed MPEG-TS and CMAF playlist/segment access, signed alternate-audio playlist delivery, signed `EXT-X-MEDIA` and `EXT-X-MAP` URI rewriting, current-state delete revocation, automatic token renewal, HLS.js CMAF-first playback with native-HLS compatibility fallback, signed sprite-sheet timeline preview requests/crops, HLS alternate-audio discovery and in-player track switching with language labels, shared-embed subtitle metadata, per-video embed origin restrictions, ABR/manual HLS.js, seek/speed/PiP, keyboard, saved position | Mobile subtitle/audio-track selection |
| Library       | API-driven grid/table plus dedicated advanced-library UI with search, status/privacy, date range, duration range, resolution-height range, latest/oldest/duration/size sorting, pagination and per-workspace saved filter presets | Optional server-synced/shared presets and richer facet counts |
| Analytics     | Playback events/dedupe, plays, unique viewers, watch time, completion %, startup timing, buffering metrics, active viewers/live quality split, BullMQ daily rollups, dashboard charts, and coarse privacy-safe device/browser/OS breakdown | Privacy-safe country aggregation and longer-term aggregate retention tuning |
| Developer     | Hashed scoped keys, HMAC webhook retries/history/resend, OpenAPI 3.1 contract served by API and CI-validated, self-contained publish-ready TypeScript SDK with npm-pack validation and tagged release workflow | Actual npm publication/registry ownership and delivery to a real external HTTPS webhook receiver |
| Quotas        | Source-byte reservation, video-count enforcement, exact monthly uploaded-byte enforcement with serialized workspace accounting, current output-storage enforcement across HLS/thumbnails with per-video accounting, deterministic monthly encode-second reservations for processing compute, output-byte ledger reconciliation plus direct object-store byte reconciliation, live concurrency limits, monthly live-minute enforcement, owner quota administration API/page and idempotent live-session accounting | Hosted-plan entitlement integration |
| Notifications | Verification/reset email, in-app ready/failure messages, idempotent 80/90/100% quota warnings reset by billing period or quota change, and media-integrity quarantine alerts | Media-status email, per-user read state, push |
| Observability | JSON logs, dependency readiness, worker heartbeat, HTTP/process metrics, BullMQ queue gauges, processing/live/storage gauges, Prometheus alert rules, provisioned Grafana dashboard, workspace-admin Operations console, output accounting drift reporting | External alert routing, SLO dashboards and centralized log aggregation |
| Flutter       | Source login/workspaces/cache/resumable foreground upload/HLS/progress/basic analytics                                       | Platform generation and device verification, OS background transfers, subtitles, alternate audio, push, SSE |
| Advanced      | Chapters API/UI, ordered playlists, versions/review, transcript search, Whisper-compatible transcription, transcript-grounded AI helpers, authenticated RTMP/SRT ingest, automatic live-to-VOD, redundant primary/backup ingest, FFmpeg multi-bitrate live HLS, configurable DVR and failover webhooks | Speaker diarization/translation, multi-region ingest, hardware-accelerated live transcoding and origin/CDN failover |

## Local verification

- TypeScript checks and Next.js production build are run during implementation.
- Unit tests cover permissions, no-upscale profiles, configurable profile ladders, chunk boundaries, integrity/HMAC verification, replay window, Arabic subtitle conversion, production sprite delegation, signed sprite playback URLs, WebVTT `#xywh` crop rendering, packaging-time preview asset requirements, alternate-audio HLS master contracts, player audio-track switching, CMAF/fMP4 packaging contracts, signed CMAF/audio URI delivery, CMAF readiness gating, persisted CMAF media MIME types, paginated object-store output reconciliation, deep stored-media playlist reference verification, and post-readiness media-health quarantine contracts.
- Real FFmpeg tests generate a short 720p clip, produce renditions, decode each playlist, generate poster/sprite preview assets, process a silent small source, and validate a two-track English/Arabic source through both MPEG-TS HLS and CMAF/fMP4 packaging. The sprite scaler is exercised against real FFmpeg to prevent aspect-ratio rounding from overflowing fixed preview cells.
- The Docker stack test covers real services and the core API/media workflow. Consult the repository's current CI status; local build success alone does not prove Docker startup.
- Flutter source is not claimed to have passed `flutter analyze` or device tests in an environment without Flutter.

## Browser acceptance suite

`tests/e2e/` runs Playwright 1.65.2 (Chromium, pinned image and digest) inside the Compose network against the real PostgreSQL, Redis, MinIO, Mailpit, API, web app, media workers and FFmpeg. Nothing in the main journey is mocked, and the suite never writes to the database. It runs in the required `stack` CI check ([ADR 0003](adr/0003-browser-acceptance-in-the-required-stack-check.md)).

| Test | What it proves |
| --- | --- |
| Registration and verification | UI registration; login refused with a readable verify-your-email message (API code `EMAIL_NOT_VERIFIED`); the real email is read from Mailpit and its link opened in the browser; the link is single-use; login and workspace creation succeed |
| Direct multipart upload with interruption | 21 MB synthetic video (three 8 MiB parts) uploaded from `/upload` through presigned MinIO URLs. After part 1 is stored the page is reloaded while part 2 is in flight; the same file is reselected and the upload resumes. Each part is uploaded exactly once (browser network log), the browser-read ETag matches MinIO `ListParts`, the resume manifest is removed, the multipart upload is closed, and the stored object's size and SHA-256 equal the source |
| Proxy upload | The API relay path still completes in the browser without contacting storage |
| Real processing | Status moves forward only (`queued` → … → `ready`); the worker's whole-file SHA-256 check passed (`uploads.status = complete`); probe, transcode, thumbnail and packaging jobs completed; metadata is 1280×720 and 12 s; every rendition reached 100% |
| Signed HLS playback | Master and every variant playlist and segment return 200 with the token; playlist durations and FFprobe on the signed master give 12 s; the browser player reports a 12 s duration and advances playback |
| Workspace isolation | A second verified account gets 403/404 for the owner's video, playback, upload, library and usage; cannot start uploads into the owner's workspace or attach its own upload to the owner's video; sign/complete calls on the owner's upload are refused; its library does not show the owner's video; anonymous access is 401 |
| Playback token contract | Token for another video → 403; missing or tampered token → 401; an expired, correctly signed token → 401 (control: same claims, future expiry → 200); the source object is not reachable (400); deleting the video revokes access (404) |
| Accessibility | axe-core (WCAG 2.0/2.1 A and AA rules, no exclusions) on sign-in, registration, upload, library and video detail: no violations |
| Storage CORS | Exactly `WEB_ORIGIN` may send `PUT` preflights; other origins get no CORS headers; `ETag` is exposed |

Remaining limits of this coverage:

- Chromium only. Firefox and WebKit are not run.
- MinIO only. AWS S3 and Cloudflare R2 CORS/ETag behaviour has not been verified.
- The pinned MinIO cannot restrict CORS methods ([ADR 0002](adr/0002-direct-upload-cors-and-csp-scoped-to-configured-origins.md)).
- axe reports two items for manual review: contrast over the sign-in gradient, and `video-caption` (captions exist only when a user uploads subtitles). Screen-reader and keyboard-only walkthroughs have not been performed.
- A developer's browser on the host cannot resolve `minio:9000`, so direct upload works only for browsers on the Compose network with the default `.env` ([ADR 0001](adr/0001-browser-acceptance-inside-the-compose-network.md)). The proxy path works from the host.

## Recorded run — 2026-12-17

[`evidence/streamforge-acceptance-run.mp4`](evidence/streamforge-acceptance-run.mp4) (73 s) records the browser parts of the suite above, with title cards stating what each section checks.

- Commit: `9ad4976040e59efe5689188159f2ac8f0ee0526b` (`main`). Result: 12 of 12 checks passed.
- Browser: Chromium 159.0.8154.6 through Playwright 1.65.2, 1280×720, `slowMo` 250 ms so the steps are visible.
- Storage target: development MinIO (`RELEASE.2025-10-15T17-29-55Z`) in the local Docker Compose stack. **Target-provider verification (AWS S3, Cloudflare R2) has not been run.**
- How it was made: `E2E_RECORD=1` turns on Playwright video and `slowMo` (never in CI). The suite ran from the host against the Compose stack under rootless Podman, with temporary TCP forwarders for MinIO and PostgreSQL and a Chromium host-resolver rule mapping `minio:9000` to the forwarder, instead of the `e2e` container. The per-test videos were joined with FFmpeg; tests with no browser steps (worker processing, token contract, revocation, storage CORS) are named on the cards but not shown.
- Review: every clip was checked frame by frame before publishing. It shows only synthetic `example.test` accounts, masked passwords and the generated test video; no tokens, signed URLs or email links. Playwright videos do not include the address bar.
- Known issue seen in the recording, since fixed: the sign-in form showed the raw API error code `EMAIL_NOT_VERIFIED`. The dashboard now maps every API error code to a sentence (`apps/web/lib/errors.ts`); `tests/web-error-messages.test.ts` fails if the API gains a code without one.

## External release gates still open

- **Webhooks:** delivery to a real, externally reachable HTTPS receiver has not been tested. The worker only delivers to allowlisted public HTTPS hosts with DNS pinning and TLS verification, so a local HTTP receiver cannot prove it, and weakening those checks for tests was rejected.
- **Production object storage:** CORS, ETag exposure and multipart behaviour on the chosen S3/R2 provider.
- **Production mail:** real SMTP delivery of verification and reset emails.

The initial release should be treated as a reviewable implementation of the core workflow, not a certification of production readiness or completion of all six phases.
