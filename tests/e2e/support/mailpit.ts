import { expect } from "@playwright/test";
import { MAILPIT_URL } from "./env.js";

type Summary = { ID: string; Subject: string; To: { Address: string }[] };

/**
 * Waits for the real verification email that the API sent through SMTP to
 * Mailpit and returns the link it contains. Uses Mailpit's HTTP API on the
 * internal Compose network; nothing is read from the database.
 */
export async function verificationLink(email: string) {
  let message: Summary | undefined;
  await expect
    .poll(
      async () => {
        const query = encodeURIComponent(`to:"${email}" subject:"Verify your StreamForge email"`);
        const response = await fetch(`${MAILPIT_URL}/api/v1/search?query=${query}`);
        if (!response.ok) return 0;
        const body = (await response.json()) as { messages: Summary[] };
        message = body.messages.find((m) => m.To.some((to) => to.Address === email));
        return message ? 1 : 0;
      },
      { message: `verification email for ${email}`, timeout: 30_000, intervals: [250, 500, 1000] },
    )
    .toBe(1);
  const response = await fetch(`${MAILPIT_URL}/api/v1/message/${message!.ID}`);
  const { Text } = (await response.json()) as { Text: string };
  const link = /(https?:\/\/[^\s]+\/\?verify=[A-Za-z0-9_-]+)/.exec(Text)?.[1];
  if (!link)
    throw Error(`No verification link in email body: ${Text.replace(/([?&](verify|reset|invite)=)[^\s&]+/g, "$1…")}`);
  return link;
}
