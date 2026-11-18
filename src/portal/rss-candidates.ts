/** Mix regional lanes so a rejected lane cannot consume every download slot.
 * Keep the newest candidate at the front of each lane; rotate its remaining
 * candidates every edition. The rotation is deterministic across worker isolates. */
export function planRssCandidates<T>(
  items: T[],
  edition: number,
  score: (item: T) => number,
  key: (item: T) => string,
): T[] {
  const seen = new Set<string>();
  const lanes: T[][] = [[], [], []];
  for (const item of items) {
    const id = key(item);
    if (seen.has(id)) continue;
    seen.add(id);
    const rank = score(item);
    lanes[rank >= 100 ? 0 : rank >= 50 ? 1 : 2]!.push(item);
  }
  const rotated = lanes.map((lane) => {
    if (lane.length <= 2) return lane;
    const tail = lane.slice(1);
    const offset = ((edition % tail.length) + tail.length) % tail.length;
    return [lane[0]!, ...tail.slice(offset), ...tail.slice(0, offset)];
  });
  const positions = [0, 0, 0];
  const result: T[] = [];
  // Mexico receives three slots per round; LatAm and unlocated excerpts one each.
  // All material still passes the same full-article region and quality checks.
  while (rotated.some((lane, i) => positions[i]! < lane.length)) {
    for (const i of [0, 0, 0, 1, 2]) {
      const item = rotated[i]![positions[i]!];
      if (item !== undefined) {
        result.push(item);
        positions[i]!++;
      }
    }
  }
  return result;
}
