import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { BringSave } from "@/components/BringSave";
import { GameProvider, useGame } from "@/components/GameProvider";
import { MoveToApp } from "@/components/MoveToApp";
import { TEAMS } from "@/lib/game/data";
import { createDynasty, exportSave, saveVersion, STATE_VERSION, STORAGE_KEY, type GameState } from "@/lib/game/state";
import type { CoachProfile } from "@/lib/game/program";
import { ALL_TEAMS } from "@/lib/game/season";

const native = { value: false };
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => native.value } }));
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: vi.fn() }) }));

const COACH = { name: "Bot", almaMater: "Test", offense: "spread", defense: "attacking" } as CoachProfile;
const mine = createDynasty(COACH, ALL_TEAMS[0], 3);
const theirs: GameState = { ...createDynasty(COACH, ALL_TEAMS[1], 5), season: 3 };

const seen: { ctx: ReturnType<typeof useGame> | null } = { ctx: null };
const remember = (c: ReturnType<typeof useGame>) => (seen.ctx = c);
function Probe({ onCtx }: { onCtx: typeof remember }) {
  onCtx(useGame());
  return null;
}

const fetchMock = vi.fn();
const reply = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(mine));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  native.value = false;
});

async function renderWith(ui: React.ReactNode) {
  render(
    <GameProvider>
      <Probe onCtx={remember} />
      {ui}
    </GameProvider>,
  );
  await act(async () => {});
}

async function bring(code: string) {
  native.value = true;
  await renderWith(<BringSave open onClose={() => {}} />);
  fireEvent.change(screen.getByLabelText("Transfer code"), { target: { value: code } });
  fireEvent.click(screen.getByRole("button", { name: "Get my save" }));
  await act(async () => {});
}

test("saveVersion reads plain saves and backup files", () => {
  expect(saveVersion(JSON.stringify(mine))).toBe(STATE_VERSION);
  expect(saveVersion(exportSave(mine))).toBe(STATE_VERSION);
  expect(saveVersion("{nope")).toBeNull();
});

test("the website shows the code it got for the save", async () => {
  fetchMock.mockReturnValueOnce(reply(200, { code: "K7M2QP" }));
  await renderWith(<MoveToApp open onClose={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: "Get my code" }));
  await waitFor(() => expect(document.body.textContent).toContain("Your code: K7M2QP."));
  expect(document.body.textContent).toContain("Open Portal Wars on your phone, tap Bring a save from the website, and type it in. It works once, for 24 hours.");
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe("/api/transfer");
  expect(init.method).toBe("POST");
  expect(JSON.parse(JSON.parse(init.body).save).save.seed).toBe(mine.seed);
});

test("the app fetches a typed code, confirms, and imports the save", async () => {
  fetchMock.mockReturnValueOnce(reply(200, { save: exportSave(theirs) }));
  await bring(" k7m-2qp ");
  expect(fetchMock.mock.calls[0][0]).toBe("https://playportalwars.com/api/transfer/K7M2QP");
  expect(document.body.textContent).toContain(`Replace your current dynasty with ${TEAMS[theirs.team].name}, Season 3?`);
  fireEvent.click(screen.getByRole("button", { name: "Replace" }));
  await act(async () => {});
  expect(seen.ctx!.state.seed).toBe(theirs.seed);
});

test("an expired code says so", async () => {
  fetchMock.mockReturnValueOnce(reply(404, { ok: false, status: "gone" }));
  await bring("K7M2QP");
  expect(screen.getByRole("alert").textContent).toBe("That code has expired or was already used.");
});

test("a save from a newer version asks for an app update", async () => {
  fetchMock.mockReturnValueOnce(reply(200, { save: JSON.stringify({ ...theirs, version: STATE_VERSION + 1 }) }));
  await bring("K7M2QP");
  expect(screen.getByRole("alert").textContent).toBe("This save is from a newer version. Update the app from the App Store, then try again.");
  expect(seen.ctx!.state.seed).toBe(mine.seed);
});

test("no connection says so", async () => {
  fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  await bring("K7M2QP");
  expect(screen.getByRole("alert").textContent).toBe("No connection. Try again when you're online.");
});

test("a malformed code is caught before any request", async () => {
  await bring("K7M2Q0");
  expect(fetchMock).not.toHaveBeenCalled();
  expect(screen.getByRole("alert").textContent).toBe("Check the code and try again.");
});

test("too many tries says to wait", async () => {
  fetchMock.mockReturnValueOnce(reply(429, { ok: false, status: "slow-down" }));
  await bring("K7M2QP");
  expect(screen.getByRole("alert").textContent).toBe("Too many tries. Give it a few minutes.");
});
