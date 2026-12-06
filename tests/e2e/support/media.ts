import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import type { Readable } from "node:stream";
import { FIXTURE, FIXTURE_DIR } from "./env.js";

/** Matches the API's default 8 MiB multipart part size. */
export const PART_SIZE = 8 * 1024 * 1024;

function run(command: string, args: string[]) {
  return new Promise<string>((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    child.stdout.on("data", (b) => (out += b));
    child.stderr.on("data", (b) => (err += b));
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0
        ? resolve(out)
        : // stderr can echo signed input URLs; drop query strings.
          reject(Error(`${command} exited ${code}: ${err.replace(/(https?:\/\/[^\s?]+)\?\S*/g, "$1?…")}`)),
    );
  });
}

/**
 * Generates a synthetic 12 s 1280x720 H.264/AAC MP4 (FFmpeg test pattern and
 * a sine tone). A constant 14 Mb/s video bitrate makes it ~21 MB, i.e. three
 * 8 MiB multipart parts. No video binary is committed to the repository.
 */
export async function generateFixture() {
  await mkdir(FIXTURE_DIR, { recursive: true });
  const seconds = String(FIXTURE.durationSeconds);
  await run("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-y",
    "-f", "lavfi", "-i", `testsrc2=size=${FIXTURE.width}x${FIXTURE.height}:rate=30:duration=${seconds}`,
    "-f", "lavfi", "-i", `sine=frequency=440:sample_rate=48000:duration=${seconds}`,
    "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p",
    "-b:v", "14M", "-minrate", "14M", "-maxrate", "14M", "-bufsize", "28M",
    "-x264-params", "nal-hrd=cbr",
    "-c:a", "aac", "-b:a", "128k",
    "-movflags", "+faststart", "-fflags", "+bitexact", "-shortest",
    FIXTURE.path,
  ]);
  const { size } = await stat(FIXTURE.path);
  if (size <= 2 * PART_SIZE)
    throw Error(`Fixture is ${size} bytes; it must span at least three ${PART_SIZE}-byte parts`);
}

export async function sha256(stream: Readable) {
  const digest = createHash("sha256");
  for await (const chunk of stream) digest.update(chunk as Buffer);
  return digest.digest("hex");
}

export const fixtureSha256 = () => sha256(createReadStream(FIXTURE.path));
export const fixtureSize = async () => (await stat(FIXTURE.path)).size;

/** Duration in seconds as decoded by FFprobe (works on HLS URLs too). */
export async function probeDuration(input: string) {
  const out = await run("ffprobe", [
    "-v", "error",
    "-show_entries", "format=duration",
    "-of", "default=noprint_wrappers=1:nokey=1",
    input,
  ]);
  return Number(out.trim());
}
