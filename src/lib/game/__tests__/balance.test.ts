import { describe, expect, test } from "vitest";
import { runDynasty, type SeasonRow } from "./helpers/coachBot";

// Long-dynasty balance (bot coaches play whole seasons). The design: decline is gradual, a program that
// recruits well can rebuild, and recruiting matters. Slow-ish (whole dynasties), so a few seeds only.
const rel = (rows: SeasonRow[]) => rows.map((r) => r.strength - r.league);
const lateAvg = (runs: SeasonRow[][]) => {
  const late = runs.flatMap((rows) => rel(rows).slice(3));
  return late.reduce((a, b) => a + b, 0) / late.length;
};
const SEEDS = [3, 7];

describe("long-dynasty balance", () => {
  test("a well-run blue blood stays strong a few seasons, then needs a rebuild", () => {
    const runs = SEEDS.map((seed) => runDynasty("Blue blood", seed, 6, "good"));
    for (const rows of runs) {
      expect(rel(rows).slice(0, 2).every((x) => x > 0)).toBe(true); // strong early
      // Gradual: never more than ~16 points weaker in one offseason.
      for (let i = 1; i < rows.length; i++) expect(rel(rows)[i] - rel(rows)[i - 1]).toBeGreaterThan(-16);
    }
    const late = lateAvg(runs);
    expect(late).toBeLessThan(8); // no permanent dynasty
    expect(late).toBeGreaterThan(-8); // but no collapse either
  }, 240000);

  test("recruiting matters: a good coach finishes well ahead of one who doesn't recruit", () => {
    const good = lateAvg(SEEDS.map((seed) => runDynasty("Blue blood", seed, 6, "good")));
    const absent = lateAvg(SEEDS.map((seed) => runDynasty("Blue blood", seed, 6, "absent")));
    expect(good - absent).toBeGreaterThan(8);
  }, 240000);

  test("a rebuild program that recruits well climbs", () => {
    const runs = SEEDS.map((seed) => runDynasty("Rebuild", seed, 6, "good"));
    const start = runs.reduce((n, rows) => n + rel(rows)[0], 0) / runs.length;
    expect(lateAvg(runs)).toBeGreaterThan(start);
  }, 240000);
});
