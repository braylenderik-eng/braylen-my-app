import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { AppShell } from "@/components/AppShell";
import { GameProvider } from "@/components/GameProvider";

// The phone app is a static export with trailing slashes, so its paths end in "/".
const nav = vi.hoisted(() => ({ path: "/new/" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.path, useRouter: () => ({ push: vi.fn() }) }));
afterEach(cleanup);

test.each(["/new/", "/privacy/"])("in the phone app, %s isn't hidden behind the title screen", async (path) => {
  nav.path = path;
  render(
    <GameProvider>
      <AppShell>
        <p>page body</p>
      </AppShell>
    </GameProvider>,
  );
  await act(async () => {});
  expect(screen.queryByText(/quick start/i)).toBeNull();
  expect(screen.getByText("page body").closest("[hidden]")).toBeNull();
});
