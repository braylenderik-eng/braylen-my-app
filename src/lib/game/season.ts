// Multi-season helpers: schedules, preseason rankings, opponent rating drift and the
// offseason (graduation, progression, incoming freshmen). Pure functions.

import { TEAMS, type Fixture, type TeamId } from "./data";
import { hashSeed, makeRng } from "./rng";
import { CONFERENCES, type Rivalry } from "./league";
import { POS_ORDER, STARTERS, uniqueName, type Player, type Pos, type Year } from "./roster";

export const SEASON_WEEKS = 12;
export const ALL_TEAMS = Object.keys(TEAMS) as TeamId[];

export type Ratings = Record<TeamId, { off: number; def: number }>;

export function baseRatings(): Ratings {
  return Object.fromEntries(ALL_TEAMS.map((id) => [id, { off: TEAMS[id].off, def: TEAMS[id].def }])) as Ratings;
}

// ---- Schedule -------------------------------------------------------------------

const KICKOFFS = ["Sat 11:00 AM ET", "Sat 12:00 PM CT", "Sat 2:30 PM CT", "Sat 3:30 PM ET", "Sat 6:00 PM CT", "Sat 7:30 PM ET", "Sat 9:15 PM MT"];

/**
 * A 12-week schedule where every team plays every week (circle-method round robin over all
 * teams, first 12 rounds, with a seeded shuffle so each season differs). With rivalries, the
 * last week is rivalry week: every team plays its rival.
 */
export function generateSchedule(seed: number, rivalries: Rivalry[] = []): Record<number, Fixture[]> {
  const rng = makeRng(hashSeed("schedule", seed));
  const teams = [...ALL_TEAMS];
  for (let i = teams.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [teams[i], teams[j]] = [teams[j], teams[i]];
  }
  const n = teams.length;
  let fixed = teams[0];
  let rot = teams.slice(1);
  if (rivalries.length * 2 === n) {
    // Lay the rivals out as the final round's pairs, then rotate back to the first round.
    const last: TeamId[] = new Array(n);
    rivalries.forEach((r, k) => {
      const [x, y] = rng() < 0.5 ? [r.a, r.b] : [r.b, r.a];
      last[k] = x;
      last[n - 1 - k] = y;
    });
    fixed = last[0];
    const r12 = last.slice(1);
    const back = (SEASON_WEEKS - 1) % (n - 1);
    rot = [...r12.slice(back), ...r12.slice(0, back)];
  }
  const schedule: Record<number, Fixture[]> = {};
  for (let w = 1; w <= SEASON_WEEKS; w++) {
    const round = [fixed, ...rot];
    const games: Fixture[] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = round[i];
      const b = round[n - 1 - i];
      // Alternate home sides by week so nobody is always home.
      const [home, away] = (w + i) % 2 === 0 ? [a, b] : [b, a];
      const conf = TEAMS[home].conf === TEAMS[away].conf;
      const rivalry = rivalries.find((r) => (r.a === home && r.b === away) || (r.a === away && r.b === home));
      games.push({
        home,
        away,
        kickoff: KICKOFFS[Math.floor(rng() * KICKOFFS.length)],
        label: rivalry ? `Rivalry · ${rivalry.trophy}` : conf ? "Conference game" : undefined,
      });
    }
    schedule[w] = games;
    rot = [rot[rot.length - 1], ...rot.slice(0, -1)];
  }
  return schedule;
}

// ---- Opponents ------------------------------------------------------------------

/** Each offseason every other team drifts a little, pulled gently toward the league middle. */
/** Where the league's middle sits at the start (per side), so drift keeps the league about as strong as it began. */
const LEAGUE_MEAN = (() => {
  const ids = Object.keys(TEAMS) as TeamId[];
  return { off: ids.reduce((n, id) => n + TEAMS[id].off, 0) / ids.length, def: ids.reduce((n, id) => n + TEAMS[id].def, 0) / ids.length };
})();

/** The average conference lean, so leans give each conference its style without adding strength overall. */
const MEAN_LEAN = (() => {
  const ids = Object.keys(TEAMS) as TeamId[];
  const lean = (id: TeamId) => CONFERENCES[TEAMS[id].conf]?.lean ?? { off: 0, def: 0 };
  return { off: ids.reduce((n, id) => n + lean(id).off, 0) / ids.length, def: ids.reduce((n, id) => n + lean(id).def, 0) / ids.length };
})();

