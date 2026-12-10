// Builds the static app copy into out/. Server-only files (the API routes, and the web app
// manifest, which a static export can't generate and the app doesn't need) are moved aside for
// the build and always put back.
import { execSync } from "node:child_process";
import { existsSync, renameSync } from "node:fs";

const aside = [
  ["src/app/api", "src/app/_api"], // a private folder: Next doesn't route it
  ["src/app/manifest.ts", "src/app/_manifest.ts"],
];

for (const [, hidden] of aside)
  if (existsSync(hidden)) throw new Error(`${hidden} exists: a previous app build didn't finish. Move it back first.`);
// Ctrl-C (or a kill) reaches `next build` too. Ignore it here so the build fails, execSync throws,
// and the finally block below still moves the files back.
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(sig, () => {});
const moved = [];
try {
  for (const [from, to] of aside) {
    renameSync(from, to);
    moved.push([from, to]);
  }
  execSync("next build", { stdio: "inherit", env: { ...process.env, BUILD_TARGET: "app" } });
} finally {
  for (const [from, to] of moved.reverse()) renameSync(to, from);
}
