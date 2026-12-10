import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AppShell } from "@/components/AppShell";
import { SaveBackup } from "@/components/SaveBackup";
import { TEAMS } from "@/lib/game/data";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GameProvider, useGame } from "@/components/GameProvider";
import { initialState, STORAGE_KEY, tryLoadState } from "@/lib/game/state";
import { listRecovered } from "@/lib/recovery";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: vi.fn() }) }));

const { native, prefs, shared } = vi.hoisted(() => ({ native: { value: false }, prefs: new Map<string, string>(), shared: [] as { name: string; text: string }[] }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => native.value } }));
vi.mock("@capacitor/preferences", () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: prefs.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => void prefs.set(key, value),
  },
}));
vi.mock("@/lib/native", async (orig) => ({
  ...(await orig<typeof import("@/lib/native")>()),
  shareFile: async (name: string, text: string) => void shared.push({ name, text }),
}));

beforeEach(() => {
  window.localStorage.clear();
  prefs.clear();
  shared.length = 0;
  native.value = false;
});
afterEach(cleanup);

test("the loader reports a save it can't read instead of handing back a new game", () => {
  const good = JSON.stringify(initialState(3));
  expect(tryLoadState(good)?.seed).toBe(3);
  for (const bad of [good.slice(0, good.length / 2), JSON.stringify({ ...initialState(3), version: 99 }), "{oops"]) {
    expect(tryLoadState(bad)).toBeNull();
  }
});

const seen: { ctx: ReturnType<typeof useGame> | null } = { ctx: null };
const remember = (c: ReturnType<typeof useGame>) => (seen.ctx = c);
function Probe({ onCtx }: { onCtx: typeof remember }) {
  onCtx(useGame());
  return null;
}

test("a save that fails to load is kept, not overwritten with a new game", async () => {
  const damaged = JSON.stringify(initialState(3)).slice(0, 500);
  window.localStorage.setItem(STORAGE_KEY, damaged);
  render(
    <GameProvider>
      <Probe onCtx={remember} />
    </GameProvider>,
  );
  await act(async () => {});
  expect(seen.ctx!.loadFailed).toBe(true);
  // Nothing is written over it just by opening the app...
  expect(window.localStorage.getItem(STORAGE_KEY)).toBe(damaged);
  // ...and a copy survives even after the player starts something new.
  act(() => seen.ctx!.dispatch({ type: "reset" }));
  expect(listRecovered().map((r) => r.raw)).toEqual([damaged]);
});

test("the title screen says the save couldn't be opened and offers the kept copy", async () => {
  window.localStorage.setItem(STORAGE_KEY, "{broken");
  render(
    <GameProvider>
      <AppShell>
        <p>page</p>
      </AppShell>
    </GameProvider>,
  );
  await act(async () => {});
  expect(screen.getByText(/couldn.t open your saved dynasty/i)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /download the damaged save/i })).toBeInTheDocument();
});

test("quick start asks before replacing an existing dynasty", async () => {
  const save = JSON.stringify(initialState(77));
  window.localStorage.setItem(STORAGE_KEY, save);
  render(
    <GameProvider>
      <AppShell>
        <p>page</p>
      </AppShell>
    </GameProvider>,
  );
  await act(async () => {});
  fireEvent.click(screen.getByRole("button", { name: /quick start/i }));
  expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)!).seed).toBe(77); // untouched so far
  const dialog = screen.getByRole("dialog", { name: /replace your dynasty/i });
  fireEvent.click(screen.getByRole("button", { name: /keep my dynasty/i }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)!).seed).toBe(77);
  // Confirming does start the quick start.
  fireEvent.click(screen.getByRole("button", { name: /quick start/i }));
  fireEvent.click(screen.getByRole("button", { name: /start the quick start/i }));
  expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)!).seed).not.toBe(77);
  void dialog;
});

test("in the app, a save kept in app storage loads when the web view's storage was wiped", async () => {
  native.value = true;
  prefs.set(STORAGE_KEY, JSON.stringify(initialState(42)));
  render(
    <GameProvider>
      <Probe onCtx={remember} />
    </GameProvider>,
  );
  await act(async () => {});
  expect(seen.ctx!.hasSave).toBe(true);
  expect(seen.ctx!.state.seed).toBe(42);
});

test("in the app, saving mirrors to app storage", async () => {
  native.value = true;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initialState(8)));
  render(
    <GameProvider>
      <Probe onCtx={remember} />
    </GameProvider>,
  );
  await act(async () => {});
  act(() => seen.ctx!.dispatch({ type: "reset" }));
  await act(async () => {});
  expect(JSON.parse(prefs.get(STORAGE_KEY)!).seed).toBe(seen.ctx!.state.seed);
});

test("in the app, Download backup hands the file to the share sheet with the website's file name", async () => {
  native.value = true;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initialState(8)));
  render(
    <GameProvider>
      <Probe onCtx={remember} />
      <SaveBackup open onClose={() => {}} />
    </GameProvider>,
  );
  await act(async () => {});
  fireEvent.click(screen.getByRole("button", { name: /Download backup/ }));
  await act(async () => {});
  const s = seen.ctx!.state;
  expect(shared).toHaveLength(1);
  expect(shared[0].name).toBe(`portal-wars-${TEAMS[s.team].short.toLowerCase()}-season-${s.season}.json`);
  expect(JSON.parse(shared[0].text).save.seed).toBe(8);
});
