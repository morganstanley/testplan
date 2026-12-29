import type { TestplanReport } from "./types";

/** Check a sample report, keep its exact type. */
export function defineReport<const T extends TestplanReport>(report: T): T {
  return report;
}
