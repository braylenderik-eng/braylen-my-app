// In-season recruiting. The board for next year's class opens with the season; each regular-season
// week you spend recruiting points on pitches and official visits while rival schools push back.
// Only prospects with an NIL/revenue-share offer can sign. On Early Signing Day (the December
// signing period, right after the last regular-season week) each offered prospect signs with you or
// his top rival. Signees enroll in the offseason. Pure functions.

import { TEAMS, type TeamId } from "./data";
import { hashSeed, makeRng } from "./rng";
import { inRegion } from "./league";
import { playingTime, recruitAsk } from "./economy";
import { moneyEdge, offerAmount, rivalOpening, rivalRaise, yearsBonus } from "./negotiation";
import { POS_ORDER, STARTERS, uniqueName, type Player, type Pos } from "./roster";
import { ALL_TEAMS, freeNumber, makePerson } from "./season";

export const ROSTER_MAX = 40; // the game tracks ~40 key players (real FBS rosters are capped at 105)
export const PITCH_COST = 1;
export const VISIT_COST = 4;
export const MAX_PITCHES_PER_WEEK = 3;
/** Interest lost on top of the offer's own boost when you pull an offer. */
export const WITHDRAW_PENALTY = 2;
export const SIGNING_DAY = "Dec 2–4"; // early signing period

export interface Prospect {
  id: string;
  name: string;
  pos: Pos;
  stars: 2 | 3 | 4 | 5;
  ovr: number;
  pot: number;
  ask: number;
  hometown: string;
  rival: TeamId; // the school recruiting him hardest
  you: number; // interest in your program, 0-100
  them: number; // interest in the rival
  visited: boolean;
  offered: boolean;
  pitchesThisWeek: number;
  status: "open" | "signed" | "lost";
  fit?: boolean; // fits your offensive or defensive scheme
  room?: "path" | "crowded"; // a path to start, or a crowded depth chart, at his position
  rivalOffer?: number; // the rival school's NIL offer
  offerAmt?: number; // your offer (when offered)
  years?: number; // length of your offer
  counter?: number; // he countered your lowball at this amount
  warmth?: number; // interest your offer (and raises) added; withdrawing takes it back
  local?: boolean; // from your conference's home region
}

export interface RecruitingState {
  classSeason: number; // the season these prospects enroll for
  board: Prospect[];
  week: number; // 1-based recruiting week
  weeks: number; // recruiting weeks before Signing Day
  points: number;
  pointsPerWeek: number;
  signed: boolean; // Signing Day has happened
  log: string[];
}

const pick = <T,>(rng: () => number, xs: readonly T[]) => xs[Math.floor(rng() * xs.length)];
const clamp = (x: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, x));

/** Positions where the roster is thin (counting seniors as already gone) weigh more on the board. */
export function needWeights(players: Player[]): [Pos, number][] {
  return POS_ORDER.map((pos) => {
    const have = players.filter((p) => p.pos === pos && p.yr !== "Sr").length;
    const want = STARTERS[pos] + 1;
    const base = pos === "K" || pos === "P" ? 0.3 : STARTERS[pos];
    return [pos, base * (have < want ? 2.2 : 1)];
  });
}

export function weightedPos(rng: () => number, weights: [Pos, number][]): Pos {
  const total = weights.reduce((n, [, w]) => n + w, 0);
  let roll = rng() * total;
  for (const [pos, w] of weights) {
    roll -= w;
    if (roll <= 0) return pos;
  }
  return weights[weights.length - 1][0];
}

/**
 * The big board for a recruiting class. `weeks` is how many regular-season weeks are left before
 * Signing Day; points per week scale so a short cycle (Season 1 starts at Week 11) still matters.
 */
