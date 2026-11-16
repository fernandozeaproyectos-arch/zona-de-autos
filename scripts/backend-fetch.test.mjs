import { test } from "node:test";
import assert from "node:assert/strict";
import { backendFetch } from "../src/portal/backend-fetch.server.ts";

test("follows a safe backend redirect preserving credentials and write method", async () => {
  const previous = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, init) => {
    calls.push({ input, init });
    return calls.length === 1
      ? new Response(null, {
          status: 307,
          headers: { location: "https://omssktdcsgqcewflrqty.supabase.co/rest/v1/articles" },
        })
      : Response.json([]);
  };
  try {
    const response = await backendFetch("https://runtime.example.com/rest/v1/articles?id=eq.123", {
      method: "POST",
      headers: { apikey: "test-only" },
      body: "{}",
    });
    assert.equal(response.status, 200);
    assert.equal(calls[1].init.method, "POST");
    assert.equal(calls[1].init.headers.apikey, "test-only");
    assert.equal(new URL(calls[1].input).searchParams.get("id"), "eq.123");
  } finally {
    globalThis.fetch = previous;
  }
});
test("never sends backend credentials to an unrelated redirect host", async () => {
  const previous = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response(null, {
      status: 307,
      headers: { location: "https://unrelated.example.com/rest/v1/articles" },
    });
  };
  try {
    await assert.rejects(backendFetch("https://runtime.example.com/rest/v1/articles"), /blocked/);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = previous;
  }
});
