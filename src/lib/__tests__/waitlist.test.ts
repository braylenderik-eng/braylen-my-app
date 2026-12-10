import { describe, expect, test } from "vitest";
import { canExport, joinWaitlist, normalizeEmail, waitlistCsv, type WaitlistStore } from "../waitlist";

/** An in-memory stand-in for the Redis calls the waitlist makes. */
function memoryStore() {
  const emails = new Map<string, string>();
  const counts = new Map<string, number>();
  const store: WaitlistStore = {
    async add(email, at) {
      if (emails.has(email)) return false;
      emails.set(email, at);
      return true;
    },
    async hit(key) {
      const n = (counts.get(key) ?? 0) + 1;
      counts.set(key, n);
      return n;
    },
  };
  return { store, emails };
}

const now = new Date("2026-12-10T03:00:00Z");

describe("normalizeEmail", () => {
  test("trims and lowercases, and rejects things that aren't emails", () => {
    expect(normalizeEmail("  Coach@Example.COM ")).toBe("coach@example.com");
    for (const bad of ["", "coach", "coach@", "@example.com", "a b@example.com", "coach@example", `${"x".repeat(250)}@example.com`]) {
      expect(normalizeEmail(bad), bad).toBeNull();
    }
  });
});

describe("joinWaitlist", () => {
  test("saves a new email once, and says so the second time", async () => {
    const { store, emails } = memoryStore();
    expect(await joinWaitlist(store, { email: "Coach@Example.com" }, "1.2.3.4", now)).toEqual({ ok: true, status: "joined" });
    expect(await joinWaitlist(store, { email: "coach@example.com" }, "1.2.3.4", now)).toEqual({ ok: true, status: "already" });
    expect([...emails.keys()]).toEqual(["coach@example.com"]);
    expect(emails.get("coach@example.com")).toBe(now.toISOString());
  });

  test("turns away a bad email without saving anything", async () => {
    const { store, emails } = memoryStore();
    expect(await joinWaitlist(store, { email: "not-an-email" }, "1.2.3.4", now)).toEqual({ ok: false, status: "invalid" });
    expect(await joinWaitlist(store, {}, "1.2.3.4", now)).toEqual({ ok: false, status: "invalid" });
    expect(emails.size).toBe(0);
  });

  test("a bot that fills the hidden field looks like it worked, but nothing is saved", async () => {
    const { store, emails } = memoryStore();
    expect(await joinWaitlist(store, { email: "bot@example.com", website: "http://spam" }, "1.2.3.4", now)).toEqual({ ok: true, status: "joined" });
    expect(emails.size).toBe(0);
  });

  test("one address can only try a handful of times an hour", async () => {
    const { store, emails } = memoryStore();
    for (let i = 0; i < 5; i++) expect((await joinWaitlist(store, { email: `fan${i}@example.com` }, "9.9.9.9", now)).ok).toBe(true);
    expect(await joinWaitlist(store, { email: "fan5@example.com" }, "9.9.9.9", now)).toEqual({ ok: false, status: "slow-down" });
    // Someone else isn't affected.
    expect((await joinWaitlist(store, { email: "other@example.com" }, "8.8.8.8", now)).ok).toBe(true);
    expect(emails.size).toBe(6);
  });
});

describe("exporting the list", () => {
  test("a CSV with a header, oldest signup first", () => {
    const csv = waitlistCsv({ "b@example.com": "2026-12-10T05:00:00.000Z", "a@example.com": "2026-12-09T01:00:00.000Z" });
    expect(csv).toBe("email,joined\na@example.com,2026-12-09T01:00:00.000Z\nb@example.com,2026-12-10T05:00:00.000Z\n");
    expect(waitlistCsv({})).toBe("email,joined\n");
  });

  test("a value a spreadsheet would run as a formula is defused, and commas are quoted", () => {
    expect(waitlistCsv({ "=cmd@example.com": "x,y" })).toBe("email,joined\n'=cmd@example.com,\"x,y\"\n");
  });

  test("only the right key opens it, and nothing does until a key is set", () => {
    expect(canExport("s3cret-key-1234", "s3cret-key-1234")).toBe(true);
    expect(canExport("wrong", "s3cret-key-1234")).toBe(false);
    expect(canExport(null, "s3cret-key-1234")).toBe(false);
    expect(canExport("", "")).toBe(false);
    expect(canExport("anything", undefined)).toBe(false);
  });
});
