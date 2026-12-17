import { SignJWT } from "jose";
import { randomUUID } from "node:crypto";
import { test, expect } from "./support/fixtures.js";
import { api, pageToken, verifiedAccount } from "./support/api.js";
import { expectNoSeriousViolations } from "./support/axe.js";
import { closeDb, query } from "./support/db.js";
import {
  BASE_URL,
  FIXTURE,
  PASSWORD,
  RUN_ID,
  testEmail,
} from "./support/env.js";
import { verificationLink } from "./support/mailpit.js";
import {
  PART_SIZE,
  fixtureSha256,
  fixtureSize,
  probeDuration,
} from "./support/media.js";
import {
  listedParts,
  objectSha256,
  objectSize,
  openMultipartUploads,
  storageEndpoint,
} from "./support/storage.js";

/**
 * One synthetic user's complete journey against the real stack:
 * registration → emailed verification → login → workspace → direct
 * multipart upload → interruption and page reload → resume → FFmpeg
 * processing → signed HLS playback, followed by isolation, signature and
 * accessibility checks that reuse the processed video.
 *
 * Serial: each test depends on the state the previous one produced.
 */
test.describe.configure({ mode: "serial" });

const owner = {
  email: testEmail("owner"),
  workspace: `E2E owner ${RUN_ID}`,
  workspaceId: "",
};
const intruder = {
  email: testEmail("intruder"),
  workspace: `E2E intruder ${RUN_ID}`,
  workspaceId: "",
  token: "",
};
let ownerToken = "";
let videoId = "";
let uploadId = "";
let objectKey = "";

test.afterAll(async () => {
  // Deterministic cleanup through the public API: tombstone both workspaces
  // (their media is then removed by the retention cleanup).
  for (const [token, id, name] of [
    [ownerToken, owner.workspaceId, owner.workspace],
    [intruder.token, intruder.workspaceId, intruder.workspace],
  ] as const) {
    if (!token || !id) continue;
    const deleted = await api(`/workspaces/${id}`, {
      token,
      method: "DELETE",
      body: { confirmation: name },
    });
    expect(deleted.status, `cleanup: delete workspace ${name}`).toBe(202);
  }
  await closeDb();
});

async function signIn(page: import("@playwright/test").Page, email: string) {
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in to your workspace" }).click();
}

test("registration requires the emailed verification link before login", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await expectNoSeriousViolations(page, testInfo, "sign-in");

  await page.getByRole("button", { name: "Create an account" }).click();
  await expect(
    page.getByRole("heading", { name: "Create your account." }),
  ).toBeVisible();
  await expectNoSeriousViolations(page, testInfo, "register");
  await page.getByLabel("Email address").fill(owner.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Check your email to verify your account",
  );

  // Login is refused until the address is verified.
  await signIn(page, owner.email);
  await expect(page.getByRole("status")).toContainText(
    "Verify your email address before signing in",
  );
  await expect(page.getByRole("status")).not.toContainText(
    "EMAIL_NOT_VERIFIED",
  );
  expect(await pageToken(page)).toBe("");

  // Open the link from the real email delivered to Mailpit.
  const link = await verificationLink(owner.email);
  expect(
    new URL(link).origin,
    "verification link points at the web origin",
  ).toBe(new URL(BASE_URL).origin);
  // Navigate from page script: page.goto(link) would record the tokenized URL
  // as a report step title.
  await page.evaluate((href) => window.location.assign(href), link);
  await expect(page.getByRole("status")).toContainText(
    "Email verified. You can sign in.",
  );
  await expect(page).toHaveURL(`${BASE_URL}/`); // the token is removed from the address bar

  // The link is single-use.
  const reuse = await api("/auth/verify", {
    body: { token: new URL(link).searchParams.get("verify") },
  });
  expect(reuse.status).toBe(400);

  await signIn(page, owner.email);
  await expect(
    page.getByRole("heading", { name: "Create your first workspace" }),
  ).toBeVisible();
  ownerToken = await pageToken(page);
  expect(ownerToken).not.toBe("");

  page.once("dialog", (dialog) => dialog.accept(owner.workspace));
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.locator(".topbar strong")).toHaveText(owner.workspace);
  const workspaces = await api("/workspaces", { token: ownerToken });
  owner.workspaceId = workspaces.body.find(
    (w: { name: string }) => w.name === owner.workspace,
  ).id;
  expect(owner.workspaceId).toMatch(/^[0-9a-f-]{36}$/);
});

