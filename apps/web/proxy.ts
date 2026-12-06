import { NextRequest, NextResponse } from "next/server";
import { directUploadOrigin } from "./lib/storage-origin";

function nonce() {
  return crypto.randomUUID().replaceAll("-", "");
}

function contentSecurityPolicy(nonceValue: string, allowEmbedding: boolean) {
  const frameAncestors = allowEmbedding ? "*" : "'self'";
  // Direct multipart uploads PUT parts to presigned object-storage URLs.
  const storage = directUploadOrigin({
    S3_ENDPOINT: process.env.S3_ENDPOINT,
    S3_BUCKET: process.env.S3_BUCKET,
    S3_FORCE_PATH_STYLE: process.env.S3_FORCE_PATH_STYLE,
  });
  return [
    "default-src 'self'",
    // 'wasm-unsafe-eval' lets hash-wasm compile its SHA-256 module (upload
    // integrity hashing). It does not allow JavaScript eval.
    `script-src 'self' 'nonce-${nonceValue}' 'strict-dynamic' 'wasm-unsafe-eval'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src 'self' ws: wss:${storage ? ` ${storage}` : ""}`,
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${frameAncestors}`,
    // Only meaningful for an HTTPS deployment. On plain-HTTP development it
    // would rewrite presigned http:// storage URLs to https:// and break
    // direct uploads.
    ...(process.env.WEB_ORIGIN?.startsWith("https:") ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

export function proxy(request: NextRequest) {
  const nonceValue = nonce();
  const allowEmbedding = request.nextUrl.pathname.startsWith("/embed/");
  const csp = contentSecurityPolicy(nonceValue, allowEmbedding);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonceValue);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      source:
        "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
    },
  ],
};
