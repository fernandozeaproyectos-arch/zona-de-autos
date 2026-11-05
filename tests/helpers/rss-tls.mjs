import https from "node:https";
import { mkdtempSync, readFileSync, rmSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { gzipSync } from "node:zlib";
import { requestFeed } from "../../src/features/rss/transport.server.ts";
export const rssBody = (version = 1) =>
  `<?xml version="1.0"?><rss version="2.0"><channel><title>FIXTURE RSS</title><item><guid isPermaLink="false">entry-a</guid><title>FIXTURE title ${version}</title><link>https://publisher.example.com/a?utm_source=fixture</link><pubDate>Tue, 03 Nov 2026 12:00:00 GMT</pubDate><description><![CDATA[<p>Allowed fixture summary text for persistence.</p>]]></description></item>${version > 1 ? "<item><guid>https://publisher.example.com/b</guid><title>FIXTURE title B</title><link>https://publisher.example.com/b</link></item>" : ""}</channel></rss>`;
export async function rssTlsFixture() {
  const directory = mkdtempSync(join(tmpdir(), "rss-tls-"));
  const key = join(directory, "key.pem"),
    cert = join(directory, "cert.pem");
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-sha256",
      "-nodes",
      "-days",
      "1",
      "-subj",
      "/CN=example.test",
      "-addext",
      "subjectAltName=DNS:example.test,DNS:*.example.test",
      "-keyout",
      key,
      "-out",
      cert,
    ],
    { stdio: "ignore" },
  );
  chmodSync(key, 0o600);
  const requests = [];
  const state = { version: 1, release: null, eventDate: new Date().toISOString() };
  let holdResolve;
  const server = https.createServer(
    { key: readFileSync(key), cert: readFileSync(cert) },
    (request, response) => {
      requests.push({
        url: request.url,
        host: request.headers.host,
        etag: request.headers["if-none-match"],
        modified: request.headers["if-modified-since"],
      });
      const send = () => {
        response.setHeader("Content-Type", "application/rss+xml; charset=utf-8");
        if (request.url === "/429") {
          response.writeHead(429, { "Retry-After": "120" });
          response.end();
          return;
        }
        if (request.url === "/bad") {
          response.end("<rss>broken");
          return;
        }
        if (request.url === "/events" || request.url === "/events-update") {
          const date = state.eventDate;
          const title =
            request.url === "/events-update" || state.version > 1
              ? "Toyota Corolla lanzamiento México 2026 actualizado FIXTURE"
              : "Toyota Corolla lanzamiento México 2026 FIXTURE";
          response.end(
            `<rss><channel><language>es-MX</language><item><title>${title}</title><link>https://publisher.example.com/event-a</link><pubDate>${date}</pubDate><category>lanzamientos</category></item><item><title>Toyota Corolla presenta México 2026 FIXTURE</title><link>https://other.example.com/event-b</link><pubDate>${date}</pubDate><category>lanzamientos</category></item><item><title>Ford Mustang recall seguridad 2026 FIXTURE</title><link>https://publisher.example.com/event-c</link><pubDate>${date}</pubDate><category>seguridad</category></item></channel></rss>`,
          );
          return;
        }
        if (request.url === "/normalization") {
          response.end(
            '<rss xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><language>es-CO</language><item><title>Toyota Corolla: FIXTURE</title><link>https://publisher.example.com/normalized?utm_source=test</link><dc:creator>Ana Fixture</dc:creator><dc:date>2026-11-03T07:00:00-05:00</dc:date><category>Pruebas</category><description>Permitted fixture summary</description></item><item><title>Incomplete FIXTURE</title><link>https://publisher.example.com/incomplete</link><pubDate>2026-02-30T00:00:00Z</pubDate></item><item><title>Missing link</title></item></channel></rss>',
          );
          return;
        }
        if (request.url === "/empty304") {
          response.writeHead(304);
          response.end();
          return;
        }
        if (request.url === "/redirect") {
          response.writeHead(301, { Location: "/rss" });
          response.end();
          return;
        }
        if (request.url === "/cross-host") {
          response.writeHead(302, { Location: "https://foreign.example.test/rss" });
          response.end();
          return;
        }
        if (request.url === "/large") {
          response.setHeader("Content-Encoding", "gzip");
          response.end(gzipSync("x".repeat(2 * 1024 * 1024 + 100)));
          return;
        }
        if (request.url === "/atom") {
          response.end(
            '<feed xmlns="http://www.w3.org/2005/Atom"><title>FIXTURE Atom</title><entry><id>urn:fixture-a</id><title>FIXTURE Atom title</title><link rel="alternate" href="https://publisher.example.com/a"/><published>2026-11-03T12:00:00Z</published><summary>Permitted fixture Atom abstract</summary></entry></feed>',
          );
          return;
        }
        const etag = `"fixture-${state.version}"`;
        response.setHeader("ETag", etag);
        response.setHeader("Last-Modified", "Tue, 03 Nov 2026 12:00:00 GMT");
        if (request.headers["if-none-match"] === etag) {
          response.writeHead(304);
          response.end();
          return;
        }
        response.end(rssBody(state.version));
      };
      if (request.url === "/hold") {
        state.release = send;
        holdResolve?.();
      } else if (request.url === "/slow") {
        setTimeout(send, 12000).unref();
      } else send();
    },
  );
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const transport = {
    async get(url, headers) {
      const target = new URL(url);
      if (!target.hostname.endsWith(".example.test"))
        throw new Error("Fixture transport only accepts reserved test hosts");
      return requestFeed(url, headers, {
        hostname: "127.0.0.1",
        port,
        servername: target.hostname,
        ca: readFileSync(cert),
        agent: false,
      });
    },
  };
  return {
    transport,
    requests,
    state,
    waitForHold: () =>
      new Promise((resolve) => {
        if (state.release) resolve();
        else holdResolve = resolve;
      }),
    async close() {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      rmSync(directory, { recursive: true, force: true });
    },
  };
}
