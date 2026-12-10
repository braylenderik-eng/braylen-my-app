import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GameProvider, useGame } from "@/components/GameProvider";
import { NotifyPrompt } from "@/components/NotifyPrompt";
import type { CoachProfile } from "@/lib/game/program";
import { ALL_TEAMS } from "@/lib/game/season";
import { createDynasty, STORAGE_KEY } from "@/lib/game/state";

const { native, LN } = vi.hoisted(() => ({
  native: { value: true },
  LN: {
    checkPermissions: vi.fn(async () => ({ display: "prompt" })),
    requestPermissions: vi.fn(async () => ({ display: "granted" })),
    cancel: vi.fn(async () => {}),
    schedule: vi.fn(async () => ({ notifications: [] })),
    addListener: vi.fn(async () => ({ remove: async () => {} })),
  },
}));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => native.value } }));
vi.mock("@capacitor/local-notifications", () => ({ LocalNotifications: LN }));
vi.mock("@capacitor/app", () => ({ App: { addListener: vi.fn(async () => ({ remove: async () => {} })) } }));

const COACH = { name: "Bot", almaMater: "Test", offense: "spread", defense: "attacking" } as CoachProfile;
const COPY = "Want a heads-up when a recruit is slipping or a rival makes a move? One notification a day, at most.";

const seen: { ctx: ReturnType<typeof useGame> | null } = { ctx: null };
const remember = (c: ReturnType<typeof useGame>) => (seen.ctx = c);
function Probe({ onCtx }: { onCtx: typeof remember }) {
  onCtx(useGame());
  return null;
}

async function open() {
  render(
    <GameProvider>
      <Probe onCtx={remember} />
      <NotifyPrompt />
    </GameProvider>,
  );
  await act(async () => {});
}
const sim = async () => {
  act(() => {
    for (const sc of seen.ctx!.state.scenarios.open) seen.ctx!.dispatch({ type: "scenario/choose", id: sc.id, option: sc.defaultOption });
    seen.ctx!.dispatch({ type: "sim/week" });
  });
  await act(async () => {});
};

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(createDynasty(COACH, ALL_TEAMS[0], 3)));
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
  native.value = true;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("the prompt waits for the first sim, then shows", async () => {
  await open();
  expect(document.body.textContent).not.toContain(COPY);
  await sim();
  expect(document.body.textContent).toContain(COPY);
});

test('"Not now" hides it for good', async () => {
  await open();
  await sim();
  fireEvent.click(screen.getByRole("button", { name: "Not now" }));
  await act(async () => {});
  expect(document.body.textContent).not.toContain(COPY);
  cleanup();
  await open();
  await sim();
  expect(document.body.textContent).not.toContain(COPY);
});

test('"Turn on" asks the system once', async () => {
  await open();
  await sim();
  fireEvent.click(screen.getByRole("button", { name: "Turn on" }));
  await act(async () => {});
  expect(LN.requestPermissions).toHaveBeenCalledTimes(1);
  expect(document.body.textContent).not.toContain(COPY);
});

test("never on the website", async () => {
  native.value = false;
  await open();
  await sim();
  expect(document.body.textContent).not.toContain(COPY);
});
