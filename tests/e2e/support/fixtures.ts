import { test as base, expect } from "@playwright/test";

export type BrowserLog = {
  consoleErrors: string[];
  failedRequests: string[];
  cspViolations: string[];
};

/**
 * Records browser console errors, CSP violations and failed requests for
 * every test, attaches them to the report, and fails the test on any CSP
 * violation (a blocked request would otherwise surface only as a vague
 * upload or playback error).
 */
export const test = base.extend<{ browserLog: BrowserLog }>({
  browserLog: [
    async ({ page }, use, testInfo) => {
      const log: BrowserLog = { consoleErrors: [], failedRequests: [], cspViolations: [] };
      // Violations the app catches (for example a blocked WebAssembly.compile)
      // never reach the console on their own; report every one.
      await page.addInitScript(() =>
        document.addEventListener("securitypolicyviolation", (event) =>
          console.error(
            `Content Security Policy violation: ${event.effectiveDirective} blocked ${event.blockedURI || "inline"}`,
          ),
        ),
      );
      page.on("console", (message) => {
        if (message.type() !== "error") return;
        // Drop query strings: presigned URLs and tokens must not reach reports.
        const text = message.text().replace(/(https?:\/\/[^\s'"?]+)\?[^\s'"]*/g, "$1?…");
        log.consoleErrors.push(text);
        if (/Content Security Policy/i.test(text)) log.cspViolations.push(text);
      });
      page.on("pageerror", (error) => log.consoleErrors.push(`pageerror: ${error.message}`));
      page.on("requestfailed", (request) =>
        log.failedRequests.push(
          `${request.method()} ${redact(request.url())} ${request.failure()?.errorText ?? ""}`,
        ),
      );
      await use(log);
      await testInfo.attach("browser-log.json", {
        body: JSON.stringify(log, null, 2),
        contentType: "application/json",
      });
      expect(log.cspViolations, "Content Security Policy violations").toEqual([]);
    },
    { auto: true },
  ],
});

/** Strips signed query strings (tokens, S3 signatures) before logging URLs. */
export function redact(url: string) {
  const parsed = new URL(url);
  for (const key of [...parsed.searchParams.keys()])
    if (/token|signature|credential|security/i.test(key)) parsed.searchParams.set(key, "REDACTED");
  return parsed.toString();
}

export { expect };
