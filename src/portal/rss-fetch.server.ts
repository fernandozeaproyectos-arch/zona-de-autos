import { Buffer } from "node:buffer";
async function nodeSourceFetch(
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
  const { lookup } = await import("node:dns/promises");
  const { request } = await import("node:https");
  const addresses = await new Promise<Array<{ address: string; family: number }>>(
    (resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("dns_timeout")), 5000);
      lookup(url.hostname, { all: true, family: 4 })
        .then(resolve, reject)
        .finally(() => clearTimeout(timer));
    },
  );
  if (!addresses.length || addresses.some((item) => !publicIpv4(item.address)))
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
          reject(new Error(`source_http_${status}`));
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

export function rssFetchTransport(): "cloudflare-fetch" | "node-https" {
  return "WebSocketPair" in globalThis ||
    (typeof navigator !== "undefined" && /Cloudflare-Workers/i.test(navigator.userAgent))
    ? "cloudflare-fetch"
    : "node-https";
}
function publicIpv4(address: string): boolean {
  if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(address)) return false;
  const [a = 0, b = 0, c = 0, d = 0] = address.split(".").map(Number);
  if ([a, b, c, d].some((part) => part < 0 || part > 255)) return false;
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
}
function sourceUrl(value: string): URL {
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443") ||
    !url.hostname.includes(".") ||
    url.hostname.startsWith("[") ||
    /(?:^|\.)(localhost|local|internal)$/.test(url.hostname)
  )
    throw new Error("source_url_rejected");
  if (/^\d+(?:\.\d+){3}$/.test(url.hostname) && !publicIpv4(url.hostname))
    throw new Error("private_source_rejected");
  return url;
}
async function boundedBody(response: Response, maximum: number): Promise<Buffer> {
  const reader = response.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const item = await reader.read();
      if (item.done) break;
      length += item.value.byteLength;
      if (length > maximum) {
        await reader.cancel();
        throw new Error("source_too_large");
      }
      chunks.push(item.value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}
async function validateWorkerDns(host: string): Promise<void> {
  if (/^\d+(?:\.\d+){3}$/.test(host)) {
    if (!publicIpv4(host)) throw new Error("private_source_rejected");
    return;
  }
  let last: unknown;
  for (const resolver of ["https://cloudflare-dns.com/dns-query", "https://dns.google/resolve"]) {
    try {
      const url = new URL(resolver);
      url.searchParams.set("name", host);
      url.searchParams.set("type", "A");
      const response = await fetch(url.href, {
        headers: { Accept: "application/dns-json" },
        redirect: "error",
        signal: AbortSignal.timeout(4000),
      });
      if (!response.ok) throw new Error("dns_unavailable");
      const data = JSON.parse((await boundedBody(response, 131072)).toString("utf8")) as {
        Status?: number;
        Answer?: Array<{ type: number; data: string }>;
      };
      const addresses = (data.Answer || [])
        .filter((item) => item.type === 1)
        .map((item) => item.data);
      if (addresses.some((address) => !publicIpv4(address)))
        throw new Error("private_source_rejected");
      if (data.Status !== 0 || !addresses.length) throw new Error("dns_unavailable");
      return;
    } catch (error) {
      if (error instanceof Error && error.message === "private_source_rejected") throw error;
      last = error;
    }
  }
  void last;
  throw new Error("dns_unavailable");
}
async function workerSourceFetch(
  value: string,
  maximum: number,
  redirects: number,
): Promise<{ body: Buffer; contentType: string }> {
  const url = sourceUrl(value);
  await validateWorkerDns(url.hostname);
  const signal = AbortSignal.timeout(10000);
  try {
    const response = await fetch(url.href, {
      redirect: "manual",
      signal,
      headers: {
        "User-Agent": "ZonaDeAutos-RSS/2.0",
        Accept: "text/html, application/rss+xml, application/atom+xml, image/*",
      },
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location || redirects >= 4) throw new Error("source_redirect_rejected");
      return sourceFetch(new URL(location, url).href, maximum, redirects + 1);
    }
    if (response.status !== 200) {
      await response.body?.cancel();
      throw new Error(`source_http_${response.status}`);
    }
    return {
      body: await boundedBody(response, maximum),
      contentType: response.headers.get("content-type") || "",
    };
  } catch (error) {
    if (signal.aborted) throw new Error("source_timeout");
    throw error;
  }
}
export async function sourceFetch(
  value: string,
  maximum = 4_000_000,
  redirects = 0,
): Promise<{ body: Buffer; contentType: string }> {
  sourceUrl(value);
  if (redirects > 4) throw new Error("source_redirect_rejected");
  return rssFetchTransport() === "cloudflare-fetch"
    ? workerSourceFetch(value, maximum, redirects)
    : nodeSourceFetch(value, maximum, redirects);
}
