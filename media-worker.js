export default {
  /**
   * @param {Request} request
   * @param {{ASSETS: {fetch(request: Request): Promise<Response>}}} env
   */
  async fetch(request, env) {
    const asset = await env.ASSETS.fetch(request);
    if (asset.status !== 200) return asset;

    const headers = new Headers(asset.headers);
    headers.set("Accept-Ranges", "bytes");
    const range = /^bytes=(\d*)-(\d*)$/i.exec(
      request.headers.get("Range") ?? "",
    );
    const ifRange = request.headers.get("If-Range");
    const matchingEntity =
      !ifRange ||
      ifRange === headers.get("ETag") ||
      ifRange === headers.get("Last-Modified");
    if (
      request.method !== "GET" ||
      !range ||
      (!range[1] && !range[2]) ||
      !matchingEntity
    ) {
      return new Response(asset.body, { headers });
    }

    const data = await asset.arrayBuffer();
    const length = data.byteLength;
    const [, first, last] = range;
    const start = first ? Number(first) : Math.max(0, length - Number(last));
    const end = first && last ? Math.min(Number(last), length - 1) : length - 1;

    if (start > end) {
      headers.set("Content-Range", `bytes */${length}`);
      headers.delete("Content-Length");
      return new Response(null, { status: 416, headers });
    }

    const size = end - start + 1;
    headers.set("Content-Range", `bytes ${start}-${end}/${length}`);
    headers.set("Content-Length", String(size));
    return new Response(new Uint8Array(data, start, size), {
      status: 206,
      headers,
    });
  },
};