test("direct multipart upload survives an interrupted page and resumes without re-sending parts", async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  const storage = storageEndpoint();
  const expectedParts = Math.ceil((await fixtureSize()) / PART_SIZE);
  expect(expectedParts).toBeGreaterThanOrEqual(3);

  // Every storage PUT that completes, by browser page session.
  let session = 1;
  const completedPuts: {
    part: number;
    status: number;
    session: number;
    etag: string | null;
  }[] = [];
  page.on("requestfinished", async (request) => {
    const url = new URL(request.url());
    if (request.method() !== "PUT" || url.origin !== storage) return;
    const response = await request.response();
    completedPuts.push({
      part: Number(url.searchParams.get("partNumber")),
      status: response?.status() ?? 0,
      session,
      etag: (await response?.allHeaders())?.etag ?? null,
    });
  });
  // Hold every part after the first while session 1 runs, so the reload
  // interrupts a real in-flight transfer. Held requests are never forwarded.
  let holdLaterParts = true;
  await page.route(
    (url) => url.origin === storage,
    async (route) => {
      const part = Number(
        new URL(route.request().url()).searchParams.get("partNumber"),
      );
      if (holdLaterParts && route.request().method() === "PUT" && part >= 2)
        return;
      await route.continue();
    },
  );

  await page.goto("/");
  await signIn(page, owner.email);
  await expect(page.locator(".topbar strong")).toHaveText(owner.workspace);
  ownerToken = await pageToken(page);
  await page.goto("/upload");
  await expect(page.getByLabel("Workspace")).toHaveValue(owner.workspaceId);
  await expect(page.getByLabel("Upload path")).toHaveValue("direct");
  await expectNoSeriousViolations(page, testInfo, "upload");

  await page.getByLabel("Source video").setInputFiles(FIXTURE.path);
  await page.getByRole("button", { name: "Start upload" }).click();

  // Wait until the browser has stored part 1 (with its ETag) in its manifest.
  const manifest = await (
    await page.waitForFunction(
      () => {
        const key = Object.keys(localStorage).find((k) =>
          k.startsWith("sf_direct_upload_"),
        );
        const value = key ? JSON.parse(localStorage.getItem(key)!) : null;
        return value?.parts?.length >= 1 ? value : null;
      },
      null,
      { timeout: 60_000 },
    )
  ).jsonValue();
  uploadId = manifest.uploadId;
  videoId = manifest.videoId;
  expect(manifest.parts).toHaveLength(1);
  expect(manifest.parts[0].partNumber).toBe(1);
  expect(manifest.parts[0].size).toBe(PART_SIZE);
  // ETag is readable by browser JavaScript (CORS ExposeHeaders) ...
  expect(manifest.parts[0].etag).toMatch(/^"[0-9a-f]{32}"$/);

  const upload = await api(`/uploads/${uploadId}`, { token: ownerToken });
  expect(upload.status).toBe(200);
  expect(upload.body).toMatchObject({
    upload_mode: "direct",
    status: "uploading",
    workspace_id: owner.workspaceId,
  });
  objectKey = upload.body.object_key;
  expect(objectKey).toBe(
    `workspaces/${owner.workspaceId}/videos/${videoId}/source/source.bin`,
  );
  // ... and matches what object storage recorded for the part.
  expect(await listedParts(objectKey, upload.body.multipart_upload_id)).toEqual(
    [{ partNumber: 1, etag: manifest.parts[0].etag, size: PART_SIZE }],
  );

  // Interrupt: reload the page while part 2 is in flight.
  await page.reload();
  session = 2;
  holdLaterParts = false;
  expect(
    await listedParts(objectKey, upload.body.multipart_upload_id),
  ).toHaveLength(1);
  const survived = await page.evaluate(
    () =>
      Object.keys(localStorage).filter((k) => k.startsWith("sf_direct_upload_"))
        .length,
  );
  expect(survived, "the resume manifest survives the reload").toBe(1);

  // Resume by selecting the identical file again.
  await page.getByLabel("Source video").setInputFiles(FIXTURE.path);
  await page.getByRole("button", { name: "Start upload" }).click();
  await expect(
    page.getByText("Resumed an existing direct upload: 1 of"),
  ).toBeVisible();
  await expect(page.getByText(/Upload complete\. Processing with/)).toBeVisible(
    { timeout: 90_000 },
  );

  const okPuts = completedPuts.filter((p) => p.status === 200);
  expect(
    okPuts.map((p) => p.part).sort((a, b) => a - b),
    "each part is uploaded exactly once",
  ).toEqual(Array.from({ length: expectedParts }, (_, i) => i + 1));
  expect(okPuts.filter((p) => p.session === 1).map((p) => p.part)).toEqual([1]);
  expect(
    okPuts.every((p) => p.etag),
    "storage returned an ETag for every part",
  ).toBe(true);

  // The manifest is removed after completion.
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((k) =>
        k.startsWith("sf_direct_upload_"),
      ),
    ),
  ).toEqual([]);

  // Storage holds exactly the original bytes, and the multipart upload is closed.
  expect(await openMultipartUploads(objectKey)).not.toContain(
    upload.body.multipart_upload_id,
  );
  expect(await objectSize(objectKey)).toBe(await fixtureSize());
  expect(await objectSha256(objectKey)).toBe(await fixtureSha256());
  testInfo.annotations.push({
    type: "upload",
    description: `${expectedParts} parts, upload ${uploadId}`,
  });
});

