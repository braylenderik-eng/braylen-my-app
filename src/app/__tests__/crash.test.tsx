import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { CrashScreen } from "@/components/CrashScreen";
import { STORAGE_KEY } from "@/lib/game/state";
import { listRecovered } from "@/lib/recovery";

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

test("a crash offers a retry, the save as a download, and a way to start fresh without losing it", () => {
  window.localStorage.setItem(STORAGE_KEY, '{"my":"dynasty"}');
  const retry = vi.fn();
  const reload = vi.fn();
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
  render(<CrashScreen retry={retry} reload={reload} />);

  expect(screen.getByRole("heading", { name: /something went wrong/i })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /try again/i }));
  expect(retry).toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: /download my save/i }));
  expect(URL.createObjectURL).toHaveBeenCalled();

  // Starting fresh sets the save aside (it can still be downloaded) instead of deleting it.
  fireEvent.click(screen.getByRole("button", { name: /set my save aside/i }));
  expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  expect(listRecovered().map((r) => r.raw)).toEqual(['{"my":"dynasty"}']);
  expect(reload).toHaveBeenCalled();
});
