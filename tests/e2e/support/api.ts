import type { Page } from "@playwright/test";
import { BASE_URL, PASSWORD } from "./env.js";
import { verificationLink } from "./mailpit.js";

export type ApiResult = { status: number; body: any };

/** Calls the public API through the same reverse proxy the browser uses. */
export async function api(
  path: string,
  options: { token?: string; method?: string; body?: unknown } = {},
): Promise<ApiResult> {
  const response = await fetch(`${BASE_URL}/api/v1${path}`, {
    method: options.method ?? (options.body === undefined ? "GET" : "POST"),
    headers: {
      ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    // Non-JSON bodies (playlists, segments) are returned as text.
  }
  return { status: response.status, body };
}

/** The browser session's current access token (the web app keeps it in sessionStorage). */
export const pageToken = (page: Page) =>
  page.evaluate(() => sessionStorage.getItem("sf_access") ?? "");

/**
 * Registers and verifies a second account without the UI, still through the
 * real verification email: the token is taken from the Mailpit link and
 * submitted to the same endpoint the web page calls.
 */
export async function verifiedAccount(email: string) {
  const registered = await api("/auth/register", { body: { email, password: PASSWORD } });
  if (registered.status !== 201) throw Error(`register ${registered.status}: ${JSON.stringify(registered.body)}`);
  const link = new URL(await verificationLink(email));
  const verified = await api("/auth/verify", { body: { token: link.searchParams.get("verify") } });
  if (verified.status !== 200) throw Error(`verify ${verified.status}`);
  const login = await api("/auth/login", { body: { email, password: PASSWORD } });
  if (login.status !== 200) throw Error(`login ${login.status}`);
  return login.body.accessToken as string;
}