test("the proxy upload path still completes in the browser", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const storage = storageEndpoint();
  let storagePuts = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).origin === storage) storagePuts++;
  });
  await page.goto("/");
  await signIn(page, owner.email);
  await expect(page.locator(".topbar strong")).toHaveText(owner.workspace);
  await page.goto("/upload");
  await page.getByLabel("Upload path").selectOption("proxy");
  await page.getByLabel("Source video").setInputFiles(FIXTURE.path);
  const created = page.waitForResponse(
    (r) =>
      r.request().method() === "POST" &&
      new URL(r.url()).pathname === "/api/v1/videos",
  );
  await page.getByRole("button", { name: "Start upload" }).click();
  const proxyVideoId = (await (await created).json()).id as string;
  await expect(page.getByText(/Upload complete\. Processing with/)).toBeVisible(
    { timeout: 90_000 },
  );
  expect(
    storagePuts,
    "proxy uploads never contact storage from the browser",
  ).toBe(0);
  const proxyUpload = await query<{
    upload_mode: string;
    status: string;
    uploaded_bytes: string;
  }>(
    "SELECT upload_mode, status, uploaded_bytes FROM uploads WHERE video_id=$1",
    [proxyVideoId],
  );
  expect(proxyUpload).toEqual([
    {
      upload_mode: "proxy",
      status: expect.stringMatching(/^(finalizing|complete)$/),
      uploaded_bytes: String(await fixtureSize()),
    },
  ]);
  // Remove it so the rest of the journey sees exactly one video.
  expect(
    (
      await api(`/videos/${proxyVideoId}`, {
        token: ownerToken,
        method: "DELETE",
      })
    ).status,
  ).toBeLessThan(300);
});

