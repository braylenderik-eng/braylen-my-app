"use client"; // Error boundaries must be Client Components

import { useEffect } from "react";
import { CrashScreen } from "@/components/CrashScreen";
import "./globals.css";

/** The app frame itself crashed (it replaces the root layout, so it brings its own html and styles). */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <html lang="en">
      <body className="min-h-full bg-bg text-text">
        <title>Portal Wars</title>
        <CrashScreen retry={retry} />
      </body>
    </html>
  );
}
