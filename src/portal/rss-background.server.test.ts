import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/cron-auth", () => ({
  authenticateCronRequest: vi.fn(async (r: Request) =>
    r.headers.get("authorization") === "Bearer ok" ? null : new Response("no", { status: 401 }),
  ),
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));
const ingestRss = vi.fn(async () => ({ published: 1, errors: 0 }));
vi.mock("@/portal/rss-engine.server", () => ({ ingestRss }));
import { acceptScheduledIngestion } from "./rss-background.server";

const req = (auth: string) =>
  new Request("https://x/api/public/ingest", { method: "POST", headers: { authorization: auth } });

describe("scheduled ingestion handoff", () => {
  it("rejects unauthenticated callers without background work", async () => {
    const waitUntil = vi.fn();
    const res = await acceptScheduledIngestion(req("Bearer bad"), { waitUntil });
    expect(res.status).toBe(401);
    expect(waitUntil).not.toHaveBeenCalled();
  });
  it("answers 202 and runs ingestion via waitUntil with at most five publications", async () => {
    const jobs: Promise<unknown>[] = [];
    const res = await acceptScheduledIngestion(req("Bearer ok"), { waitUntil: (p) => jobs.push(p) });
    expect(res.status).toBe(202);
    await Promise.all(jobs);
    expect(ingestRss).toHaveBeenCalledOnce();
    expect((ingestRss.mock.calls[0] as unknown[])[3]).toMatchObject({ maxPublications: 5 });
  });
});
