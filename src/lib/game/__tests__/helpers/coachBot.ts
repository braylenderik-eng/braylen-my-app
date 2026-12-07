// A bot coach for balance tests: plays whole dynasties the way a real player would (or doesn't).
// Not a test itself; balance.test.ts uses it.

import { programProfile, type CoachProfile, type ProgramProfile } from "../../program";
type ProgramTier = ProgramProfile["tier"];
import * as Rec from "../../recruiting";
import { teamRatings } from "../../roster";
import { ALL_TEAMS } from "../../season";
import { createDynasty, lineup, reducer, rosterSpots, seasonOver, standingOf, type GameState } from "../../state";

const COACH = { name: "Bot", almaMater: "Test", offense: "spread", defense: "attacking" } as CoachProfile;

export type Style = "good" | "absent";

export interface SeasonRow {
  season: number;
  wins: number;
  losses: number;
  strength: number; // your offense + defense rating at kickoff
  league: number; // the other programs' average offense + defense
  signed: number;
}

/** A recruiting week as a sensible player plays it: fill next year's spots, then court your targets. */
function recruitWeek(s: GameState): GameState {
  const rec = s.recruiting;
  if (!rec || rec.signed) return s;
  const value = (p: Rec.Prospect) => (p.stars * 8 + p.pot) / Math.sqrt(p.ask);
  for (const p of [...rec.board].filter((x) => x.status === "open" && !x.offered).sort((a, b) => value(b) - value(a))) {
    if (Rec.openSpotsNextYear(s.players, s.recruiting) < 1) break;
    s = reducer(s, { type: "recruit/offer", id: p.id });
  }
  // Visits for the closest battles among the best targets, pitches for everyone offered.
  const targets = s.recruiting!.board.filter((x) => x.offered && x.status === "open").sort((a, b) => b.stars - a.stars || a.you - a.them - (b.you - b.them));
  for (const p of targets) if (!p.visited && Math.abs(p.you - p.them) < 15) s = reducer(s, { type: "recruit/visit", id: p.id });
  for (let round = 0; round < Rec.MAX_PITCHES_PER_WEEK; round++) for (const p of targets) s = reducer(s, { type: "recruit/pitch", id: p.id });
  return s;
}

/** The January window: bid on the best transfers you can fit. */
function portal(s: GameState): GameState {
  for (const t of [...(s.offseason?.pool ?? [])].sort((a, b) => b.ovr - a.ovr)) {
    if (rosterSpots(s) < 1) break;
    s = reducer(s, { type: "offseason/bid", id: t.id });
  }
  return s;
}

const leagueAvg = (s: GameState) => {
  const ids = ALL_TEAMS.filter((id) => id !== s.team);
  return ids.reduce((n, id) => n + s.teamRatings[id].off + s.teamRatings[id].def, 0) / ids.length;
};

/** Play `seasons` seasons at one program. Fired coaches take the first offer so the run continues (rows track the original program only). */
export function runDynasty(tier: ProgramTier, seed: number, seasons: number, style: Style): SeasonRow[] {
  const team = ALL_TEAMS.find((id) => id !== "stallions" && programProfile(id).tier === tier)!;
  let s = createDynasty(COACH, team, seed);
  const rows: SeasonRow[] = [];
  for (let n = 1; n <= seasons; n++) {
    const r = teamRatings(s.team, lineup(s));
    const row: SeasonRow = { season: n, wins: 0, losses: 0, strength: r.off + r.def, league: leagueAvg(s), signed: 0 };
    while (!seasonOver(s)) {
      if (style === "good") s = recruitWeek(s);
      s = reducer(s, { type: "sim/week" });
    }
    const st = standingOf(s, s.team)!;
    row.wins = st.wins;
    row.losses = st.losses;
    row.signed = s.players.filter((p) => p.yr === "HS").length;
    rows.push(row);
    s = reducer(s, { type: "offseason/start" });
    if (s.career?.status === "fired" && s.career.offers.length) s = reducer(s, { type: "career/accept", team: s.career.offers[0].team });
    if (style === "good") s = portal(s);
    s = reducer(s, { type: "offseason/closePortal" });
    s = reducer(s, { type: "offseason/begin" });
    if (s.team !== team) break; // changed jobs: stop tracking this program
  }
  return rows;
}

export const fmt = (rows: SeasonRow[]) => rows.map((r) => `${r.wins}-${r.losses}(${Math.round(r.strength - r.league) >= 0 ? "+" : ""}${Math.round(r.strength - r.league)},+${r.signed})`).join(" ");
