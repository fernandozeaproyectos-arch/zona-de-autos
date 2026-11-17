import { lookup } from "node:dns/promises";
import { request } from "node:https";
export async function sourceFetch(
  value: string,
  maximum = 4_000_000,
  redirects = 0,
): Promise<{ body: Buffer; contentType: string }> {
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443") ||
    redirects > 4
  )
    throw new Error("source_url_rejected");
  const addresses = await Promise.race([
    lookup(url.hostname, { all: true, family: 4 }),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("dns_timeout")), 5000).unref(),
    ),
  ]);
  const safe = (address: string) => {
    const [a = 0, b = 0, c = 0] = address.split(".").map(Number);
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || b === 0)) ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113)
    );
  };
  if (!addresses.length || addresses.some((item) => !safe(item.address)))
    throw new Error("private_source_rejected");
  const address = addresses[0]!.address;
  const result = await new Promise<{
    body: Buffer;
    contentType: string;
    location?: string;
    status: number;
  }>((resolve, reject) => {
    const req = request(
      url,
      {
        family: 4,
        lookup: (_host, _options, callback) => callback(null, address, 4),
        headers: {
          "User-Agent": "ZonaDeAutos-RSS/2.0",
          Accept: "text/html, application/rss+xml, application/atom+xml, image/*",
          "Accept-Encoding": "identity",
        },
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400) {
          res.resume();
          resolve({
            body: Buffer.alloc(0),
            contentType: "",
            location: res.headers.location || "",
            status,
          });
          return;
        }
        if (status !== 200) {
          res.resume();
          reject(new Error("source_http_error"));
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > maximum) {
            res.destroy(new Error("source_too_large"));
            return;
          }
          chunks.push(chunk);
        });
        res.on("error", reject);
        res.on("end", () =>
          resolve({
            body: Buffer.concat(chunks),
            contentType: String(res.headers["content-type"] || ""),
            status,
          }),
        );
      },
    );
    const timer = setTimeout(() => req.destroy(new Error("source_timeout")), 10000);
    req.on("close", () => clearTimeout(timer));
    req.on("error", reject);
    req.end();
  });
  if (result.location)
    return sourceFetch(new URL(result.location, url).href, maximum, redirects + 1);
  return result;
}
