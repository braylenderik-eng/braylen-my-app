"use client";

import { externalLinkClick } from "@/lib/native";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { weekLabel, type GameState } from "@/lib/game/state";
import { dismissRecovered, downloadText, listRecovered } from "@/lib/recovery";
import { TEAMS } from "@/lib/game/data";
import { Button, ButtonLink, cx, Dialog } from "./ui";
import { useGame } from "./GameProvider";
import { CapRoom } from "./CapRoom";
import { TabBar } from "./TabBar";
import { SaveBackup } from "./SaveBackup";
import { GetUpdates } from "./GetUpdates";
import { MoveToApp } from "./MoveToApp";
import { BringSave } from "./BringSave";
import { useIsNativeApp } from "./useIsNativeApp";
import { NotifyPrompt } from "./NotifyPrompt";
import { useGameHaptics } from "./useGameHaptics";
import { askPermission, notificationsOff, onNoticeTap, reschedule, setNotificationsOff } from "@/lib/notifications";

/** "Move to app" stays hidden on the website until the app is in the App Store. */
const APP_LIVE = process.env.NEXT_PUBLIC_APP_LIVE === "1";
import { FEEDBACK_URL } from "@/lib/site";

const NAV = [
  { href: "/", label: "Dashboard" },
  { href: "/sim", label: "Game plan" },
  { href: "/roster", label: "Roster" },
  { href: "/recruiting", label: "Recruiting" },
  { href: "/portal", label: "Portal" },
  { href: "/rankings", label: "Rankings" },
  { href: "/stats", label: "Stats" },
  { href: "/news", label: "News" },
  { href: "/coach", label: "Coach" },
] as const;