export function driftRatings(prev: Ratings, seed: number, season: number, team: TeamId = "stallions"): Ratings {
  const rng = makeRng(hashSeed("drift", seed, season));
  const next = { ...prev };
  for (const id of ALL_TEAMS) {
    if (id === team) continue;
    // Each conference pulls its teams toward its identity (e.g. Delta League defenses, Redrock offenses).
    const lean = CONFERENCES[TEAMS[id].conf]?.lean ?? { off: 0, def: 0 };
    const step = (x: number, target: number) => {
      const pull = (target - x) * 0.15;
      return Math.round(Math.max(66, Math.min(93, x + pull + (rng() - 0.5) * 6)));
    };
    // Each program drifts toward a blend of its usual level and the league's middle: strong programs stay
    // strong, weak ones can climb, and the league as a whole doesn't get stronger every year.
    const target = (side: "off" | "def") => (TEAMS[id][side] + LEAGUE_MEAN[side]) / 2 + lean[side] - MEAN_LEAN[side];
    next[id] = { off: step(prev[id].off, target("off")), def: step(prev[id].def, target("def")) };
  }
  return next;
}

// ---- Players --------------------------------------------------------------------

/** Hidden potential: how far a player can still grow. Younger players have more room. */
export function potentialOf(p: Player): number {
  if (p.pot) return p.pot;
  const rng = makeRng(hashSeed("pot", p.id));
  const room = { HS: [8, 14], Fr: [6, 14], So: [4, 10], Jr: [2, 6], Sr: [0, 2] }[p.yr];
  return Math.min(99, p.ovr + room[0] + Math.floor(rng() * (room[1] - room[0] + 1)));
}

const NEXT_YEAR: Record<Player["yr"], Year | null> = { HS: "Fr", Fr: "So", So: "Jr", Jr: "Sr", Sr: null };

const FIRST = [
  "Aiden", "Bryson", "Cade", "Darian", "Ezra", "Gavin", "Hayden", "Jace", "Kendrick", "Landon", "Micah", "Nate", "Omari", "Reid", "Silas",
  "Tristan", "Xander", "Zion", "Brody", "Camden", "Amari", "Beau", "Caleb", "Dillon", "Elijah", "Finn", "Grady", "Hollis", "Isaac", "Jalen",
  "Keon", "Luca", "Marcus", "Noah", "Owen", "Preston", "Quincy", "Rashad", "Tyrese", "Wyatt",
];
const LAST = [
  "Abbott", "Barrera", "Cobb", "Delacruz", "Easley", "Flores", "Gamble", "Hargrove", "Isom", "Jefferson", "Kimble", "Landry", "Moreno",
  "Norwood", "Oakes", "Pickett", "Rios", "Sandoval", "Thibodeaux", "Vaughn", "Alston", "Bridges", "Crowder", "Dunbar", "Ellington", "Fontenot",
  "Garrison", "Hollins", "Ivory", "Jamison", "Kearse", "Lockett", "Mabry", "Nunez", "Ortega", "Prescott", "Ransom", "Strickland", "Tolliver", "Whitaker",
];
const TOWNS = [
  "Austin, TX", "Houston, TX", "Dallas, TX", "San Antonio, TX", "Lubbock, TX", "Shreveport, LA", "Tulsa, OK", "Little Rock, AR", "Albuquerque, NM", "Baton Rouge, LA",
  "Mobile, AL", "Jackson, MS", "Birmingham, AL", "Phoenix, AZ", "Las Vegas, NV", "Salt Lake City, UT", "Denver, CO", "Fresno, CA", "Richmond, VA", "Charlotte, NC",
  "Baltimore, MD", "Louisville, KY", "Pittsburgh, PA", "Columbus, OH", "Jacksonville, FL", "Tampa, FL", "Savannah, GA", "Atlanta, GA", "Charleston, SC", "Wichita, KS",
  "Omaha, NE", "Sioux Falls, SD", "Des Moines, IA", "Fargo, ND", "Oklahoma City, OK", "Fort Worth, TX",
];

export interface OffseasonReport {
  graduated: Player[];
  enrolled: Player[]; // high-school signees from earlier seasons joining now
  progressed: { player: Player; from: number; to: number }[];
  transfersOut: Player[]; // your players who left through the portal
  transfersIn: Player[]; // transfers you signed
  recruits: Player[]; // high-school class you signed
  walkOns: Player[]; // filled automatically where a position was still short
  drafted?: import("./draft").DraftPick[]; // your players taken in the NFL Draft this spring
  spring?: { player: Player; from: number; to: number }[]; // spring practice gains
}

