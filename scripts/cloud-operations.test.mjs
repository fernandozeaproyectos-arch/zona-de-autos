import { test } from "node:test";
import assert from "node:assert/strict";
import { handleOperations, databaseFailureCode } from "../src/portal/operations.server.ts";

const token = "test-abcdefghijklmnopqrstuvwxyz-123456";
const settings = {
  ZONA_OPERATIONS_TOKEN: token,
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "sb_secret_test",
};
const request = (body, authorization = `Bearer ${token}`) =>
  new Request("https://example.com/api/cloud-operations", {
    method: "POST",
    headers: { authorization },
    body: JSON.stringify(body),
  });
test("missing token fails closed", async () =>
  assert.equal((await handleOperations(request({}), {})).status, 503));
test("invalid credentials fail", async () =>
  assert.equal((await handleOperations(request({}, "wrong"), settings)).status, 401));
test("the retired automatic generation action cannot run", async () => {
  const response = await handleOperations(request({ action: "generate" }), settings);
  assert.equal(response.status, 410);
});
test("health reports missing backend without revealing secrets", async () => {
  const result = await handleOperations(request({ action: "health" }), {
    ZONA_OPERATIONS_TOKEN: token,
  });
  const body = await result.json();
  assert.equal(body.backendConfigured, false);
  assert.equal(JSON.stringify(body).includes(token), false);
});
test("role and administrative tables are inaccessible", async () => {
  for (const table of ["user_roles", "portal_admin_emails", "vault", "articles/../user_roles"])
    assert.equal(
      (await handleOperations(request({ action: "select", table }), settings)).status,
      403,
    );
});
test("mutations require a single row and confirmation", async () => {
  for (const action of ["update", "delete"]) {
    assert.equal(
      (await handleOperations(request({ action, table: "articles", confirm: true }), settings))
        .status,
      400,
    );
    assert.equal(
      (await handleOperations(request({ action, table: "articles", id: "123" }), settings)).status,
      400,
    );
  }
});
test("requests and result limits are bounded", async () => {
  assert.equal(
    (await handleOperations(request({ action: "health", padding: "x".repeat(65536) }), settings))
      .status,
    413,
  );
  assert.equal(
    (await handleOperations(request({ action: "select", table: "articles", limit: 101 }), settings))
      .status,
    400,
  );
});
test("rejects malformed payloads and unsupported actions", async () => {
  for (const body of [
    null,
    [],
    { action: "sql" },
    { action: "insert", table: "articles", data: {} },
  ])
    assert.equal((await handleOperations(request(body), settings)).status, 400);
});
test("database calls use internal credentials, filter by id, and refuse redirects", async () => {
  const previous = globalThis.fetch;
  globalThis.fetch = async (input, options) => {
    assert.equal(typeof input, "string");
    const url = new URL(input);
    assert.equal(url.pathname, "/rest/v1/articles");
    assert.equal(url.searchParams.get("id"), "eq.123");
    assert.equal(options.headers.get("apikey"), "sb_secret_test");
    assert.equal(options.headers.has("Authorization"), false);
    assert.equal(options.redirect, "manual");
    assert.equal(options.method, "PATCH");
    return Response.json([{ id: "123" }]);
  };
  try {
    const result = await handleOperations(
      request({
        action: "update",
        table: "articles",
        id: "123",
        data: { title: "Example" },
        confirm: true,
      }),
      settings,
    );
    assert.deepEqual(await result.json(), { data: [{ id: "123" }] });
  } finally {
    globalThis.fetch = previous;
  }
});
test("backend error details never leak", async () => {
  const previous = globalThis.fetch;
  globalThis.fetch = async () => new Response("private database details", { status: 400 });
  try {
    const result = await handleOperations(
      request({ action: "select", table: "articles" }),
      settings,
    );
    assert.equal(result.status, 502);
    assert.equal((await result.text()).includes("private database details"), false);
  } finally {
    globalThis.fetch = previous;
  }
});
test("network diagnostics categorize nested errors without exposing their text", async () => {
  assert.equal(
    databaseFailureCode(new TypeError("fetch failed", { cause: { code: "ENOTFOUND" } })),
    "dns",
  );
  assert.equal(databaseFailureCode(new Error("certificate rejected")), "tls");
  const previous = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("Network blocked: secret-key-do-not-expose");
  };
  try {
    const result = await handleOperations(
      request({ action: "select", table: "articles" }),
      settings,
    );
    const body = await result.json();
    assert.equal(body.failureCode, "network_policy");
    assert.equal(JSON.stringify(body).includes("secret-key-do-not-expose"), false);
  } finally {
    globalThis.fetch = previous;
  }
});

test("health distinguishes enabled RSS from a verified scheduler without exposing server values", async () => {
  for (const enabled of [false, true]) {
    const response = await handleOperations(request({ action: "health" }), {
      ...settings,
      NEWS_RSS_EMERGENCY_STOP: String(!enabled),
      NEWS_RSS_ALLOWED_HOSTS: "source.example",
    });
    const body = await response.json();
    assert.equal(body.rssEnabled, enabled);
    assert.equal(body.rssComposer, "narrative-glossary-v2");
    assert.equal(body.rssFetchTransport, "node-https");
    assert.equal(body.automaticGeneration, enabled);
    assert.equal(body.schedulerStatus, "not_observed");
    assert.equal(body.schedule.timeZone, "America/Bogota");
    assert.equal(body.schedule.mode, "24x7");
    assert.equal(body.schedule.intervalMinutes, 5);
    assert.equal(body.schedule.cron, "*/5 * * * *");
    assert.equal(body.schedule.start, undefined);
    assert.equal(JSON.stringify(body).includes(settings.SUPABASE_SERVICE_ROLE_KEY), false);
    assert.equal(JSON.stringify(body).includes("source.example"), false);
  }
});

test("RSS execution cannot bypass connector auth or omit explicit scoped consent", async () => {
  assert.equal(
    (
      await handleOperations(
        request({ action: "rss_run", sourceIds: [107], enableForThisRun: true }, "Bearer wrong"),
        settings,
      )
    ).status,
    401,
  );
  for (const payload of [
    { action: "rss_run", sourceIds: [107] },
    { action: "rss_run", sourceIds: [], enableForThisRun: true },
    { action: "rss_run", sourceIds: [107, 107], enableForThisRun: true },
    { action: "rss_run", sourceIds: [107], enableForThisRun: true, limit: 999 },
    {
      action: "rss_run",
      sourceIds: [107],
      enableForThisRun: true,
      url: "https://arbitrary.example",
    },
  ])
    assert.equal((await handleOperations(request(payload), settings)).status, 400);
});
