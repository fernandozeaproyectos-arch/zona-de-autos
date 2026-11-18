import { it, expect } from "vitest";
import { planRssCandidates } from "./rss-candidates";
const plan = (items: Array<{ id: number; rank: number }>, edition: number) =>
  planRssCandidates(
    items,
    edition,
    (x) => x.rank,
    (x) => String(x.id),
  );
it("keeps newest stories visible and eventually reaches the whole backlog under a 15-fetch cap", () => {
  const items = Array.from({ length: 60 }, (_, id) => ({ id, rank: 100 }));
  const visited = new Set<number>();
  for (let edition = 0; edition < 59; edition++) {
    const batch = plan(items, edition).slice(0, 15);
    expect(batch[0]?.id).toBe(0);
    batch.forEach((x) => visited.add(x.id));
  }
  expect(visited.size).toBe(60);
  expect(plan(items, 0).slice(0, 15)).not.toEqual(plan(items, 1).slice(0, 15));
});
it("gives Mexico more slots while preventing regional and unlocated queues from starving", () => {
  const items = [
    ...Array.from({ length: 30 }, (_, id) => ({ id, rank: 100 })),
    ...Array.from({ length: 10 }, (_, id) => ({ id: id + 30, rank: 50 })),
    ...Array.from({ length: 10 }, (_, id) => ({ id: id + 40, rank: 10 })),
  ];
  const batch = plan(items, 0).slice(0, 15);
  expect(batch.filter((x) => x.rank === 100)).toHaveLength(9);
  expect(batch.filter((x) => x.rank === 50)).toHaveLength(3);
  expect(batch.filter((x) => x.rank === 10)).toHaveLength(3);
});
it("removes repeated canonical candidates before allocating slots and handles small/empty queues", () => {
  expect(
    plan(
      [
        { id: 1, rank: 100 },
        { id: 1, rank: 100 },
        { id: 2, rank: 50 },
      ],
      12,
    ).map((x) => x.id),
  ).toEqual([1, 2]);
  expect(plan([], 12)).toEqual([]);
  expect(plan([{ id: 1, rank: 10 }], 12)).toEqual([{ id: 1, rank: 10 }]);
});
