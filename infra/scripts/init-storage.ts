import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketCorsCommand,
} from "@aws-sdk/client-s3";
import { storage } from "../../packages/shared/src/storage.js";
import { config } from "../../packages/config/src/index.js";
let ready = false;
for (let attempt = 0; attempt < 60; attempt++) {
  try {
    await storage.client.send(
      new CreateBucketCommand({ Bucket: config.S3_BUCKET }),
    );
    ready = true;
    break;
  } catch (error) {
    const name = (error as { name: string }).name;
    if (name === "BucketAlreadyOwnedByYou" || name === "BucketAlreadyExists") {
      await storage.client.send(
        new HeadBucketCommand({ Bucket: config.S3_BUCKET }),
      );
      ready = true;
      break;
    }
    if (attempt === 59) throw error;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}
if (!ready) throw Error("Storage did not become ready");

// Browser direct multipart uploads PUT parts to presigned URLs and must read
// each part's ETag. Allow exactly the configured web origin. CORS grants no
// access by itself: every request still needs a valid signature, and the
// bucket stays private.
const webOrigin = new URL(config.WEB_ORIGIN).origin;
try {
  await storage.client.send(
    new PutBucketCorsCommand({
      Bucket: config.S3_BUCKET,
      CORSConfiguration: {
        CORSRules: [
          {
            AllowedOrigins: [webOrigin],
            AllowedMethods: ["PUT"],
            AllowedHeaders: ["content-type"],
            ExposeHeaders: ["ETag"],
            MaxAgeSeconds: 600,
          },
        ],
      },
    }),
  );
} catch (error) {
  // The pinned MinIO community release has no bucket CORS API (501). It uses
  // the server-wide MINIO_API_CORS_ALLOW_ORIGIN set in docker-compose.yml.
  if ((error as { name: string }).name !== "NotImplemented") throw error;
}

// Verify the policy the store actually enforces, whichever mechanism set it.
async function preflight(origin: string) {
  const response = await fetch(
    `${new URL(config.S3_ENDPOINT).origin}/${config.S3_BUCKET}/cors-check?partNumber=1&uploadId=check`,
    {
      method: "OPTIONS",
      headers: { Origin: origin, "Access-Control-Request-Method": "PUT" },
    },
  );
  return response.headers.get("access-control-allow-origin");
}
if ((await preflight(webOrigin)) !== webOrigin)
  throw Error(`Object storage CORS does not allow PUT from ${webOrigin}`);
const foreign = await preflight("https://cors-check.invalid");
if (foreign !== null)
  throw Error(`Object storage CORS is too wide: it allows ${foreign}`);

console.log(`Private development bucket is ready. Direct-upload CORS: ${webOrigin} only.`);
storage.client.destroy();
