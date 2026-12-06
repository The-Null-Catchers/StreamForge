import {
  GetObjectCommand,
  HeadObjectCommand,
  ListMultipartUploadsCommand,
  ListPartsCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import type { Readable } from "node:stream";
import { sha256 } from "./media.js";

/**
 * Read-only inspection of the development object store, used to check what
 * the browser actually wrote. Credentials come from the stack's .env (the
 * runner shares the Compose network; MinIO is never published to the host).
 */
const env = (name: string) => {
  const value = process.env[name];
  if (!value) throw Error(`${name} is required for storage assertions`);
  return value;
};

let client: S3Client | undefined;
const s3 = () =>
  (client ??= new S3Client({
    endpoint: env("S3_ENDPOINT"),
    region: process.env.S3_REGION ?? "us-east-1",
    forcePathStyle: (process.env.S3_FORCE_PATH_STYLE ?? "true") === "true",
    credentials: { accessKeyId: env("S3_ACCESS_KEY"), secretAccessKey: env("S3_SECRET_KEY") },
  }));
const Bucket = () => process.env.S3_BUCKET ?? "streamforge";

export const storageEndpoint = () => new URL(env("S3_ENDPOINT")).origin;

export async function listedParts(key: string, uploadId: string) {
  const result = await s3().send(new ListPartsCommand({ Bucket: Bucket(), Key: key, UploadId: uploadId }));
  return (result.Parts ?? []).map((part) => ({
    partNumber: part.PartNumber!,
    etag: part.ETag!,
    size: Number(part.Size),
  }));
}

export async function openMultipartUploads(key: string) {
  const result = await s3().send(new ListMultipartUploadsCommand({ Bucket: Bucket(), Prefix: key }));
  return (result.Uploads ?? []).map((upload) => upload.UploadId!);
}

export async function objectSize(key: string) {
  const head = await s3().send(new HeadObjectCommand({ Bucket: Bucket(), Key: key }));
  return Number(head.ContentLength);
}

export async function objectSha256(key: string) {
  const object = await s3().send(new GetObjectCommand({ Bucket: Bucket(), Key: key }));
  return sha256(object.Body as Readable);
}