test("real FFprobe/FFmpeg workers verify the source and take the video to ready", async () => {
  test.setTimeout(300_000);
  const seen: string[] = [];
  await expect
    .poll(
      async () => {
        const { body } = await api(`/videos/${videoId}`, { token: ownerToken });
        if (seen.at(-1) !== body.status) seen.push(body.status);
        if (body.status === "failed")
          throw Error(`processing failed: ${body.error_code}`);
        return body.status;
      },
      { timeout: 280_000, intervals: [500, 1000] },
    )
    .toBe("ready");
  const order = [
    "uploading",
    "queued",
    "probing",
    "processing",
    "packaging",
    "ready",
  ];
  const indices = seen.map((status) => order.indexOf(status));
  expect(
    indices.every((i) => i >= 0),
    `known states: ${seen.join(" → ")}`,
  ).toBe(true);
  expect(
    [...indices].sort((a, b) => a - b),
    `forward-only transitions: ${seen.join(" → ")}`,
  ).toEqual(indices);

  const { body: video } = await api(`/videos/${videoId}`, {
    token: ownerToken,
  });
  // The worker's own whole-file SHA-256 check passed: the upload is complete
  // and the video carries the verified checksum.
  expect(video.checksum).toBe(await fixtureSha256());
  const [upload] = await query(
    "SELECT status, uploaded_bytes FROM uploads WHERE id=$1",
    [uploadId],
  );
  expect(upload).toEqual({
    status: "complete",
    uploaded_bytes: String(await fixtureSize()),
  });

  // Durable jobs for every media stage completed.
  const jobs = await query<{ queue: string; status: string }>(
    "SELECT queue, status FROM processing_jobs WHERE video_id=$1",
    [videoId],
  );
  for (const queue of [
    "media-probe",
    "video-transcode",
    "thumbnail-generation",
    "hls-packaging",
  ])
    expect(jobs, `${queue} job`).toContainEqual({ queue, status: "complete" });

  // FFprobe metadata and the source-aware rendition ladder.
  expect(video.metadata.width).toBe(FIXTURE.width);
  expect(video.metadata.height).toBe(FIXTURE.height);
  expect(
    Math.abs(video.metadata.duration - FIXTURE.durationSeconds),
  ).toBeLessThan(0.2);
  const names = (video.renditions as { name: string; height: number }[]).map(
    (r) => r.name,
  );
  expect(names).toContain("720p");
  for (const rendition of video.renditions) {
    expect(rendition.height).toBeLessThanOrEqual(FIXTURE.height);
    expect(video.progress[rendition.name], `${rendition.name} progress`).toBe(
      100,
    );
  }
});

test("signed HLS renditions are complete and play in the browser with the source duration", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const playback = await api(`/videos/${videoId}/playback`, {
    token: ownerToken,
  });
  expect(playback.status).toBe(200);
  expect(new URL(playback.body.url).origin).toBe(new URL(BASE_URL).origin);
  const master = await fetch(playback.body.url);
  expect(master.status).toBe(200);
  expect(master.headers.get("cache-control")).toBe("private, no-store");
  const variants = (await master.text())
    .split("\n")
    .filter((line) => line && !line.startsWith("#"));
  const { body: video } = await api(`/videos/${videoId}`, {
    token: ownerToken,
  });
  // Assert on counts and booleans: printing a signed URL in a failure message
  // would put its token in the report.
  expect(variants.length).toBe(video.renditions.length);

  for (const variant of variants) {
    expect(
      variant.includes("?token="),
      "nested playlist URIs carry the playback token",
    ).toBe(true);
    const variantUrl = new URL(variant, playback.body.url);
    const playlist = await fetch(variantUrl);
    expect(playlist.status).toBe(200);
    const text = await playlist.text();
    const segments = text
      .split("\n")
      .filter((line) => line && !line.startsWith("#"));
    const duration = [...text.matchAll(/#EXTINF:([\d.]+)/g)].reduce(
      (sum, m) => sum + Number(m[1]),
      0,
    );
    expect(
      Math.abs(duration - FIXTURE.durationSeconds),
      `${variantUrl.pathname} duration`,
    ).toBeLessThan(0.5);
    expect(segments.length).toBeGreaterThan(0);
    for (const segment of segments) {
      const response = await fetch(new URL(segment, variantUrl));
      expect(response.status, segment.split("?")[0]).toBe(200);
      expect((await response.arrayBuffer()).byteLength).toBeGreaterThan(0);
    }
  }
  // FFprobe decodes the signed master playlist end to end.
  expect(
    Math.abs(
      (await probeDuration(playback.body.url)) - FIXTURE.durationSeconds,
    ),
  ).toBeLessThan(0.5);

  // The browser player loads the signed stream and reports the duration.
  const mediaRequests: number[] = [];
  page.on("response", (response) => {
    if (response.url().includes(`/api/v1/media/${videoId}/`))
      mediaRequests.push(response.status());
  });
  await page.goto("/");
  await signIn(page, owner.email);
  await page.getByRole("button", { name: new RegExp(FIXTURE.title) }).click();
  const player = page.locator("video");
  await expect(player).toBeVisible();
  await expect
    .poll(() => player.evaluate((v: HTMLVideoElement) => v.duration), {
      timeout: 30_000,
    })
    .toBeGreaterThan(FIXTURE.durationSeconds - 0.5);
  expect(
    await player.evaluate((v: HTMLVideoElement) => v.duration),
  ).toBeLessThan(FIXTURE.durationSeconds + 0.5);
  await player.evaluate((v: HTMLVideoElement) => {
    v.muted = true;
    return v.play();
  });
  await expect
    .poll(() => player.evaluate((v: HTMLVideoElement) => v.currentTime), {
      timeout: 30_000,
    })
    .toBeGreaterThan(1);
  expect(mediaRequests.length).toBeGreaterThan(0);
  expect(
    mediaRequests.every((status) => status === 200),
    `media responses: ${mediaRequests.join(",")}`,
  ).toBe(true);
});