export function createBoard(
  players: Player[],
  seed: number,
  classSeason: number,
  prestige: number,
  weeks: number,
  team: TeamId = "stallions",
  fit: Pos[] = [],
  bonus = 0, // draft pedigree: recent NFL picks make the pitch easier
): RecruitingState {
  const weights = needWeights(players);
  const others = ALL_TEAMS.filter((t) => t !== team);
  // A short cycle means you're joining late: interest has already built up on both sides.
  const head = weeks < 6 ? 8 : 0;
  // 40 prospects: enough to fill a full class even though you'll lose some battles. (The first 24 are
  // the original board, so their order and ids are unchanged.)
  const STAR_SPREAD: (2 | 3 | 4 | 5)[] = [5, 5, 4, 4, 4, 4, 4, 4, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 5, 4, 4, 4, 4, 3, 3, 3, 3, 3, 3, 3, 2, 2, 2, 2];
  const board: Prospect[] = STAR_SPREAD.map((stars, i) => {
    const who = makePerson(["recruit", seed, classSeason, i]);
    const r = who.rng;
    const pos = weightedPos(r, weights);
    const local = inRegion(team, who.hometown);
    const ovr = { 5: 77, 4: 73, 3: 69, 2: 65 }[stars] + Math.floor(r() * 6);
    const room = playingTime(players, pos, ovr + 6, STARTERS[pos]);
    return {
      id: `hs-${classSeason}-${i}`,
      name: who.name,
      pos,
      stars,
      ovr,
      pot: { 5: 94, 4: 88, 3: 82, 2: 77 }[stars] + Math.floor(r() * 7),
      ask: recruitAsk(stars, pos, r),
      hometown: who.hometown,
      rival: pick(r, others),
      // Prospects who fit your schemes lean your way; others take a little more convincing.
      // Prestige helps, but playing time, scheme fit and home region matter as much as the brand.
      you: clamp(Math.round(52 - stars * 6 + prestige * 15 + head + (r() - 0.5) * 16 + (fit.length ? (fit.includes(pos) ? 8 : -3) : 0) + (local ? 6 : 0) + (room === "path" ? 8 : room === "crowded" ? -8 : 0) + bonus)),
      them: clamp(Math.round(24 + stars * 5 + head + (r() - 0.5) * 16)),
      visited: false,
      offered: false,
      pitchesThisWeek: 0,
      status: "open" as const,
      fit: fit.includes(pos),
      room,
      local,
    };
  });
  // Rival schools' opening offers: hotter for the best prospects.
  for (const p of board) p.rivalOffer = rivalOpening(p.ask, makeRng(hashSeed("rival-offer", seed, p.id))(), p.stars >= 5 ? 0.1 : p.stars === 4 ? 0.05 : 0);
  const pointsPerWeek = Math.max(4, Math.round(36 / weeks));
  return { classSeason, board, week: 1, weeks, points: pointsPerWeek, pointsPerWeek, signed: false, log: [] };
}

/** Roster spots next season: seniors leave, signees and offers take spots. */
/** Roster room next season (seniors counted as gone; earlier signees count). Offers don't use it up. */
export function openSpotsNextYear(players: Player[], rec?: RecruitingState | null) {
  void rec; // kept for callers; offers no longer use up spots
  const returning = players.filter((p) => p.yr !== "Sr").length; // includes earlier high-school signees
  return Math.max(0, ROSTER_MAX - returning);
}

/** Like real programs, you can offer more players than you have room for: up to twice your open spots. */
export const offerLimit = (spots: number) => Math.max(0, spots * 2);
export const offersOut = (rec: RecruitingState) => rec.board.filter((p) => p.offered && p.status === "open").length;

/** Chance a prospect with an offer picks you on Signing Day. */
export function commitChance(p: Pick<Prospect, "you" | "them"> & Partial<Pick<Prospect, "offerAmt" | "rivalOffer" | "ask">>) {
  const money = moneyEdge(p.offerAmt ?? 0, p.rivalOffer ?? 0, p.ask ?? 0);
  return 1 / (1 + Math.exp(-(p.you + money - p.them) / 7));
}

