"use client";

import { useId, useState } from "react";
import { track } from "@/lib/appEvents";
import { TEAMS } from "@/lib/game/data";
import { importSave, saveVersion, STATE_VERSION, type GameState } from "@/lib/game/state";
import { apiUrl } from "@/lib/native";
import { normalizeCode } from "@/lib/transfer";
import { useGame } from "./GameProvider";
import { Button, Dialog } from "./ui";

const COPY = {
  gone: "That code has expired or was already used.",
  check: "Check the code and try again.",
  slow: "Too many tries. Give it a few minutes.",
  offline: "No connection. Try again when you're online.",
  newer: "This save is from a newer version. Update the app from the App Store, then try again.",
  broken: "That save couldn't be opened. Try Move to app on the website again.",
  server: "Something went wrong. Try again in a minute.",
};

/** App: claim a save the website parked under a code. */
export function BringSave({ open, onClose, onRestored }: { open: boolean; onClose: () => void; onRestored?: () => void }) {
  const { dispatch, hasSave } = useGame();
  const id = useId();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<GameState | null>(null);
  const [claim, setClaim] = useState("");

  const close = () => {
    setCode("");
    setError("");
    setPending(null);
    onClose();
  };

  const fetchSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const clean = normalizeCode(code);
    if (!clean) return setError(COPY.check);
    setBusy(true);
    try {
      const res = await fetch(apiUrl(`/api/transfer/${clean}`));
      const body = await res.json().catch(() => ({}));
      if (res.status === 404) return setError(COPY.gone);
      if (res.status === 400) return setError(COPY.check);
      if (res.status === 429) return setError(COPY.slow);
      if (!res.ok || typeof body.save !== "string") return setError(COPY.server);
      const v = saveVersion(body.save);
      if (v !== null && v > STATE_VERSION) return setError(COPY.newer);
      const s = importSave(body.save);
      if (!s) return setError(COPY.broken);
      setPending(s);
      setClaim(clean);
    } catch {
      setError(COPY.offline);
    } finally {
      setBusy(false);
    }
  };

  const replace = () => {
    if (!pending) return;
    dispatch({ type: "save/import", state: pending });
    // Use up the code only now; if this doesn't reach the server, the code still expires within a day.
    fetch(apiUrl(`/api/transfer/${claim}`), { method: "DELETE", keepalive: true }).catch(() => {});
    track("save_moved");
    close();
    onRestored?.();
  };

  return (
    <Dialog open={open} title="Bring a save from the website" onClose={close}>
      {pending ? (
        <>
          <p className="text-sm text-muted">
            {hasSave ? "Replace your current dynasty" : "Continue"} with{" "}
            <span className="font-semibold text-text">
              {TEAMS[pending.team].name}, Season {pending.season}
            </span>
            ?
          </p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button onClick={replace}>Replace</Button>
          </div>
        </>
      ) : (
        <form onSubmit={fetchSave}>
          <p className="text-sm text-muted">On the website, open More and tap Move to app. Type the code it shows.</p>
          <label htmlFor={`${id}-code`} className="font-display mt-4 block text-xs tracking-widest text-muted">
            Transfer code
          </label>
          <input
            id={`${id}-code`}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={12}
            placeholder="K7M2QP"
            className="font-display mt-2 w-full rounded-md border border-line bg-bg-2 px-3 py-3 text-center text-2xl tracking-[0.3em] text-text placeholder:text-dim focus:border-accent focus:outline-none"
          />
          <Button type="submit" disabled={busy} className="mt-4 w-full">
            {busy ? "Getting your save…" : "Get my save"}
          </Button>
          {error && (
            <p role="alert" className="mt-2 text-sm text-accent-hi">
              {error}
            </p>
          )}
        </form>
      )}
    </Dialog>
  );
}
