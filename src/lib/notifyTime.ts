// When a reminder goes out: about a day after the player last played, never overnight.
export const DELAY_HOURS = 20;
export const QUIET_START = 21; // local hour quiet time begins
export const QUIET_END = 9; // local hour it ends

export function sendAt(from: Date): Date {
  const d = new Date(from.getTime() + DELAY_HOURS * 3_600_000);
  const h = d.getHours();
  if (h >= QUIET_START) d.setDate(d.getDate() + 1);
  if (h >= QUIET_START || h < QUIET_END) d.setHours(QUIET_END, 0, 0, 0);
  return d;
}