/** Pages with something waiting: open decisions, job offers, the portal window, an unread recap, a game-time call. */
export function navDots(state: GameState): Set<string> {
  const dots = new Set<string>();
  if (state.scenarios.open.length > 0 || (state.career?.offers.length ?? 0) > 0) dots.add("/");
  if (state.offseason?.phase === "portal") dots.add("/portal");
  if (state.unseenRecap) dots.add("/sim");
  if (Object.values(state.injuries).some((i) => i.status === "questionable")) dots.add("/roster");
  return dots;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { state, dispatch, hydrated, title, hasSave, closeTitle, loadFailed } = useGame();
  const path = usePathname();
  // The new-dynasty screen and the privacy policy (opened from the store listings) skip the title screen.
  const showTitle = hydrated && title && path !== "/new" && path !== "/privacy";
  const [confirmReset, setConfirmReset] = useState(false);
  const [backup, setBackup] = useState(false);
  const [updates, setUpdates] = useState(false);
  const [moveToApp, setMoveToApp] = useState(false);
  const [bringSave, setBringSave] = useState(false);
  const native = useIsNativeApp();
  useGameHaptics(state, hydrated && hasSave);
  const router = useRouter();
  const dots = navDots(state);

  // The first-week guide ticks off pages as you visit them.
  const guideOn = !!state.guide && !state.guide.hidden;
  useEffect(() => {
    if (!guideOn || showTitle) return;
    if (path.startsWith("/roster")) dispatch({ type: "guide/seen", step: "roster" });
    if (path.startsWith("/sim")) dispatch({ type: "guide/seen", step: "plan" });
  }, [dispatch, guideOn, path, showTitle]);

  // A tapped notification opens its screen (past the title screen).
  useEffect(() => {
    return onNoticeTap((screen) => {
      closeTitle();
      router.push(screen);
    });
    // Subscribe once; closeTitle and router are stable for the app's lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [notifyOn, setNotifyOn] = useState(() => !notificationsOff());
  const toggleNotify = async () => {
    const on = !notifyOn;
    setNotifyOn(on);
    setNotificationsOff(!on);
    if (on && (await askPermission())) await reschedule(state);
  };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4">
          <Link href="/" className="font-display shrink-0 py-3 text-xl font-bold tracking-wide">
            <span className="text-accent">Portal</span>Wars
          </Link>
          <nav aria-label="Main" hidden={showTitle} className="scrollbar-none -mb-px hidden flex-1 gap-1 overflow-x-auto md:flex">
            {NAV.filter((n) => n.href !== "/coach" || state.coach).map((n) => {
              const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
              const dot = dots.has(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "font-display relative shrink-0 border-b-2 px-3 py-4 text-sm tracking-wider transition-colors",
                    active ? "border-accent text-text" : "border-transparent text-muted hover:text-text",
                  )}
                >
                  {n.label}
                  {dot && <span className="absolute top-3 right-1 size-1.5 rounded-full bg-accent-hi" />}
                </Link>
              );
            })}
          </nav>
          {!showTitle && hydrated && (
            <div className="font-display ml-auto flex items-center gap-3 text-[11px] tracking-widest text-muted md:hidden">
              <span>
                S{state.season} · {state.offseason ? "Offseason" : weekLabel(state.week, state.season)}
              </span>
              <CapRoom state={state} compact />
            </div>
          )}
          <div className={cx("hidden shrink-0 items-center gap-3", !showTitle && "md:flex")}>
            <div className="text-right leading-tight">
              <p className="font-display text-sm font-semibold">Season {state.season}</p>
              <p className="font-display text-[10px] tracking-widest text-muted">{state.offseason ? "Offseason" : weekLabel(state.week, state.season)}</p>
            </div>
            <CapRoom state={state} />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        {/* Always render the page (Next validates every segment); hide it until the save has loaded. */}
        {!hydrated && <p className="font-display py-20 text-center tracking-widest text-muted">Loading season…</p>}
        {showTitle && <TitleScreen state={state} hasSave={hasSave} loadFailed={loadFailed} onContinue={closeTitle} onQuickStart={() => dispatch({ type: "reset" })} onRestore={() => setBackup(true)} onBringSave={native ? () => setBringSave(true) : undefined} />}
        <div hidden={!hydrated || showTitle}>{children}</div>
      </main>

      <footer className={cx("border-t border-line", !showTitle && "mb-[calc(4rem+env(safe-area-inset-bottom))] md:mb-0")}>
        <div className="font-display mx-auto flex max-w-7xl items-center justify-between px-4 py-3 text-[11px] tracking-widest text-dim">
          <span>Free to play · all teams and players are fictional</span>
          <span className="hidden gap-4 whitespace-nowrap md:flex">
            {FEEDBACK_URL && (
              <a href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer" onClick={(e) => externalLinkClick(e, FEEDBACK_URL)} className="text-accent-hi hover:text-text">
                Send feedback
              </a>
            )}
            <button onClick={() => setUpdates(true)} className="hover:text-text">
              Get updates
            </button>
            <button onClick={() => setBackup(true)} className="hover:text-text">
              Save backup
            </button>
            <button onClick={() => setConfirmReset(true)} className="hover:text-text">
              New dynasty
            </button>
          </span>
        </div>
      </footer>

      {!showTitle && hydrated && (
        <TabBar
          state={state} path={path} dots={dots} onNewDynasty={() => setConfirmReset(true)} onBackup={() => setBackup(true)} onUpdates={() => setUpdates(true)}
          onMoveToApp={!native && APP_LIVE && hasSave ? () => setMoveToApp(true) : undefined}
          onBringSave={native ? () => setBringSave(true) : undefined}
          notify={native ? { on: notifyOn, toggle: toggleNotify } : undefined}
        />
      )}

      <Dialog open={updates} title="Get updates" onClose={() => setUpdates(false)}>
        <GetUpdates source="menu" />
      </Dialog>
      <SaveBackup open={backup} onClose={() => setBackup(false)} onRestored={() => router.push("/")} />
      {!showTitle && <NotifyPrompt />}
      <MoveToApp open={moveToApp} onClose={() => setMoveToApp(false)} />
      <BringSave open={bringSave} onClose={() => setBringSave(false)} onRestored={() => router.push("/")} />

      <Dialog open={confirmReset} title="Start a new dynasty?" onClose={() => setConfirmReset(false)}>
        <p className="text-sm text-muted">
          Set up a new coach and program. Your current save ({state.coach ? `${state.coach.name}, ` : ""}Season {state.season}) is replaced once you
          start the new one.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Button variant="outline" onClick={() => setConfirmReset(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              setConfirmReset(false);
              router.push("/new");
            }}
          >
            Set up
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

/** The title screen: every visit starts here. */
function TitleScreen({
  state,
  hasSave,
  loadFailed,
  onContinue,
  onQuickStart,
  onRestore,
  onBringSave,
}: {
  state: GameState;
  hasSave: boolean;
  loadFailed: boolean;
  onContinue: () => void;
  onQuickStart: () => void;
  onRestore: () => void;
  onBringSave?: () => void;
}) {
  const where = state.offseason ? "Offseason" : weekLabel(state.week, state.season);
  const [confirmQuick, setConfirmQuick] = useState(false);
  return (
    <div className="mx-auto max-w-2xl py-10 text-center">
      <p className="font-display text-xs tracking-[0.3em] text-accent-hi">College football GM</p>
      <h1 className="font-display mt-2 text-5xl font-bold sm:text-6xl">
        <span className="text-accent">Portal</span>Wars
      </h1>
      <p className="mx-auto mt-4 max-w-lg text-muted">
        Pick a program, set your schemes, recruit through the season, survive Early Signing Day and the January transfer window, and
        chase a title in the new playoff.
      </p>
      <KeptSaves failedNow={loadFailed} />
      <div className="mx-auto mt-8 grid max-w-md gap-3">
        <ButtonLink href="/new" className="py-4 text-base">
          New dynasty
        </ButtonLink>
        {hasSave && (
          <Button variant="outline" onClick={onContinue} className="py-4 text-base">
            Continue: {TEAMS[state.team].name} · Season {state.season}, {where}
          </Button>
        )}
        {onBringSave && (
          <Button variant="outline" onClick={onBringSave} className="py-3">
            Bring a save from the website
          </Button>
        )}
        <Button variant="ghost" onClick={() => (hasSave ? setConfirmQuick(true) : onQuickStart())} className="py-3">
          Quick start: Lone Star, Week 11
        </Button>
      </div>
      <p className="mt-3 text-xs text-dim">
        The quick start drops you into a playoff push with two weeks left in the 2026 season{hasSave ? " and replaces your current save" : ""}.
      </p>
      <Dialog open={confirmQuick} title="Replace your dynasty?" onClose={() => setConfirmQuick(false)}>
        <p className="text-sm text-muted">
          The quick start replaces your current save ({TEAMS[state.team].name}, Season {state.season}, {where}). Back it up first if you might want it back.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Button variant="outline" onClick={() => setConfirmQuick(false)}>
            Keep my dynasty
          </Button>
          <Button
            onClick={() => {
              setConfirmQuick(false);
              onQuickStart();
            }}
          >
            Start the quick start
          </Button>
        </div>
      </Dialog>
      <GetUpdates source="title" className="mx-auto mt-10 max-w-md" />
      <button onClick={onRestore} className="font-display mt-6 text-xs tracking-widest text-muted underline-offset-4 hover:text-text hover:underline">
        Restore a save from a backup file
      </button>
    </div>
  );
}

/**
 * Saves that couldn't be opened (damaged, or from a newer version) or were set aside after a crash. Shown on
 * the title screen for as long as any is kept, so they can always be downloaded.
 */
function KeptSaves({ failedNow }: { failedNow: boolean }) {
  const [kept, setKept] = useState(() => listRecovered());
  if (!kept.length) return null;
  const latest = kept[kept.length - 1];
  return (
    <div role="alert" className="mx-auto mt-6 max-w-md rounded-md border border-gold/50 bg-gold/10 p-4 text-left text-sm">
      <p className="font-semibold text-text">{failedNow ? "We couldn’t open your saved dynasty." : "A save that couldn’t be opened is kept on this device."}</p>
      <p className="mt-1 text-muted">
        {failedNow
          ? "It may be damaged, or from a newer version of the game. A copy is kept on this device, so starting something new won’t erase it."
          : "Download it to keep it, or dismiss it if you don’t need it."}
        {kept.length > 1 && ` (${kept.length} kept.)`}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={() => downloadText(latest.raw, "portal-wars-damaged-save.json")}>
          Download the damaged save
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            dismissRecovered(latest.key);
            setKept(listRecovered());
          }}
        >
          Dismiss
        </Button>
      </div>
    </div>
  );
}