test("another account cannot read the private video or attach uploads to another workspace", async ({
  page,
}) => {
  intruder.token = await verifiedAccount(intruder.email);
  const workspace = await api("/workspaces", {
    token: intruder.token,
    body: { name: intruder.workspace },
  });
  expect(workspace.status).toBe(201);
  intruder.workspaceId = workspace.body.id;
  const as = (path: string, method?: string, body?: unknown) =>
    api(path, { token: intruder.token, method, body });

  // Reads.
  for (const path of [
    `/videos/${videoId}`,
    `/videos/${videoId}/playback`,
    `/videos?workspaceId=${owner.workspaceId}`,
    `/uploads/${uploadId}`,
    `/workspaces/${owner.workspaceId}/usage`,
  ])
    expect([403, 404], path).toContain((await as(path)).status);
  expect((await api(`/videos/${videoId}`)).status, "anonymous").toBe(401);

  // Upload into the owner's workspace, or attach to the owner's video.
  const ownDraft = await as("/videos", "POST", {
    workspaceId: intruder.workspaceId,
    title: "intruder draft",
    privacy: "private",
  });
  expect(ownDraft.status).toBe(201);
  const ownerDraft = await api("/videos", {
    token: ownerToken,
    body: {
      workspaceId: owner.workspaceId,
      title: "owner draft",
      privacy: "private",
    },
  });
  expect(ownerDraft.status).toBe(201);
  const source = {
    filename: "x.mp4",
    mimeType: "video/mp4",
    totalSize: PART_SIZE + 1,
    checksum: "a".repeat(64),
  };
  for (const path of ["/uploads", "/uploads/direct"]) {
    expect([403, 404]).toContain(
      (
        await as(path, "POST", {
          ...source,
          workspaceId: owner.workspaceId,
          videoId: ownDraft.body.id,
        })
      ).status,
    );
    expect([403, 404]).toContain(
      (
        await as(path, "POST", {
          ...source,
          workspaceId: owner.workspaceId,
          videoId: ownerDraft.body.id,
        })
      ).status,
    );
    expect(
      (
        await as(path, "POST", {
          ...source,
          workspaceId: intruder.workspaceId,
          videoId: ownerDraft.body.id,
        })
      ).status,
    ).toBe(409);
  }
  expect([403, 404]).toContain(
    (await as(`/uploads/${uploadId}/direct/parts/1/sign`, "POST", {})).status,
  );
  expect([403, 404]).toContain(
    (
      await as(`/uploads/${uploadId}/direct/complete`, "POST", {
        parts: [{ partNumber: 1, etag: '"x"' }],
      })
    ).status,
  );
  const untouched = await api(`/videos/${ownerDraft.body.id}`, {
    token: ownerToken,
  });
  expect(untouched.body).toMatchObject({
    status: "draft",
    workspace_id: owner.workspaceId,
  });
  expect(
    (await api(`/videos/${videoId}`, { token: ownerToken })).body.status,
  ).toBe("ready");

  // The intruder's library in the browser does not show the owner's video.
  await page.goto("/");
  await signIn(page, intruder.email);
  await expect(page.locator(".topbar strong")).toHaveText(intruder.workspace);
  await expect(
    page.getByRole("heading", { name: "intruder draft" }),
  ).toBeVisible();
  await expect(page.getByText(FIXTURE.title)).toHaveCount(0);
});

