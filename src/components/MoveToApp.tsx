"use client";

import { useState } from "react";
import { exportSave } from "@/lib/game/state";
import { apiUrl } from "@/lib/native";
import { useGame } from "./GameProvider";
import { Button, Dialog } from "./ui";

type Phase = { kind: "ready" } | { kind: "sending" } | { kind: "code"; code: string } | { kind: "error"; message: string };

const ERRORS: Record<number, string> = {
  429: "Too many tries. Give it a few minutes.",
  413: "This save is too big to send. Use Save backup instead.",
};

/** Website: park the current save under a one-time code the app can pick up. */
export function MoveToApp({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state } = useGame();
  const [phase, setPhase] = useState<Phase>({ kind: "ready" });

  const close = () => {
    setPhase({ kind: "ready" });
    onClose();
  };

  const send = async () => {
    setPhase({ kind: "sending" });
    try {
      const res = await fetch(apiUrl("/api/transfer"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ save: exportSave(state) }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && typeof body.code === "string") setPhase({ kind: "code", code: body.code });
      else setPhase({ kind: "error", message: ERRORS[res.status] ?? "Something went wrong. Try again in a minute." });
    } catch {
      setPhase({ kind: "error", message: "No connection. Try again when you're online." });
    }
  };

  return (
    <Dialog open={open} title="Move to app" onClose={close}>
      {phase.kind === "code" ? (
        <p className="text-sm text-muted">
          Your code: <strong className="font-display text-2xl tracking-[0.3em] text-text">{phase.code}</strong>. Open Portal Wars on your phone, tap Bring a save
          from the website, and type it in. It works once, for 24 hours.
        </p>
      ) : (
        <>
          <p className="text-sm text-muted">Get a one-time code, then type it into the Portal Wars app to keep playing this dynasty on your phone.</p>
          <Button className="mt-4 w-full" disabled={phase.kind === "sending"} onClick={send}>
            {phase.kind === "sending" ? "Getting a code…" : phase.kind === "error" ? "Try again" : "Get my code"}
          </Button>
          {phase.kind === "error" && (
            <p role="alert" className="mt-2 text-sm text-accent-hi">
              {phase.message}
            </p>
          )}
        </>
      )}
    </Dialog>
  );
}
