/**
 * Origin that presigned direct-upload part URLs point at.
 *
 * The API signs multipart part URLs with the same S3 client configuration
 * (`S3_ENDPOINT`, `S3_BUCKET`, `S3_FORCE_PATH_STYLE`), so the browser `fetch`
 * goes to this origin. The Content Security Policy must allow exactly this
 * origin in `connect-src`, or every direct upload is blocked before it
 * reaches storage.
 *
 * Returns null when the endpoint is missing or invalid, in which case the
 * policy stays `'self'`-only and only the proxy upload path works.
 */
export function directUploadOrigin(env: {
  S3_ENDPOINT?: string;
  S3_BUCKET?: string;
  S3_FORCE_PATH_STYLE?: string;
}): string | null {
  if (!env.S3_ENDPOINT) return null;
  let endpoint: URL;
  try {
    endpoint = new URL(env.S3_ENDPOINT);
  } catch {
    return null;
  }
  if (!["http:", "https:"].includes(endpoint.protocol)) return null;
  const pathStyle = (env.S3_FORCE_PATH_STYLE ?? "true") === "true";
  if (pathStyle || !env.S3_BUCKET) return endpoint.origin;
  // Virtual-hosted style: https://{bucket}.{host}
  return `${endpoint.protocol}//${env.S3_BUCKET}.${endpoint.host}`;
}