export function pitch(rec: RecruitingState, id: string, seed: number): RecruitingState {
  const p = rec.board.find((x) => x.id === id);
  if (rec.signed || !p || p.status !== "open" || rec.points < PITCH_COST || p.pitchesThisWeek >= MAX_PITCHES_PER_WEEK) return rec;
  const rng = makeRng(hashSeed("pitch", seed, id, rec.week, p.pitchesThisWeek));
  const gain = Math.round(8 - p.pitchesThisWeek * 2 + rng() * 4); // diminishing within a week
  return {
    ...rec,
    points: rec.points - PITCH_COST,
    board: rec.board.map((x) => (x.id === id ? { ...x, you: clamp(x.you + gain), pitchesThisWeek: x.pitchesThisWeek + 1 } : x)),
  };
}

export function visit(rec: RecruitingState, id: string, seed: number): RecruitingState {
  const p = rec.board.find((x) => x.id === id);
  if (rec.signed || !p || p.status !== "open" || p.visited || rec.points < VISIT_COST) return rec;
  const rng = makeRng(hashSeed("visit", seed, id));
  const gain = 15 + Math.round(rng() * 10);
  return {
    ...rec,
    points: rec.points - VISIT_COST,
    board: rec.board.map((x) => (x.id === id ? { ...x, you: clamp(x.you + gain), visited: true } : x)),
    log: [`Official visit: ${p.name} (+${gain} interest).`, ...rec.log],
  };
}

