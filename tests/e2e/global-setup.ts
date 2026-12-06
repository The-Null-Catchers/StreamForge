import net from "node:net";
import { generateFixture } from "./support/media.js";

/**
 * 1. Optionally forwards the browser origin (default 127.0.0.1:8080 and
 *    [::1]:8080) to the Compose reverse proxy, so the browser uses exactly
 *    the configured WEB_ORIGIN (`http://localhost:8080`, a secure context)
 *    while running inside the Compose network. Set
 *    `E2E_FORWARD=8080=caddy:80` to enable it.
 * 2. Generates the synthetic source video with FFmpeg.
 */
export default async function globalSetup() {
  const servers: net.Server[] = [];
  const sockets = new Set<net.Socket>();
  const forward = process.env.E2E_FORWARD;
  if (forward) {
    const match = /^(\d+)=([\w.-]+):(\d+)$/.exec(forward);
    if (!match) throw Error(`E2E_FORWARD must look like 8080=caddy:80, got ${forward}`);
    const [, listenPort, host, port] = match;
    for (const address of ["127.0.0.1", "::1"]) {
      const server = net.createServer((client) => {
        const upstream = net.connect(Number(port), host);
        sockets.add(client).add(upstream);
        const close = () => {
          client.destroy();
          upstream.destroy();
          sockets.delete(client);
          sockets.delete(upstream);
        };
        client.on("error", close).on("close", close);
        upstream.on("error", close).on("close", close);
        client.pipe(upstream).pipe(client);
      });
      try {
        await new Promise<void>((resolve, reject) =>
          server.once("error", reject).listen(Number(listenPort), address, resolve),
        );
        servers.push(server);
      } catch (error) {
        // IPv6 loopback may be unavailable in some containers.
        if (address === "127.0.0.1") throw error;
      }
    }
  }

  await generateFixture();

  return async () => {
    for (const socket of sockets) socket.destroy();
    await Promise.all(
      servers.map((server) => new Promise((resolve) => server.close(resolve))),
    );
  };
}
