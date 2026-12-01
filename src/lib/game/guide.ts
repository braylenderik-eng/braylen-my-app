// The first-week guide for new players: four things to do, each ticked off by actually doing it. Pure.

export type GuideStepId = "roster" | "plan" | "offer" | "game";

export interface GuideState {
  seen: GuideStepId[]; // steps completed (pages visited, offers made)
  hidden: boolean; // the player closed the guide
}

export interface GuideStep {
  id: GuideStepId;
  title: string;
  tip: string; // the one-liner shown on the step's page
  href: string;
  cta: string;
}

export const GUIDE_STEPS: GuideStep[] = [
  {
    id: "roster",
    title: "Meet your roster",
    tip: "Your best healthy players start. Tap a name for his card: ratings, pay, and his NFL Draft outlook.",
    href: "/roster",
    cta: "Open roster",
  },
  {
    id: "plan",
    title: "Set a game plan",
    tip: "Pick an offense and a defense for this week's opponent. The odds update as you change them.",
    href: "/sim",
    cta: "Game plan",
  },
  {
    id: "offer",
    title: "Offer a recruit",
    tip: "Only prospects with an offer can sign on Signing Day. Tap Make offer, pick an amount and a length, and send it.",
    href: "/recruiting",
    cta: "Recruiting",
  },
  {
    id: "game",
    title: "Play a game live",
    tip: "Hit Play live to watch it snap by snap. You'll get the big calls: 4th downs, two-point tries, halftime changes.",
    href: "/sim",
    cta: "Play live",
  },
];

export const newGuide = (): GuideState => ({ seen: [], hidden: false });

/** Mark a step done (no-op without a guide or if it's already done). */
export function markGuide(g: GuideState | null | undefined, step: GuideStepId): GuideState | null | undefined {
  if (!g || g.seen.includes(step)) return g;
  return { ...g, seen: [...g.seen, step] };
}

/** Which steps are done. A game counts once any week's recap exists. */
export function guideProgress(g: GuideState | null | undefined, gamesPlayed: number) {
  const steps = GUIDE_STEPS.map((s) => ({ ...s, done: s.id === "game" ? gamesPlayed > 0 || g?.seen.includes("game") : !!g?.seen.includes(s.id) }));
  const done = steps.filter((s) => s.done).length;
  return { steps, done, total: steps.length, active: !!g && !g.hidden, complete: done === steps.length };
}