const k = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` : `${Math.round(n / 1000)}K`);

/**
 * Make an offer: required to sign him; reserves the money and a roster spot. Offer above his ask and he
 * warms up; offer a multi-year deal and he likes the security. Lowball him and he takes it only if he's
 * already sold on you; otherwise he counters at his price and nothing is reserved.
 */
export function offer(rec: RecruitingState, id: string, nil: number, spots: number, amount?: number, years = 1) {
  const p = rec.board.find((x) => x.id === id);
  const amt = amount ?? p?.ask ?? 0;
  if (rec.signed || !p || p.status !== "open" || p.offered || nil < amt || offersOut(rec) >= offerLimit(spots) || amt <= 0) return { rec, nil };
  if (amt < p.ask && p.you < p.them + 5) {
    const counter = Math.max(p.ask, offerAmount(p.rivalOffer ?? p.ask, 0.95));
    const note = `${p.name} turned down the lowball and countered at ${k(counter)}.`;
    return { nil, rec: { ...rec, board: rec.board.map((x) => (x.id === id ? { ...x, counter } : x)), log: [note, ...rec.log] } };
  }
  const warmth = 5 + (amt > p.ask ? 3 : amt < p.ask ? -3 : 0) + yearsBonus(years);
  return {
    nil: nil - amt,
    rec: {
      ...rec,
      board: rec.board.map((x) => (x.id === id ? { ...x, offered: true, offerAmt: amt, years, counter: undefined, warmth: clamp(x.you + warmth) - x.you, you: clamp(x.you + warmth) } : x)),
    },
  };
}

/** Raise an offer you've already made (in a bidding war): costs the difference. */
export function raise(rec: RecruitingState, id: string, nil: number, amount: number) {
  const p = rec.board.find((x) => x.id === id);
  const cur = p?.offerAmt ?? p?.ask ?? 0;
  if (rec.signed || !p || !p.offered || p.status !== "open" || amount <= cur || nil < amount - cur) return { rec, nil };
  return {
    nil: nil - (amount - cur),
    rec: { ...rec, board: rec.board.map((x) => (x.id === id ? { ...x, offerAmt: amount, warmth: (x.warmth ?? 5) + clamp(x.you + 3) - x.you, you: clamp(x.you + 3) } : x)) },
  };
}

export function withdraw(rec: RecruitingState, id: string, nil: number) {
  const p = rec.board.find((x) => x.id === id);
  if (rec.signed || !p || !p.offered || p.status !== "open") return { rec, nil };
  return {
    nil: nil + (p.offerAmt ?? p.ask),
    // He gives back everything the offer won you, and a little more: he noticed you pulling it.
    rec: {
      ...rec,
      board: rec.board.map((x) =>
        x.id === id ? { ...x, offered: false, offerAmt: undefined, years: undefined, warmth: undefined, you: clamp(x.you - (x.warmth ?? 5) - WITHDRAW_PENALTY) } : x,
      ),
    },
  };
}

/** A regular-season week passes: rivals push, unattended prospects cool off, points refresh. */
export function advanceWeek(rec: RecruitingState, seed: number, season: number, week: number): RecruitingState {
  if (rec.signed) return rec;
  const rng = makeRng(hashSeed("rec-week", seed, season, week));
  const scale = 3 / rec.weeks; // the same total rival push whether the cycle is 2 or 12 weeks
  const raises: string[] = [];
  const board = rec.board.map((p0) => {
    if (p0.status !== "open") return p0;
    let p = p0;
    // Bidding wars: rivals chase the top prospects you've offered with more money.
    if (p.offered && p.stars >= 4 && rng() < 0.22) {
      const rivalOffer = rivalRaise(p.rivalOffer ?? p.ask, rng());
      raises.push(`${TEAMS[p.rival].name} raised their offer for ${p.name} to ${k(rivalOffer)}.`);
      p = { ...p, rivalOffer };
    }
    const push = Math.round((3 + rng() * (4 + p.stars * 2)) * scale);
    const fade = p.pitchesThisWeek === 0 && !p.visited ? Math.round(3 * scale) : 0;
    return { ...p, them: clamp(p.them + push), you: clamp(p.you - fade), pitchesThisWeek: 0 };
  });
  return { ...rec, board, week: rec.week + 1, points: rec.pointsPerWeek, log: [...raises, ...rec.log] };
}

/** Early Signing Day: offered prospects sign with you or their top rival. Signees join as high-school signees. */
export function signingDay(players: Player[], rec: RecruitingState, nil: number, seed: number, spots = openSpotsNextYear(players, rec)) {
  const rng = makeRng(hashSeed("signing-day", seed, rec.classSeason));
  const signees: Player[] = [];
  const log: string[] = [];
  let next = players;
  // Who picks you (decided in board order, so it's reproducible), then the best of them fill your spots.
  const picks = new Set(rec.board.filter((p) => p.status === "open" && p.offered && rng() < commitChance(p)).map((p) => p.id));
  const room = new Set(
    rec.board
      .filter((p) => picks.has(p.id))
      .sort((a, b) => b.stars - a.stars || b.pot - a.pot)
      .slice(0, spots)
      .map((p) => p.id),
  );
  const board = rec.board.map((p) => {
    if (p.status !== "open") return p;
    if (!p.offered) return { ...p, status: "lost" as const };
    if (picks.has(p.id) && !room.has(p.id)) {
      nil += p.offerAmt ?? p.ask;
      log.push(`${"★".repeat(p.stars)} ${p.pos} ${p.name} picked you, but you had no room. His offer money is back.`);
      return { ...p, status: "lost" as const };
    }
    if (room.has(p.id)) {
      const pl: Player = { id: p.id, name: uniqueName(p.name, new Set(next.map((x) => x.name))), num: freeNumber(next, rng), pos: p.pos, yr: "HS", ovr: p.ovr, pot: p.pot, hometown: p.hometown, nil: p.offerAmt ?? p.ask, source: "recruit", contractYears: p.years ?? 1 };
      next = [...next, pl];
      signees.push(pl);
      log.push(`${"★".repeat(p.stars)} ${p.pos} ${p.name} signed with you.`);
      return { ...p, status: "signed" as const };
    }
    nil += p.offerAmt ?? p.ask;
    log.push(`${"★".repeat(p.stars)} ${p.pos} ${p.name} signed with ${TEAMS[p.rival].name}.`);
    return { ...p, status: "lost" as const };
  });
  return { players: next, nil, signees, rec: { ...rec, board, signed: true, points: 0, log: [...log.reverse(), ...rec.log] } };
}
