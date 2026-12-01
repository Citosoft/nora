import { writeSync } from "node:fs";
import { inspect } from "node:util";
import type { AnalyticsService } from "@main/types/analytics/analytics.types";

let recordError: AnalyticsService["recordError"] | undefined;

export function setMainProcessErrorReporter(reporter: AnalyticsService["recordError"]): void {
  recordError = reporter;
}

function exitOnFatalError(context: "uncaught-exception" | "unhandled-rejection", error: unknown): never {
  try {
    writeSync(process.stderr.fd, `Fatal main process error (${context}): ${inspect(error, { customInspect: false })}\n`);
    recordError?.("main", error, context);
  } finally {
    // Startup may be incomplete, so bypass the normal asynchronous shutdown handlers.
    process.exit(1);
  }
}

process.on("uncaughtException", (error) => exitOnFatalError("uncaught-exception", error));
process.on("unhandledRejection", (reason) => exitOnFatalError("unhandled-rejection", reason));