export const emptyReport = (): OffseasonReport => ({ graduated: [], enrolled: [], progressed: [], transfersOut: [], transfersIn: [], recruits: [], walkOns: [] });

/** Seniors leave; everyone else moves up a class and develops toward their potential; signees enroll. */
export function ageRoster(players: Player[], seed: number, season: number) {
  const rng = makeRng(hashSeed("offseason", seed, season));
  const report = emptyReport();
  const next: Player[] = [];
  for (const p of players) {
    // A redshirt keeps his class year (and develops a bit more for the year of practice).
    const yr = p.redshirt ? (p.yr as Year) : NEXT_YEAR[p.yr];
    if (!yr) {
      report.graduated.push(p);
      continue;
    }
    const pot = potentialOf(p);
    let ovr = p.ovr;
    if (p.yr === "HS") report.enrolled.push(p);
    else {
      const gain = Math.max(0, Math.round((pot - p.ovr) * 0.48 + (rng() - 0.35) * 3)) + (p.redshirt ? 1 : 0);
      ovr = Math.min(pot, p.ovr + gain);
      if (ovr !== p.ovr) report.progressed.push({ player: p, from: p.ovr, to: ovr });
    }
    next.push(p.redshirt ? { ...p, yr, ovr, pot, redshirt: false, rsUsed: true } : { ...p, yr, ovr, pot });
  }
  return { players: next, report };
}

/** Make up a believable player. Used for walk-ons, recruits and transfers. */
export function makePerson(key: (string | number)[]) {
  const r = makeRng(hashSeed("person", ...key));
  return {
    name: `${FIRST[Math.floor(r() * FIRST.length)]} ${LAST[Math.floor(r() * LAST.length)]}`,
    hometown: TOWNS[Math.floor(r() * TOWNS.length)],
    rng: r,
  };
}

export function freeNumber(players: Player[], rng: () => number) {
  const used = new Set(players.map((p) => p.num));
  let num = 10 + Math.floor(rng() * 89);
  for (let i = 0; i < 99 && used.has(num); i++) num = 1 + (num % 99);
  return num;
}

/**
 * Before a season starts: walk-ons fill any position without a starter plus one backup,
 * then the depth chart keeps returners in the user's order and slots newcomers in by rating.
 */
export function fillAndOrder(players: Player[], depth: Record<Pos, string[]>, seed: number, season: number) {
  const next = [...players];
  const walkOns: Player[] = [];
  for (const pos of POS_ORDER) {
    const have = next.filter((p) => p.pos === pos && p.yr !== "HS").length;
    const need = STARTERS[pos] + (pos === "K" || pos === "P" ? 0 : 1) - have;
    for (let i = 0; i < need; i++) {
      const who = makePerson(["walkon", seed, season, pos, i]);
      const ovr = 62 + Math.floor(who.rng() * 7);
      const w: Player = {
        id: `wo-${season}-${pos}-${i}`,
        name: uniqueName(who.name, new Set(next.map((x) => x.name))),
        num: freeNumber(next, who.rng),
        pos,
        yr: "Fr",
        ovr,
        pot: Math.min(90, ovr + 8 + Math.floor(who.rng() * 8)),
        hometown: who.hometown,
        nil: 0,
        source: "walkon",
      };
      next.push(w);
      walkOns.push(w);
    }
  }

  const byId = new Map(next.map((p) => [p.id, p]));
  const newDepth = {} as Record<Pos, string[]>;
  for (const pos of POS_ORDER) {
    const returning = (depth[pos] ?? []).filter((id) => byId.has(id) && byId.get(id)!.yr !== "HS");
    const newcomers = next.filter((p) => p.pos === pos && p.yr !== "HS" && !returning.includes(p.id));
    const merged = [...returning];
    for (const n of newcomers.sort((a, b) => b.ovr - a.ovr)) {
      const at = merged.findIndex((id) => byId.get(id)!.ovr < n.ovr);
      merged.splice(at < 0 ? merged.length : at, 0, n.id);
    }
    newDepth[pos] = merged;
  }
  return { players: next, depth: newDepth, walkOns };
}
