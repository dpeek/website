import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { preview } from "vite";

// Exercise the built Worker and its ASSETS binding, including redirects and
// clean URLs. The dev server also exposes Vite's source modules.
const server = await preview({
  logLevel: "error",
  preview: { host: "127.0.0.1", port: 0, strictPort: true },
});

try {
  const origin = server.resolvedUrls.local[0];
  const request = (path, headers) =>
    fetch(new URL(path, origin), {
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });

  const files = await readdir("public", {
    recursive: true,
    withFileTypes: true,
  });
  let count = 0;
  for (const file of files) {
    if (
      !file.isFile() ||
      ["_headers", "_redirects", ".DS_Store"].includes(file.name)
    )
      continue;
    const filename = file.parentPath + "/" + file.name;
    const path = filename
      .slice("public".length)
      .replace(/\/index\.html$/, "/")
      .replace(/\.html$/, "");
    const response = await request(path);
    assert.equal(response.status, 200, path);
    assert.ok(
      Buffer.from(await response.arrayBuffer()).equals(
        await readFile(filename),
      ),
      path,
    );
    count++;
  }
  for (const [path, destination] of [
    ["/projects", "/work"],
    ["/about", "/#about"],
    ["/contact", "/#contact"],
  ]) {
    for (const source of [path, path + "/"]) {
      const redirect = await request(source);
      assert.equal(redirect.status, 301, source);
      assert.equal(
        new URL(redirect.headers.get("location"), origin).href,
        new URL(destination, origin).href,
        source,
      );
      await redirect.body?.cancel();
    }
  }
  const missing = await request("/does-not-exist", { Accept: "text/html" });
  assert.equal(missing.status, 404);
  assert.equal(await missing.text(), await readFile("public/404.html", "utf8"));

  const movie = "/assets/work/streamwolf-netflix.mp4";
  const data = await readFile("public" + movie);
  const probe = await request(movie, { Range: "bytes=0-1" });
  assert.equal(probe.status, 206);
  assert.equal(probe.headers.get("content-range"), "bytes 0-1/" + data.length);
  assert.deepEqual(Buffer.from(await probe.arrayBuffer()), data.subarray(0, 2));
  const invalid = await request(movie, { Range: "bytes=" + data.length + "-" });
  assert.equal(invalid.status, 416);
  assert.equal(invalid.headers.get("content-range"), "bytes */" + data.length);
  await invalid.body?.cancel();
  console.log(
    "Verified",
    count,
    "public files, redirects, custom 404 and video ranges.",
  );
} finally {
  await server.close();
}
