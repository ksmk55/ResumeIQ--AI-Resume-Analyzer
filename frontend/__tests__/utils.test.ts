import { describe, expect, it } from "vitest";
import { cn, formatDateTime } from "@/lib/utils";

describe("lib/utils", () => {
  it("merges Tailwind classes and resolves conflicts", () => {
    expect(cn("px-2 py-1", "px-4", false && "hidden")).toBe("py-1 px-4");
  });

  it("formats valid ISO dates and rejects invalid inputs gracefully", () => {
    const formatted = formatDateTime("2026-01-15T10:30:00.000Z");
    expect(formatted).not.toBe("Invalid date");
    expect(formatDateTime("not-a-date")).toBe("Invalid date");
  });
});
