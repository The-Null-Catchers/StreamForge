# Glossary

Terms used in StreamForge's code, API and documentation. Terms introduced by
the browser acceptance suite are marked *(e2e)*.

## Accounts and access

| Term | Definition |
|------|------------|
| **Workspace** | The unit of ownership. Videos, uploads, keys, webhooks and quotas belong to one workspace. |
| **Role** | A member's permission level in a workspace: `viewer`, `editor`, `admin` or `owner`. Exactly one owner at a time. |
| **Scoped API key** | A random key, stored as a SHA-256 hash, limited to listed scopes such as `uploads:write`. |
| **Verification link** | `PUBLIC_URL/?verify=<token>`, emailed at registration. One use, expires after one hour. Login returns `EMAIL_NOT_VERIFIED` until it's used. |
| **Mailpit** | The local SMTP sink and web inbox for development and tests. Never used in production. |
| **Tombstoning** | Owner-confirmed workspace deletion. Access is revoked immediately; media cleanup follows after the restore grace period. |

## Uploads

| Term | Definition |
|------|------------|
| **Upload session** | An `uploads` row tracking one source file: size, SHA-256, mode, status and expiry. |
| **Proxy upload** | Upload path where the browser sends 8 MiB chunks to the API, which validates each chunk's SHA-256 and writes it to storage. Works without storage CORS. |
| **Direct multipart upload** | Upload path where the browser sends parts straight to S3-compatible storage through presigned URLs, then asks the API to complete the multipart upload. Default in `/upload`. |
| **tus** | The tus 1.0 resumable-upload protocol, offered for compatible clients. |
| **Part** | One 8,388,608-byte piece of a multipart upload (the last may be smaller). Direct-upload parts are numbered from 1, proxy chunks from 0. |
| **Presigned URL** | A short-lived (15-minute) storage URL whose query string carries a signature for exactly one operation, such as uploading part *n*. |
| **ETag** | The identifier storage returns for each uploaded part. The browser must read it to complete the upload, so storage CORS must expose it. |
| **Resume manifest** | The browser's `localStorage` record (`sf_direct_upload_<workspace>_<sha256>`) of a direct upload's ID and the parts already stored, with their ETags. Reselecting the same file after a reload resumes from it. Removed once the upload completes. |
| **Whole-file integrity check** | The probe worker re-reads the stored source and compares its size and SHA-256 with what the client declared before any processing. |
| **Direct-upload origin** | The origin presigned part URLs use, derived from `S3_ENDPOINT`, `S3_BUCKET` and `S3_FORCE_PATH_STYLE`. It is the only extra origin the CSP allows in `connect-src` ([ADR 0002](adr/0002-direct-upload-cors-and-csp-scoped-to-configured-origins.md)). |
| **CORS preflight** | The browser's `OPTIONS` request asking storage whether an origin may send a `PUT`. Development MinIO answers yes only for `WEB_ORIGIN`. |

## Processing and playback

| Term | Definition |
|------|------------|
| **Outbox** | PostgreSQL rows written in the same transaction as a state change, then dispatched to BullMQ. Makes job creation durable. |
| **Processing job** | A `processing_jobs` row for one stage: `media-probe`, `video-transcode`, `thumbnail-generation` or `hls-packaging`. |
| **Video status** | `draft` → `uploading` → `queued` → `probing` → `processing` → `packaging` → `ready`, or `failed`. Only the workers set `ready`. |
| **Rendition** | One encoded quality level, such as `720p`. The **ladder** is source-aware: it never upscales. |
| **Transcoding profile** | `data_saver`, `balanced` or `quality`. Chooses the ladder and bitrates. |
| **Output prefix (generation)** | `outputs/<uuid>/` under a video. Each processing attempt writes to a new prefix, and playback tokens are bound to it. |
| **HLS master / variant playlist** | `master.m3u8` lists one variant playlist per rendition. Each variant lists its media segments. |
| **CMAF** | fMP4 packaging (`init.mp4` plus `.m4s` fragments), served alongside MPEG-TS HLS. |
| **Playback token** | A JWT (audience `playback`) scoped to one video and output prefix, expiring after `PLAYBACK_TTL_SECONDS`. Appended to every playlist, segment, poster and subtitle URL. |
| **Embed bootstrap token** | A separate JWT used by shared embeds to obtain playback tokens, optionally bound to allowed parent origins. |

## Webhooks

| Term | Definition |
|------|------------|
| **Webhook allowlist** | `WEBHOOK_ALLOWED_HOSTS`: exact HTTPS hostnames an operator has approved as destinations. |
| **DNS pinning** | The worker resolves the destination once, rejects non-public addresses, and connects to the checked address while keeping TLS hostname verification. |
| **Delivery signature** | `v1=` HMAC-SHA256 of `timestamp.body` with the endpoint's secret. |

## Testing and verification

| Term | Definition |
|------|------------|
| **Integration suite** | `tests/stack.integration.ts`: API-level workflow against the real Compose services. |
| **Browser acceptance suite** *(e2e)* | `tests/e2e/`: Playwright tests that drive a real browser against the real Compose stack, with nothing mocked in the main journey. Runs in the required `stack` CI check ([ADR 0003](adr/0003-browser-acceptance-in-the-required-stack-check.md)). |
| **E2E runner** *(e2e)* | The `e2e` Compose service (pinned Playwright image plus FFmpeg) attached to the internal network ([ADR 0001](adr/0001-browser-acceptance-inside-the-compose-network.md)). |
| **Origin forwarder** *(e2e)* | A TCP forwarder in the runner from `localhost:8080` to `caddy:80`, so the browser uses exactly `WEB_ORIGIN`. |
| **Synthetic fixture** *(e2e)* | A 12-second, 1280×720 H.264/AAC test pattern generated with FFmpeg at run time, spanning three multipart parts. No video is committed. |
| **Held part** *(e2e)* | A storage `PUT` the test deliberately keeps in flight, so reloading the page interrupts a real transfer. |
| **Serious / critical violation** *(e2e)* | An axe-core finding with those impact levels on a WCAG 2.0/2.1 A or AA rule. These fail the suite. |
| **Release gate** | A check that must pass before a deployment is called ready, such as delivering to a real external HTTPS webhook receiver. See [status](status.md). |
