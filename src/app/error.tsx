"use client"; // Error boundaries must be Client Components

import { useEffect } from "react";
import { CrashScreen } from "@/components/CrashScreen";

/** A page crashed: the header and tabs stay, the page shows a way out. */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return <CrashScreen retry={retry} />;
}
