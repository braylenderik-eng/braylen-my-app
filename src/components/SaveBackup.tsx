"use client";

import { useRef, useState } from "react";
import { TEAMS } from "@/lib/game/data";
import { exportSave, importSave, weekLabel, type GameState } from "@/lib/game/state";
import { isNativeApp, shareFile } from "@/lib/native";
import { useGame } from "./GameProvider";
import { Button, Dialog } from "./ui";

const where = (s: GameState) => `${TEAMS[s.team].name} · Season ${s.season}, ${s.offseason ? "Offseason" : weekLabel(s.week, s.season)}`;

/**
 * Back up the dynasty to a file, or restore one. Saves live in this browser only, so this is how a player
 * keeps a dynasty safe or moves it to another phone or computer.
 */
export function SaveBackup({ open, onClose, onRestored }: { open: boolean; onClose: () => void; onRestored?: () => void }) {
  const { state, dispatch, hasSave } = useGame();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<GameState | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const close = () => {
    setPending(null);
    setError("");
    setSaved(false);
    onClose();
  };

  const download = async () => {
    const name = `portal-wars-${TEAMS[state.team].short.toLowerCase()}-season-${state.season}.json`;
    if (isNativeApp()) {
      // The app can't download to a folder: hand the file to the share sheet (Save to Files, AirDrop…).
      try {
        await shareFile(name, exportSave(state));
        setSaved(true);
      } catch {
        // Closing the share sheet without picking anything lands here: nothing to do.
      }
      return;
    }
    const blob = new Blob([exportSave(state)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSaved(true);
  };

  const pick = async (file: File | undefined) => {
    setError("");
    if (!file) return;
    const s = importSave(await file.text());
    if (!s) setError("That file isn't a Portal Wars save, or it's damaged.");
    else setPending(s);
    if (input.current) input.current.value = "";
  };

  const restore = () => {
    if (!pending) return;
    dispatch({ type: "save/import", state: pending });
    close();
    onRestored?.();
  };

  return (
    <Dialog open={open} title={pending ? "Restore this save?" : "Save backup"} onClose={close}>
      {pending ? (
        <>
          <p className="text-sm text-muted">
            Restore <span className="font-semibold text-text">{where(pending)}</span>
            {hasSave && (
              <>
                {" "}
                in place of <span className="font-semibold text-text">{where(state)}</span>? Your current save is replaced, so back it up first if you
                want to keep it.
              </>
            )}
          </p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Button variant="outline" onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button onClick={restore}>Restore</Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-muted">
            Your dynasty is saved in this browser only. Clearing your browsing data or switching devices loses it, so download a backup now and then.
          </p>
          {hasSave && (
            <div className="mt-4 rounded-md border border-line bg-bg-2/60 p-3">
              <p className="font-display text-[11px] tracking-widest text-muted">Current save</p>
              <p className="text-sm font-semibold">{where(state)}</p>
              <Button className="mt-3 w-full" onClick={download}>
                {saved ? "Downloaded ✓ (download again)" : "Download backup"}
              </Button>
            </div>
          )}
          <div className="mt-3 rounded-md border border-line bg-bg-2/60 p-3">
            <p className="font-display text-[11px] tracking-widest text-muted">Restore</p>
            <p className="text-sm text-muted">Pick a backup file to continue that dynasty here.</p>
            <input ref={input} type="file" accept=".json,application/json" className="hidden" aria-label="Backup file" onChange={(e) => pick(e.target.files?.[0])} />
            <Button variant="outline" className="mt-3 w-full" onClick={() => input.current?.click()}>
              Choose a backup file
            </Button>
            {error && (
              <p role="alert" className="mt-2 text-sm text-accent-hi">
                {error}
              </p>
            )}
          </div>
        </>
      )}
    </Dialog>
  );
}
