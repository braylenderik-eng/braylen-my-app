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

const reply = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));

/** The transfer API's replies, in order; anonymous counts get a plain 204. */
const transferReplies: (() => Promise<Response>)[] = [];
const fetchMock = vi.fn((url: string, init?: RequestInit) => {
  if (url.endsWith("/api/app-event")) return Promise.resolve(new Response(null, { status: 204 }));
  if (init?.method === "DELETE") return Promise.resolve(new Response(null, { status: 204 }));
  const next = transferReplies.shift();
  return next ? next() : Promise.reject(new Error(`unexpected fetch ${url}`));
});
const onTransfer = (r: () => Promise<Response>) => transferReplies.push(r);

beforeEach(() => {
  transferReplies.length = 0;
  window.localStorage.clear();
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(mine));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  fetchMock.mockClear();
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
  onTransfer(() => reply(200, { code: "K7M2QP" }));
  await renderWith(<MoveToApp open onClose={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: "Get my code" }));
  await waitFor(() => expect(document.body.textContent).toContain("Your code: K7M2QP."));
  expect(document.body.textContent).toContain("Open Portal Wars on your phone, tap Bring a save from the website, and type it in. It works once, for 24 hours.");
  const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit & { body: string }];
  expect(url).toBe("/api/transfer");
  expect(init.method).toBe("POST");
  expect(JSON.parse(JSON.parse(init.body).save).save.seed).toBe(mine.seed);
});

test("the app fetches a typed code, confirms, and imports the save", async () => {
  onTransfer(() => reply(200, { save: exportSave(theirs) }));
  await bring(" k7m-2qp ");
  expect(fetchMock.mock.calls.map(([url]) => url)).toContain("https://playportalwars.com/api/transfer/K7M2QP");
  expect(document.body.textContent).toContain(`Replace your current dynasty with ${TEAMS[theirs.team].name}, Season 3?`);
  fireEvent.click(screen.getByRole("button", { name: "Replace" }));
  await act(async () => {});
  expect(seen.ctx!.state.seed).toBe(theirs.seed);
  const counted = fetchMock.mock.calls.filter(([url]) => url === "https://playportalwars.com/api/app-event").map(([, init]) => JSON.parse(init!.body as string).name);
  expect(counted).toContain("save_moved");
});

const claims = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "DELETE").map(([url]) => url);

test("the code is only used up when the player taps Replace", async () => {
  onTransfer(() => reply(200, { save: exportSave(theirs) }));
  await bring("K7M2QP");
  expect(claims()).toEqual([]);
  fireEvent.click(screen.getByRole("button", { name: "Replace" }));
  await act(async () => {});
  expect(claims()).toEqual(["https://playportalwars.com/api/transfer/K7M2QP"]);
});

test("cancelling keeps the code for later", async () => {
  onTransfer(() => reply(200, { save: exportSave(theirs) }));
  await bring("K7M2QP");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await act(async () => {});
  expect(claims()).toEqual([]);
  expect(seen.ctx!.state.seed).toBe(mine.seed);
});

test("an expired code says so", async () => {
  onTransfer(() => reply(404, { ok: false, status: "gone" }));
  await bring("K7M2QP");
  expect(screen.getByRole("alert").textContent).toBe("That code has expired or was already used.");
});

test("a save from a newer version asks for an app update", async () => {
  onTransfer(() => reply(200, { save: JSON.stringify({ ...theirs, version: STATE_VERSION + 1 }) }));
  await bring("K7M2QP");
  expect(screen.getByRole("alert").textContent).toBe("This save is from a newer version. Update the app from the App Store, then try again.");
  expect(seen.ctx!.state.seed).toBe(mine.seed);
});

test("no connection says so", async () => {
  onTransfer(() => Promise.reject(new TypeError("Failed to fetch")));
  await bring("K7M2QP");
  expect(screen.getByRole("alert").textContent).toBe("No connection. Try again when you're online.");
});

test("a malformed code is caught before any request", async () => {
  await bring("K7M2Q0");
  expect(fetchMock.mock.calls.filter(([url]) => url.includes("/api/transfer"))).toEqual([]);
  expect(screen.getByRole("alert").textContent).toBe("Check the code and try again.");
});

test("too many tries says to wait", async () => {
  onTransfer(() => reply(429, { ok: false, status: "slow-down" }));
  await bring("K7M2QP");
  expect(screen.getByRole("alert").textContent).toBe("Too many tries. Give it a few minutes.");
});
