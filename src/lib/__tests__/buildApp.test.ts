// @vitest-environment node
import { spawn } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";

let dir = "";
afterEach(() => dir && rmSync(dir, { recursive: true, force: true }));

const until = async (ok: () => boolean, ms = 8000) => {
  const end = Date.now() + ms;
  while (!ok()) {
    if (Date.now() > end) throw new Error("timed out");
    await new Promise((r) => setTimeout(r, 50));
  }
};

test("Ctrl-C during the app build still puts the API routes back", async () => {
  dir = mkdtempSync(join(tmpdir(), "build-app-"));
  mkdirSync(join(dir, "src/app/api"), { recursive: true });
  writeFileSync(join(dir, "src/app/manifest.ts"), "");
  mkdirSync(join(dir, "scripts"));
  copyFileSync("scripts/build-app.mjs", join(dir, "scripts/build-app.mjs"));
  // A stand-in for `next build` that never finishes on its own.
  mkdirSync(join(dir, "bin"));
  writeFileSync(join(dir, "bin/next"), "#!/bin/sh\nsleep 30\n");
  chmodSync(join(dir, "bin/next"), 0o755);

  const child = spawn(process.execPath, ["scripts/build-app.mjs"], {
    cwd: dir,
    detached: true, // its own process group, like a terminal's foreground job
    stdio: "ignore",
    env: { ...process.env, PATH: `${join(dir, "bin")}:${process.env.PATH}` },
  });
  const exited = new Promise((r) => child.on("exit", r));
  await until(() => existsSync(join(dir, "src/app/_api")));
  await new Promise((r) => setTimeout(r, 200));
  process.kill(-child.pid!, "SIGINT"); // what Ctrl-C sends to the whole group
  await exited;

  expect(existsSync(join(dir, "src/app/api"))).toBe(true);
  expect(existsSync(join(dir, "src/app/manifest.ts"))).toBe(true);
  expect(existsSync(join(dir, "src/app/_api"))).toBe(false);
}, 20000);
