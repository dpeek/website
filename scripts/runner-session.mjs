import { spawn } from "node:child_process";
import { once } from "node:events";
import { join } from "node:path";

const directory = process.env.ORUMAI_SESSION_DIR;
if (!directory) throw new Error("Start the website session with oru runner.");

const host = "127.0.0.1";
const server = spawn(
  "wrangler",
  [
    "dev",
    "--env=",
    "--local",
    "--live-reload",
    "--ip",
    host,
    "--port",
    "0",
    "--inspector-ip",
    host,
    "--inspector-port",
    "0",
    "--persist-to",
    join(directory, "state"),
  ],
  {
    env: {
      ...process.env,
      WRANGLER_LOG_PATH: join(directory, "logs"),
      WRANGLER_REGISTRY_PATH: join(directory, "registry"),
      WRANGLER_SEND_METRICS: "false",
    },
    // Wrangler announces the assigned port over IPC. Its CLI output belongs in session.log.
    stdio: ["ignore", 2, 2, "ipc"],
  },
);

let stopping = false;
function stop() {
  stopping = true;
  server.kill("SIGTERM");
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
process.stdin.once("end", stop);
process.stdin.once("error", stop);
process.stdin.resume();

server.once("message", async (message) => {
  try {
    const { event, ip, port } = JSON.parse(message);
    if (
      event !== "DEV_SERVER_READY" ||
      ip !== host ||
      !Number.isInteger(port) ||
      port <= 0
    )
      throw new Error("Wrangler did not report a local development server.");
    const url = `http://${host}:${port}`;
    const response = await fetch(url);
    await response.body?.cancel();
    if (!response.ok)
      throw new Error(`The homepage returned HTTP ${response.status}.`);
    if (!stopping)
      console.log(
        JSON.stringify({
          type: "ready",
          version: 1,
          env: { ORUMAI_SESSION_URL: url },
          browser: { engine: "headless-shell", url, readySelector: "main h1" },
        }),
      );
  } catch (error) {
    if (stopping) return;
    console.error(error);
    process.exitCode = 1;
    stop();
  }
});

const [code, signal] = await once(server, "exit");
process.stdin.pause();
if (!stopping)
  throw new Error(`Wrangler exited during the session (${signal ?? code}).`);
