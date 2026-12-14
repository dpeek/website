import assert from "node:assert/strict";
import test from "node:test";
import worker from "../media-worker.js";

const env = {
  ASSETS: {
    fetch(request) {
      return new Response(request.method === "HEAD" ? null : "0123456789", {
        headers: {
          "Content-Type": "video/mp4",
          "Content-Length": "10",
          ETag: '"demo"',
        },
      });
    },
  },
};

function get(headers, method = "GET") {
  return worker.fetch(
    new Request("https://dpeek.com/assets/work/streamwolf-netflix.mp4", {
      headers,
      method,
    }),
    env,
  );
}

test("serves the initial Safari probe, open-ended ranges, and suffix ranges", async () => {
  for (const [range, contentRange, body] of [
    ["bytes=0-1", "bytes 0-1/10", "01"],
    ["bytes=6-", "bytes 6-9/10", "6789"],
    ["bytes=-3", "bytes 7-9/10", "789"],
  ]) {
    const response = await get({ Range: range });
    assert.equal(response.status, 206);
    assert.equal(response.headers.get("Content-Range"), contentRange);
    assert.equal(response.headers.get("Content-Length"), String(body.length));
    assert.equal(response.headers.get("Content-Type"), "video/mp4");
    assert.equal(await response.text(), body);
  }
});

test("rejects a range beyond the asset", async () => {
  const response = await get({ Range: "bytes=10-" });
  assert.equal(response.status, 416);
  assert.equal(response.headers.get("Content-Range"), "bytes */10");
  assert.equal(await response.text(), "");
});

test("returns a full response for a stale validator and advertises ranges on HEAD", async () => {
  const changed = await get({ Range: "bytes=0-1", "If-Range": '"older"' });
  assert.equal(changed.status, 200);
  assert.equal(await changed.text(), "0123456789");

  const head = await get({ Range: "bytes=0-1" }, "HEAD");
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("Accept-Ranges"), "bytes");
  assert.equal(head.headers.get("Content-Length"), "10");
  assert.equal(head.body, null);
});
