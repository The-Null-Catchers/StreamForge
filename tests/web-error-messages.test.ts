import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { ERROR_MESSAGES, readableError } from "../apps/web/lib/errors.js";

async function apiSources(dir = "apps/api/src"): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await apiSources(path)));
    else if (entry.name.endsWith(".ts")) files.push(path);
  }
  return files;
}

test("every API error code thrown without a human message has dashboard wording", async () => {
  const bare = new Set<string>();
  const call = /new ApiError\(\s*\d{3},\s*"([A-Z0-9_]+)"\s*(,)?/g;
  for (const file of await apiSources()) {
    for (const match of (await readFile(file, "utf8")).matchAll(call)) {
      if (!match[2]) bare.add(match[1]);
    }
  }
  assert.ok(bare.size > 50, "the scan found the API's error codes");
  const missing = [...bare].filter((code) => !ERROR_MESSAGES[code]).sort();
  assert.deepEqual(missing, [], "add these codes to apps/web/lib/errors.ts");
});

test("readable errors replace bare codes and keep human messages", () => {
  assert.match(
    readableError(403, {
      code: "EMAIL_NOT_VERIFIED",
      message: "EMAIL_NOT_VERIFIED",
    }),
    /^Verify your email address/,
  );
  assert.equal(
    readableError(400, {
      code: "WORKSPACE_CONFIRMATION_MISMATCH",
      message: "Type the exact workspace name to confirm deletion.",
    }),
    "Type the exact workspace name to confirm deletion.",
  );
  assert.equal(
    readableError(404, { code: "SOMETHING_NEW", message: "SOMETHING_NEW" }),
    "That item no longer exists.",
  );
  assert.equal(readableError(502, undefined), ERROR_MESSAGES.INTERNAL_ERROR);
  assert.equal(
    readableError(429, {}),
    "Too many requests. Wait a moment and try again.",
  );
});

test("validation errors name the first invalid field instead of raw JSON", () => {
  const zod = JSON.stringify(
    [
      {
        code: "too_small",
        path: ["password"],
        message: "Too small: expected string to have >=12 characters",
      },
    ],
    null,
    2,
  );
  assert.equal(
    readableError(400, { code: "VALIDATION_ERROR", message: zod }),
    "Some fields are invalid. password: Too small: expected string to have >=12 characters",
  );
  assert.equal(
    readableError(400, { code: "VALIDATION_ERROR", message: "not json" }),
    ERROR_MESSAGES.VALIDATION_ERROR,
  );
});

test("the dashboard API client shows readable errors", async () => {
  const source = await readFile("apps/web/lib/api.ts", "utf8");
  assert.match(source, /readableError\(r\.status, failed\.error\)/);
  assert.doesNotMatch(source, /body\.error\?\.message/);
});
