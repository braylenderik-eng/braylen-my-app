import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { AppShell } from "@/components/AppShell";
import { GameProvider } from "@/components/GameProvider";
import PrivacyPage from "@/app/privacy/page";

vi.mock("next/navigation", () => ({ usePathname: () => "/privacy", useRouter: () => ({ push: vi.fn() }) }));
afterEach(cleanup);

test("the privacy page says what's kept, and isn't hidden behind the title screen", async () => {
  render(
    <GameProvider>
      <AppShell>
        <PrivacyPage />
      </AppShell>
    </GameProvider>,
  );
  await act(async () => {});
  expect(screen.getByRole("heading", { level: 1, name: "Privacy" })).toBeTruthy();
  const text = document.body.textContent!;
  expect(text).toMatch(/saves? (stays?|is kept) on your device/i);
  expect(text).toMatch(/email[^.]*only if you (enter|type) one/i);
  expect(text).toMatch(/anonymous usage counts[^.]*not linked to you/i);
  expect(text).toMatch(/transfer codes? expires? after 24 hours/i);
});
