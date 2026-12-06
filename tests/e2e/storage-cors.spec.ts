import { test, expect } from "@playwright/test";
import { storageEndpoint } from "./support/storage.js";

/**
 * The development bucket's CORS policy (infra/scripts/init-storage.ts) must
 * allow exactly WEB_ORIGIN. The journey spec proves the positive path in a
 * real browser; these checks prove the origin policy is not wider. The pinned
 * MinIO release cannot restrict CORS methods (see docs/adr/0002).
 */
const bucket = process.env.S3_BUCKET ?? "streamforge";
const webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:8080";

async function preflight(origin: string, method: string) {
  const response = await fetch(
    `${storageEndpoint()}/${bucket}/workspaces/cors-probe/source.bin?partNumber=1&uploadId=probe`,
    {
      method: "OPTIONS",
      headers: { Origin: origin, "Access-Control-Request-Method": method },
    },
  );
  return {
    status: response.status,
    allowOrigin: response.headers.get("access-control-allow-origin"),
    allowMethods: response.headers.get("access-control-allow-methods") ?? "",
  };
}

test("storage CORS allows the web origin to PUT parts", async () => {
  const result = await preflight(webOrigin, "PUT");
  expect(result.status).toBeLessThan(300);
  expect(result.allowOrigin).toBe(webOrigin);
  expect(result.allowMethods).toContain("PUT");
});

test("storage CORS rejects every other origin", async () => {
  for (const origin of ["http://evil.example", "http://localhost:8081", "https://localhost:8080", "null"]) {
    const result = await preflight(origin, "PUT");
    expect(result.allowOrigin, origin).toBeNull();
  }
});

test("storage responses expose ETag to the web origin", async () => {
  // An unsigned PUT is refused (403), but the CORS response headers show what
  // a signed response exposes to browser JavaScript.
  const response = await fetch(`${storageEndpoint()}/${bucket}/workspaces/cors-probe/source.bin`, {
    method: "PUT",
    headers: { Origin: webOrigin },
    body: "x",
  });
  expect(response.status).toBe(403);
  expect(response.headers.get("access-control-allow-origin")).toBe(webOrigin);
  expect(response.headers.get("access-control-expose-headers")?.toLowerCase()).toContain("etag");
});
