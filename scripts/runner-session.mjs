import { join } from "node:path";
import { createLogger, createServer } from "vite";

const directory = process.env.ORUMAI_SESSION_DIR;
if (!directory) throw new Error("Start the website session with oru runner.");

const host = "127.0.0.1";
const logger = createLogger();
// Only the readiness message goes to the runner's stdout.
const server = await createServer({
  cacheDir: join(directory, "vite"),
  server: { host, port: 0, strictPort: true },
  customLogger: { ...logger, info: (message) => console.error(message) },
});

const closed = Promise.withResolvers();
const stop = () => closed.resolve();
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
process.stdin.once("end", stop);
process.stdin.once("error", stop);
process.stdin.resume();

try {
  await server.listen();
  const address = server.httpServer?.address();
  if (!address || typeof address === "string")
    throw new Error("Vite did not start a local development server.");
  const url = "http://" + host + ":" + address.port;
  const response = await fetch(url);
  await response.body?.cancel();
  if (!response.ok)
    throw new Error("The homepage returned HTTP " + response.status);
  console.log(
    JSON.stringify({
      type: "ready",
      version: 1,
      env: { ORUMAI_SESSION_URL: url },
      browser: { engine: "headless-shell", url, readySelector: "main h1" },
    }),
  );
  await closed.promise;
} finally {
  await server.close();
}
