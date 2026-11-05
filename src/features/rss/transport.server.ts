import https from "node:https";
import { lookup } from "node:dns/promises";
import { BlockList } from "node:net";
import { createGunzip, createInflate, createBrotliDecompress } from "node:zlib";
import type { IncomingMessage, AgentOptions } from "node:http";
import type { LookupFunction } from "node:net";
import { normalizeFeedUrl, RssError } from "./model.ts";
export interface FeedResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}
export interface FeedTransport {
  get(url: string, headers: Record<string, string>): Promise<FeedResponse>;
}
const blocked = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const)
  blocked.addSubnet(address, prefix, "ipv4");
for (const [address, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["2001::", 32],
] as const)
  blocked.addSubnet(address, prefix, "ipv6");
export function isPublicAddress(address: string, family: number): boolean {
  if (family === 4) return !blocked.check(address, "ipv4");
  if (family !== 6 || !/^[23]/i.test(address) || address.toLowerCase().startsWith("::ffff:"))
    return false;
  return !blocked.check(address, "ipv6");
}
export async function boundedBody(response: IncomingMessage): Promise<string> {
  const length = Number(response.headers["content-length"] ?? 0);
  if (length > 2 * 1024 * 1024) {
    response.destroy();
    throw new RssError("BODY_TOO_LARGE");
  }
  const encoding = String(response.headers["content-encoding"] ?? "identity").toLowerCase();
  const stream =
    encoding === "gzip"
      ? response.pipe(createGunzip())
      : encoding === "deflate"
        ? response.pipe(createInflate())
        : encoding === "br"
          ? response.pipe(createBrotliDecompress())
          : response;
  const chunks: Buffer[] = [];
  let bytes = 0;
  try {
    for await (const chunk of stream) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bytes += buffer.length;
      if (bytes > 2 * 1024 * 1024) {
        response.destroy();
        stream.destroy();
        throw new RssError("BODY_TOO_LARGE");
      }
      chunks.push(buffer);
    }
  } catch (error) {
    response.destroy();
    stream.destroy();
    throw error;
  }
  const body = Buffer.concat(chunks);
  const head = body.subarray(0, 256).toString("ascii");
  const declared = head.match(/encoding\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase() ?? "utf-8";
  if (!["utf-8", "utf8", "iso-8859-1", "windows-1252"].includes(declared))
    throw new RssError("UNSUPPORTED_ENCODING");
  try {
    return new TextDecoder(declared, { fatal: true }).decode(body);
  } catch {
    throw new RssError("UNSUPPORTED_ENCODING");
  }
}
export async function requestFeed(
  url: string,
  headers: Record<string, string>,
  options: https.RequestOptions = {},
): Promise<FeedResponse> {
  return new Promise((resolve, reject) => {
    const request = https.request(
      url,
      {
        ...options,
        method: "GET",
        headers: {
          "User-Agent": "ZonaDeAutosRSS/1.0",
          Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml",
          "Accept-Encoding": "gzip, deflate, br",
          ...headers,
        },
      },
      async (response) => {
        const safeHeaders: Record<string, string> = {};
        for (const key of ["etag", "last-modified", "location", "retry-after"]) {
          const value = response.headers[key];
          if (typeof value === "string" && value.length <= 2048 && !/[\r\n]/.test(value))
            safeHeaders[key] = value;
        }
        const status = response.statusCode ?? 0;
        try {
          const body = status === 200 ? await boundedBody(response) : "";
          if (status !== 200) response.destroy();
          resolve({ status, headers: safeHeaders, body });
        } catch (error) {
          reject(error);
        } finally {
          clearTimeout(timer);
        }
      },
    );
    const timer = setTimeout(() => request.destroy(new RssError("TIMEOUT")), 10000);
    request.on("error", (error) => {
      clearTimeout(timer);
      reject(error instanceof RssError ? error : new RssError("NETWORK"));
    });
    request.end();
  });
}
export class SafeHttpsTransport implements FeedTransport {
  private allowed: Set<string>;
  constructor(hosts: readonly string[]) {
    this.allowed = new Set(hosts.map((host) => host.trim().toLowerCase()).filter(Boolean));
  }
  async get(input: string, headers: Record<string, string>): Promise<FeedResponse> {
    const url = normalizeFeedUrl(input);
    const host = new URL(url).hostname;
    if (!this.allowed.has(host)) throw new RssError("NOT_ALLOWED");
    let addresses: Awaited<ReturnType<typeof lookup>>[];
    try {
      addresses = await lookup(host, { all: true, verbatim: true });
    } catch {
      throw new RssError("DNS_ERROR");
    }
    if (!addresses.length || addresses.some((item) => !isPublicAddress(item.address, item.family)))
      throw new RssError("PRIVATE_TARGET");
    const pinned = addresses.find((item) => item.family === 4) ?? addresses[0]!;
    const hasProxy = !!(process.env["HTTPS_PROXY"] || process.env["https_proxy"]);
    const options: https.RequestOptions = {};
    let agent: https.Agent;
    if (hasProxy) {
      // Node 24 honors the inherited session proxy. The proxy must also enforce private-address policy.
      const agentOptions: AgentOptions & { proxyEnv: Record<string, string | undefined> } = {
        keepAlive: false,
        proxyEnv: { ...process.env, NO_PROXY: "", no_proxy: "" },
      };
      agent = new https.Agent(agentOptions);
    } else {
      const pinnedLookup: LookupFunction = (_hostname, options, callback) => {
        if (options.all) callback(null, [{ address: pinned.address, family: pinned.family }]);
        else callback(null, pinned.address, pinned.family);
      };
      agent = new https.Agent({ keepAlive: false, lookup: pinnedLookup });
    }
    options.agent = agent;
    try {
      return await requestFeed(url, headers, options);
    } finally {
      agent.destroy();
    }
  }
}
