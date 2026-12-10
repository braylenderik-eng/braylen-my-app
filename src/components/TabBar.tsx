"use client";

import { externalLinkClick } from "@/lib/native";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import type { GameState } from "@/lib/game/state";
import { cx } from "./ui";
import { FEEDBACK_URL } from "@/lib/site";

// Simple line icons (24px grid, drawn with currentColor).
const Icon = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
);
const ICONS = {
  home: (
    <Icon>
      <path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z" />
    </Icon>
  ),
  game: (
    <Icon>
      <ellipse cx="12" cy="12" rx="9" ry="5.5" transform="rotate(-35 12 12)" />
      <path d="M9.5 14.5l5-5M10.5 11l2.5 2.5M12 9.5l2.5 2.5" />
    </Icon>
  ),
  roster: (
    <Icon>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" />
      <circle cx="17" cy="9" r="2.4" />
      <path d="M16 14.2c2.3.1 4 1.6 4.5 4.3" />
    </Icon>
  ),
  recruit: (
    <Icon>
      <path d="M12 3.5l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z" />
    </Icon>
  ),
  portal: (
    <Icon>
      <path d="M4 8h13l-3-3M20 16H7l3 3" />
    </Icon>
  ),
  more: (
    <Icon>
      <circle cx="5" cy="12" r="1.3" fill="currentColor" />
      <circle cx="12" cy="12" r="1.3" fill="currentColor" />
      <circle cx="19" cy="12" r="1.3" fill="currentColor" />
    </Icon>
  ),
};

const ALL = [
  { href: "/portal", label: "Transfer portal" },
  { href: "/recruiting", label: "Recruiting" },
  { href: "/rankings", label: "Rankings" },
  { href: "/stats", label: "Stats & awards" },
  { href: "/news", label: "News" },
  { href: "/coach", label: "Coach & career" },
];

/** Phone navigation: four main tabs plus a More sheet. In the offseason, the portal takes recruiting's tab. */
export function TabBar({
  state,
  path,
  dots,
  onNewDynasty,
  onBackup,
  onUpdates,
  onMoveToApp,
  onBringSave,
  notify,
}: {
  state: GameState;
  path: string;
  dots: Set<string>;
  onNewDynasty: () => void;
  onBackup: () => void;
  onUpdates?: () => void;
  onMoveToApp?: () => void;
  onBringSave?: () => void;
  notify?: { on: boolean; note?: string; toggle: () => void }; // app only
}) {
  const [more, setMore] = useState(false);
  const off = !!state.offseason;
  const tabs = [
    { href: "/", label: "Home", icon: ICONS.home },
    { href: "/sim", label: "Game", icon: ICONS.game },
    { href: "/roster", label: "Roster", icon: ICONS.roster },
    off ? { href: "/portal", label: "Portal", icon: ICONS.portal } : { href: "/recruiting", label: "Recruit", icon: ICONS.recruit },
  ];
  const extra = ALL.filter((x) => !tabs.some((t) => t.href === x.href) && (x.href !== "/coach" || state.coach));
  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const moreActive = extra.some((x) => isActive(x.href));

  // Close the sheet on navigation.
  const [lastPath, setLastPath] = useState(path);
  if (lastPath !== path) {
    setLastPath(path);
    setMore(false);
  }
  useEffect(() => {
    if (!more) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMore(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [more]);

  const tabClass = (active: boolean) =>
    cx("font-display relative flex flex-1 flex-col items-center gap-0.5 pt-2 pb-1.5 text-[10px] tracking-widest transition-colors", active ? "text-accent-hi" : "text-muted");
  const dot = <span className="absolute top-1.5 left-1/2 ml-2.5 size-2 rounded-full bg-accent-hi ring-2 ring-bg" />;

  return (
    <>
      {more && (
        <div className="fixed inset-0 z-40 bg-black/50 md:hidden" onClick={() => setMore(false)}>
          <div
            role="dialog"
            aria-label="More"
            className="absolute inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] rounded-t-xl border-t border-line bg-panel p-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <ul className="divide-y divide-line/60">
              {extra.map((x) => (
                <li key={x.href}>
                  <Link href={x.href} className={cx("font-display flex items-center justify-between px-3 py-3.5 text-sm tracking-wider", isActive(x.href) ? "text-accent-hi" : "text-text")}>
                    {x.label}
                    {dots.has(x.href) && <span className="size-2 rounded-full bg-accent-hi" />}
                  </Link>
                </li>
              ))}
              {FEEDBACK_URL && (
                <li>
                  <a href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer" onClick={(e) => externalLinkClick(e, FEEDBACK_URL)} className="font-display flex w-full px-3 py-3.5 text-sm tracking-wider text-accent-hi">
                    Send feedback
                  </a>
                </li>
              )}
              {onUpdates && (
                <li>
                  <button
                    onClick={() => {
                      setMore(false);
                      onUpdates();
                    }}
                    className="font-display w-full px-3 py-3.5 text-left text-sm tracking-wider text-accent-hi"
                  >
                    Get updates
                  </button>
                </li>
              )}
              {onMoveToApp && (
                <li>
                  <button
                    onClick={() => {
                      setMore(false);
                      onMoveToApp();
                    }}
                    className="font-display w-full px-3 py-3.5 text-left text-sm tracking-wider text-text"
                  >
                    Move to app
                  </button>
                </li>
              )}
              {onBringSave && (
                <li>
                  <button
                    onClick={() => {
                      setMore(false);
                      onBringSave();
                    }}
                    className="font-display w-full px-3 py-3.5 text-left text-sm tracking-wider text-text"
                  >
                    Bring a save from the website
                  </button>
                </li>
              )}
              {notify && (
                <li>
                  <button onClick={notify.toggle} aria-pressed={notify.on} className="font-display w-full px-3 py-3.5 text-left text-sm tracking-wider text-text">
                    Notifications: {notify.on ? "On" : "Off"}
                  </button>
                  {notify.note && (
                    <p role="status" className="px-3 pb-3 text-xs text-muted">
                      {notify.note}
                    </p>
                  )}
                </li>
              )}
              <li>
                <button
                  onClick={() => {
                    setMore(false);
                    onBackup();
                  }}
                  className="font-display w-full px-3 py-3.5 text-left text-sm tracking-wider text-text"
                >
                  Save backup
                </button>
              </li>
              <li>
                <button
                  onClick={() => {
                    setMore(false);
                    onNewDynasty();
                  }}
                  className="font-display w-full px-3 py-3.5 text-left text-sm tracking-wider text-muted"
                >
                  New dynasty
                </button>
              </li>
            </ul>
          </div>
        </div>
      )}
      <nav aria-label="Tabs" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="flex">
          {tabs.map((t) => (
            <Link key={t.href} href={t.href} aria-current={isActive(t.href) ? "page" : undefined} className={tabClass(isActive(t.href))}>
              {t.icon}
              {t.label}
              {dots.has(t.href) && dot}
            </Link>
          ))}
          <button aria-expanded={more} onClick={() => setMore((m) => !m)} className={tabClass(more || moreActive)}>
            {ICONS.more}
            More
            {extra.some((x) => dots.has(x.href)) && dot}
          </button>
        </div>
      </nav>
    </>
  );
}
