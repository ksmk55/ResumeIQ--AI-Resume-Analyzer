"use client";

import { useSyncExternalStore } from "react";
import { formatDateTime } from "@/lib/utils";

const emptySubscribe = () => () => {};

/**
 * Hydration-safe date/time display: renders deterministic UTC during SSR
 * and initial hydration, then formats in the user's browser timezone.
 */
export function FormattedDate({ value }: { value: string | Date }) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  return (
    <span suppressHydrationWarning>
      {isClient ? formatDateTime(value, undefined) : formatDateTime(value, "UTC")}
    </span>
  );
}
