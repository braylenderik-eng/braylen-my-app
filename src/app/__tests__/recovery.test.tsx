import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AppShell } from "@/components/AppShell";
import { CrashScreen } from "@/components/CrashScreen";
import { GameProvider } from "@/components/GameProvider";
import { keepRecovered, listRecovered } from "@/lib/recovery";
import { initialState, STORAGE_KEY } from "@/lib/game/state";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: vi.fn() }) }));
beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

test("kept saves are never overwritten by a later one", () => {
  keepRecovered("save A");
  keepRecovered("save B");
  keepRecovered("save A"); // the same save twice is kept once
  expect(listRecovered().map((r) => r.raw).sort()).toEqual(["save A", "save B"]);
});

test("setting a crashed save aside keeps an earlier kept save too", () => {
  keepRecovered("save A");
  window.localStorage.setItem(STORAGE_KEY, "save B");
  render(<CrashScreen retry={() => {}} reload={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: /set my save aside/i }));
  expect(listRecovered().map((r) => r.raw).sort()).toEqual(["save A", "save B"]);
});

test("a kept save stays reachable from the title screen after starting a new game", async () => {
  keepRecovered("{old broken save");
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initialState(4))); // a working new game
  render(
    <GameProvider>
      <AppShell>
        <p>page</p>
      </AppShell>
    </GameProvider>,
  );
  await act(async () => {});
  expect(screen.getByRole("button", { name: /download/i })).toBeInTheDocument();
  expect(screen.getByText(/kept on this device/i)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /dismiss/i }));
  expect(listRecovered()).toEqual([]);
});
