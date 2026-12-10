"use client";

import { externalLinkClick } from "@/lib/native";
import Link from "next/link";
import { useState } from "react";
import { guideProgress, GUIDE_STEPS, type GuideStepId } from "@/lib/game/guide";
import type { GameState } from "@/lib/game/state";
import { useGame } from "./GameProvider";
import { cx, Panel } from "./ui";
import { FEEDBACK_URL } from "@/lib/site";

/** The dashboard checklist for a new coach's first week. */
export function GuideCard({ state }: { state: GameState }) {
  const { dispatch } = useGame();
  const g = guideProgress(state.guide, state.recaps.length);
  if (!g.active) return null;
  const next = g.steps.find((s) => !s.done);
  return (
    <Panel
      kicker={g.complete ? "All set" : `Your first week · ${g.done} of ${g.total}`}
      title={g.complete ? "You know the basics" : "Getting started"}
      className="mb-5 border-accent/40"
      bodyClassName="p-0"
    >
      {/* Progress */}
      <div className="flex gap-1 px-4 pt-3">
        {g.steps.map((s) => (
          <span key={s.id} className={cx("h-1 flex-1 rounded-full", s.done ? "bg-accent" : "bg-line")} />
        ))}
      </div>
      <ol className="divide-y divide-line/60">
        {g.steps.map((s, i) => (
          <li key={s.id} className={cx("flex items-start gap-3 px-4 py-3", s === next && "bg-accent/5")}>
            <span
              className={cx(
                "font-display grid size-6 shrink-0 place-items-center rounded-full text-xs",
                s.done ? "bg-accent text-white" : s === next ? "ring-1 ring-accent text-accent-hi" : "bg-bg-2 text-dim",
              )}
              aria-hidden
            >
              {s.done ? "✓" : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className={cx("font-semibold", s.done && "text-muted line-through decoration-line-2")}>{s.title}</p>
              {s === next && <p className="mt-0.5 text-sm text-muted">{s.tip}</p>}
              {s === next && (
                <Link href={s.href} className="font-display mt-2 inline-block rounded-md bg-accent px-3 py-1.5 text-xs tracking-widest text-white hover:bg-accent-hi sm:hidden">
                  {s.cta}
                </Link>
              )}
            </div>
            {s === next && (
              <Link href={s.href} className="font-display hidden shrink-0 rounded-md bg-accent px-3 py-1.5 text-xs tracking-widest text-white hover:bg-accent-hi sm:inline-block">
                {s.cta}
              </Link>
            )}
            {s.done && <span className="sr-only">Done</span>}
          </li>
        ))}
      </ol>
      <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5">
        <p className="text-xs text-dim">
          {g.complete
            ? "From here: keep recruiting each week, survive Signing Day, then work the January transfer window."
            : "Each step checks itself off when you do it."}
        </p>
        {g.complete && FEEDBACK_URL && (
          <a href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer" onClick={(e) => externalLinkClick(e, FEEDBACK_URL)} className="font-display shrink-0 text-xs tracking-widest text-accent-hi hover:text-text">
            Tell us what you think
          </a>
        )}
        <button onClick={() => dispatch({ type: "guide/hide" })} className="font-display shrink-0 text-xs tracking-widest text-muted hover:text-text">
          {g.complete ? "Close" : "Hide guide"}
        </button>
      </div>
    </Panel>
  );
}

/**
 * A one-line tip at the top of a page: the first of `steps` not done yet. Captured when the page opens (after the
 * save loads), so a step the visit itself completes keeps its tip up for that visit.
 */
export function GuideTip({ state, steps }: { state: GameState; steps: GuideStepId[] }) {
  const { hydrated } = useGame();
  const [shown, setShown] = useState<GuideStepId | "none" | null>(null);
  if (hydrated && shown === null) {
    const g = guideProgress(state.guide, state.recaps.length);
    const s = g.active && !g.complete ? g.steps.find((x) => steps.includes(x.id) && !x.done) : undefined;
    setShown(s?.id ?? "none");
  }
  const s = GUIDE_STEPS.find((x) => x.id === shown);
  if (!s || !state.guide || state.guide.hidden) return null;
  // A step done on this page (an offer sent, a game played) swaps its tip for a short confirmation.
  const done = guideProgress(state.guide, state.recaps.length).steps.find((x) => x.id === s.id)?.done && s.id !== "roster" && s.id !== "plan";
  const n = GUIDE_STEPS.indexOf(s) + 1;
  return (
    <div role="note" className={cx("mb-4 flex items-start gap-3 rounded-md border px-3 py-2.5 text-sm", done ? "border-good/40 bg-good/10" : "border-accent/40 bg-accent/10")}>
      <span className={cx("font-display mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] tracking-widest text-white", done ? "bg-good" : "bg-accent")}>
        {done ? "Done" : `Tip ${n}/${GUIDE_STEPS.length}`}
      </span>
      <p className="text-text">{done ? `${s.title}: done. Head back to the dashboard for the next step.` : s.tip}</p>
    </div>
  );
}