test("playback tokens are scoped to one video, signed and expiring", async () => {
  const playback = (
    await api(`/videos/${videoId}/playback`, { token: ownerToken })
  ).body;
  const media = (id: string, path: string, token?: string) =>
    fetch(
      `${BASE_URL}/api/v1/media/${id}/${path}${token === undefined ? "" : `?token=${encodeURIComponent(token)}`}`,
    );

  expect((await media(videoId, "hls/master.m3u8", playback.token)).status).toBe(
    200,
  );
  expect(
    (await media(randomUUID(), "hls/master.m3u8", playback.token)).status,
    "other video",
  ).toBe(403);
  expect((await media(videoId, "hls/master.m3u8")).status, "no token").toBe(
    401,
  );
  const [header, payload, signature] = playback.token.split(".");
  const tampered = `${header}.${payload}.${signature.slice(0, -4)}${signature.slice(-4) === "AAAA" ? "BBBB" : "AAAA"}`;
  expect(
    (await media(videoId, "hls/master.m3u8", tampered)).status,
    "tampered",
  ).toBe(401);
  // Only generated renditions are reachable; the original source is not.
  expect(
    (await media(videoId, "source/source.bin", playback.token)).status,
    "source object",
  ).toBe(400);

  // Expiry: a correctly signed token whose exp has passed is rejected,
  // while the same claims with a future exp are accepted (control).
  const { body: video } = await api(`/videos/${videoId}`, {
    token: ownerToken,
  });
  const secret = new TextEncoder().encode(process.env.PLAYBACK_SECRET);
  const sign = (exp: number) =>
    new SignJWT({
      videoId,
      sessionId: playback.sessionId,
      prefix: video.output_prefix,
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("streamforge")
      .setAudience("playback")
      .setIssuedAt(exp - 120)
      .setExpirationTime(exp)
      .sign(secret);
  const now = Math.floor(Date.now() / 1000);
  expect(
    (await media(videoId, "hls/master.m3u8", await sign(now + 60))).status,
    "control",
  ).toBe(200);
  expect(
    (await media(videoId, "hls/master.m3u8", await sign(now - 1))).status,
    "expired",
  ).toBe(401);
});

test("accessibility baseline: library and video detail", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await signIn(page, owner.email);
  await expect(
    page.getByRole("heading", { name: /Video library/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: new RegExp(FIXTURE.title) }),
  ).toBeVisible();
  await expectNoSeriousViolations(page, testInfo, "library");
  await page.getByRole("button", { name: new RegExp(FIXTURE.title) }).click();
  await expect(page.locator("video")).toBeVisible();
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => v.readyState),
    )
    .toBeGreaterThan(0);
  await expectNoSeriousViolations(page, testInfo, "video-detail");
});

test("deleting the video revokes signed playback immediately", async () => {
  const playback = (
    await api(`/videos/${videoId}/playback`, { token: ownerToken })
  ).body;
  const master = `${BASE_URL}/api/v1/media/${videoId}/hls/master.m3u8?token=${encodeURIComponent(playback.token)}`;
  expect((await fetch(master)).status).toBe(200);
  expect(
    (await api(`/videos/${videoId}`, { token: ownerToken, method: "DELETE" }))
      .status,
  ).toBeLessThan(300);
  expect((await fetch(master)).status).toBe(404);
});
