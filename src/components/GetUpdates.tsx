"use client";

import { useId, useState } from "react";
import { apiUrl } from "@/lib/native";
import { Button, cx } from "./ui";

type Phase = "idle" | "sending" | "joined" | "already";

const ERRORS: Record<string, string> = {
  invalid: "Check that email and try again.",
  "slow-down": "Too many tries. Give it a few minutes.",
};

/** "Get updates": an email signup for news about the game. The game itself never needs it. */
export function GetUpdates({ source, className }: { source: string; className?: string }) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState(""); // hidden from people; bots fill it in
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setPhase("sending");
    setError(null);
    try {
      const res = await fetch(apiUrl("/api/waitlist"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, website, source }),
      });
      const data = (await res.json().catch(() => ({}))) as { status?: string };
      if (res.ok && (data.status === "joined" || data.status === "already")) return setPhase(data.status);
      setError(ERRORS[data.status ?? ""] ?? "We couldn't sign you up right now. Try again later.");
    } catch {
      setError("We couldn't sign you up right now. Try again later.");
    }
    setPhase("idle");
  }

  if (phase === "joined" || phase === "already") {
    return (
      <p className={cx("rounded-md border border-line bg-bg-2/60 px-4 py-3 text-sm text-text", className)} role="status">
        {phase === "joined" ? "You're on the list. We'll email you when big updates land." : "You're already on the list. We'll be in touch."}
      </p>
    );
  }

  return (
    <form onSubmit={send} className={cx("text-left", className)}>
      <label htmlFor={`${id}-email`} className="font-display block text-xs tracking-widest text-muted">
        Get updates by email
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id={`${id}-email`}
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="min-w-0 flex-1 rounded-md border border-line bg-bg-2 px-3 py-3 text-base text-text placeholder:text-dim focus:border-accent focus:outline-none"
        />
        <Button type="submit" disabled={phase === "sending"} className="shrink-0 px-4 py-3">
          {phase === "sending" ? "Sending…" : "Get updates"}
        </Button>
      </div>
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </label>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-accent-hi">
          {error}
        </p>
      )}
      <p className="mt-2 text-xs text-dim">New features and seasons, now and then. No spam, and you can play without it.</p>
    </form>
  );
}
