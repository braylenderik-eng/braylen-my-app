// Which reminder (if any) the app should send, chosen only from what's in the save.
// The game world never moves while the app is closed, so every notice is about something
// already waiting for the player.
import { money } from "../format";
import { FINAL_WEEK, TEAMS, type TeamId } from "./data";
import * as L from "./league";
import * as Rec from "./recruiting";
import { currentUserFixture, isPlayoffs, type GameState } from "./state";

export type NoticeRule =
  | "decision:flip" | "decision:visit" | "decision:other"
  | "recruit:slipping" | "recruit:visit" | "recruit:outbid" | "recruit:signingDay"
  | "game:rivalry" | "game:playoff"
  | "career:fired" | "career:offer" | "portal:open" | "portal:departures" | "draft:declare";

export type Screen = "/" | "/recruiting" | "/sim" | "/portal" | "/coach";

export interface Notice {
  key: string;
  rule: NoticeRule;
  title: string;
  body: string;
  screen: Screen;
  level: number;
}

/** key → level when it was sent. */
export type SentLog = Record<string, number>;

export const RULE_ORDER: NoticeRule[] = [
  "decision:flip", "decision:visit", "decision:other",
  "recruit:slipping", "recruit:visit", "recruit:outbid", "recruit:signingDay",
  "game:rivalry", "game:playoff",
  "career:fired", "career:offer", "portal:open", "portal:departures", "draft:declare",
];

/** How much worse a level has to get before the same key fires again. */
const REFIRE: Partial<Record<NoticeRule, number>> = { "recruit:slipping": 15, "recruit:outbid": 1 };

const nm = (id: TeamId) => TEAMS[id]?.name ?? "A rival";
const stars = (n: number) => "★".repeat(n);

function decisions(s: GameState): Notice[] {
  return s.scenarios.open.map((sc) => ({
    key: `decision:${sc.id}`,
    rule: sc.kind === "flip" ? "decision:flip" : sc.kind === "visit" ? "decision:visit" : "decision:other",
    title: "Decision needed",
    body: `${sc.title}. Answer before kickoff.`,
    screen: "/",
    level: 0,
  }));
}

function recruiting(s: GameState): Notice[] {
  const rec = s.recruiting;
  if (!rec || rec.signed) return [];
  const out: Notice[] = [];
  const open = rec.board.filter((p) => p.status === "open");
  for (const p of open.filter((p) => p.offered && p.stars >= 4)) {
    const c = Rec.commitChance(p);
    if (c < 0.5)
      out.push({
        key: `slip:${p.id}`,
        rule: "recruit:slipping",
        title: `${p.name} is slipping`,
        body: `${stars(p.stars)} ${p.pos} ${p.name} is leaning toward ${nm(p.rival)} (${Math.round(c * 100)}% you). Make your pitch.`,
        screen: "/recruiting",
        level: 100 - Math.round(c * 100),
      });
  }
  const visit = open.find((p) => p.stars >= 4 && !p.visited && p.them >= p.you - 10 && rec.points >= Rec.VISIT_COST);
  if (visit)
    out.push({
      key: `visit:${visit.id}`,
      rule: "recruit:visit",
      title: `${visit.name} hasn't visited`,
      body: `${stars(visit.stars)} ${visit.pos} ${visit.name} hasn't taken his visit to you yet, and ${nm(visit.rival)} is closing in.`,
      screen: "/recruiting",
      level: 0,
    });
  for (const p of open.filter((p) => p.offered && (p.rivalOffer ?? 0) > (p.offerAmt ?? 0)))
    out.push({
      key: `outbid:${p.id}`,
      rule: "recruit:outbid",
      title: `${nm(p.rival)} outbid you`,
      body: `${nm(p.rival)} offered ${p.name} ${money(p.rivalOffer!)} to your ${money(p.offerAmt ?? 0)}. Match it?`,
      screen: "/recruiting",
      level: p.rivalOffer!,
    });
  if (rec.week === rec.weeks)
    out.push({
      key: `signing:${s.season}`,
      rule: "recruit:signingDay",
      title: "Signing Day is this week",
      body: "Last chance to land your class.",
      screen: "/recruiting",
      level: 0,
    });
  return out;
}

function games(s: GameState): Notice[] {
  const f = currentUserFixture(s);
  if (!f) return [];
  const opp = f.home === s.team ? f.away : f.home;
  if (s.week <= FINAL_WEEK) {
    const r = L.rivalryOf(s.rivalries, s.team);
    if (r && (r.a === opp || r.b === opp))
      return [{
        key: `rivalry:${s.season}`,
        rule: "game:rivalry",
        title: "Rivalry week",
        body: `${nm(opp)} for ${r.trophy}. ${r.holder === s.team ? "Keep it home." : "Bring it back."}`,
        screen: "/sim",
        level: 0,
      }];
    return [];
  }
  if (isPlayoffs(s))
    return [{
      key: `playoff:${s.season}:${s.week}`,
      rule: "game:playoff",
      title: "Playoff week",
      body: `Playoff game vs ${nm(opp)}. Set your game plan.`,
      screen: "/sim",
      level: 0,
    }];
  return [];
}

function offseason(s: GameState): Notice[] {
  const out: Notice[] = [];
  const car = s.career;
  if (car?.status === "fired")
    out.push({ key: `fired:${s.season}`, rule: "career:fired", title: "You've been fired", body: `${car.offers.length} programs want to talk.`, screen: "/coach", level: 0 });
  else if (car?.offers.length)
    for (const o of car.offers)
      out.push({ key: `offer:${s.season}:${o.team}`, rule: "career:offer", title: `${nm(o.team)} wants you`, body: o.reason, screen: "/coach", level: 0 });
  const off = s.offseason;
  if (off) {
    if (off.pool.length)
      out.push({ key: `portal:open:${s.season}`, rule: "portal:open", title: "The transfer portal is open", body: `${off.pool.length} players are looking for a new school.`, screen: "/portal", level: 0 });
    const leaving = off.departures.filter((d) => d.call === null).length;
    if (leaving)
      out.push({ key: `portal:departures:${s.season}`, rule: "portal:departures", title: "Players want out", body: `${leaving} of your players want to transfer. Keep or release them.`, screen: "/portal", level: 0 });
    if (off.declarations?.length)
      out.push({ key: `draft:declare:${s.season}`, rule: "draft:declare", title: "Draft decisions", body: `${off.declarations.length} juniors are thinking about the NFL Draft.`, screen: "/portal", level: 0 });
  }
  return out;
}

/** Every qualifying notice, in RULE_ORDER. */
export function candidates(s: GameState): Notice[] {
  const all = [...decisions(s), ...recruiting(s), ...games(s), ...offseason(s)];
  const rank = (n: Notice) => RULE_ORDER.indexOf(n.rule);
  return all.map((n, i) => [n, i] as const).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([n]) => n);
}

function due(n: Notice, sent: SentLog): boolean {
  if (!(n.key in sent)) return true;
  const step = REFIRE[n.rule];
  return step !== undefined && n.level >= sent[n.key] + step;
}

export function pickNotification(s: GameState, sent: SentLog): Notice | null {
  return candidates(s).find((n) => due(n, sent)) ?? null;
}

export function markSent(sent: SentLog, n: Notice): SentLog {
  return { ...sent, [n.key]: n.level };
}
