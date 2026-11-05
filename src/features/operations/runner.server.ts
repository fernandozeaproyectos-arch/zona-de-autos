import type { Pool } from "pg";
import { transaction } from "../cms/database.server.ts";
import { runDuePublications } from "../cms/service.server.ts";
import { pollTick } from "../rss/worker.server.ts";
import type { FeedTransport } from "../rss/transport.server.ts";
import { operationsContext } from "./guard.server.ts";
import { refreshOperationsAlerts } from "./service.server.ts";
export async function operationsTick(db: Pool, transport: FeedTransport) {
  const lock = await db.connect();
  let acquired = false,
    runId: string | undefined;
  const start = performance.now();
  try {
    acquired = (await lock.query("SELECT pg_try_advisory_lock(731903835) AS acquired")).rows[0]
      .acquired;
    if (!acquired) return { state: "busy", published: 0, processed: 0 };
    runId = (
      await lock.query(
        "INSERT INTO editorial_ops_worker_runs(state) VALUES('running') RETURNING id",
      )
    ).rows[0].id;
    const ctx = await transaction(db, (c) => operationsContext(c));
    const rss = ctx.paused
      ? { recovered: 0, enqueued: 0, processed: 0 }
      : await pollTick(db, transport, ctx.settings.rssJobsPerTick);
    const published = await runDuePublications(db);
    const latest = await transaction(db, (c) => operationsContext(c));
    const state = latest.paused ? "paused" : "completed";
    const counts = { ...rss, published };
    await lock.query(
      "UPDATE editorial_ops_worker_runs SET state=$2,counts=$3,finished_at=now(),duration_ms=$4 WHERE id=$1",
      [runId, state, JSON.stringify(counts), Math.round(performance.now() - start)],
    );
    await refreshOperationsAlerts(db);
    return { state, ...counts };
  } catch (error) {
    if (runId)
      await lock
        .query(
          "UPDATE editorial_ops_worker_runs SET state='failed',error_code='CYCLE_FAILED',finished_at=now(),duration_ms=$2 WHERE id=$1",
          [runId, Math.round(performance.now() - start)],
        )
        .catch(() => {});
    throw error;
  } finally {
    try {
      if (acquired) await lock.query("SELECT pg_advisory_unlock(731903835)");
      lock.release();
    } catch {
      lock.release(true);
    }
  }
}
