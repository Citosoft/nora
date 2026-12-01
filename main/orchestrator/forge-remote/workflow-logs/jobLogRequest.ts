const IN_FLIGHT_STATUSES = new Set(["queued", "in_progress", "pending", "waiting", "requested", "running"]);

/** Job ids are interpolated into API paths, so only plain numeric ids are accepted. */
export function assertWorkflowJobId(jobId: string): void {
  if (!/^\d+$/.test(jobId)) {
    throw new Error("Invalid CI job id.");
  }
}

export function isWorkflowStatusInFlight(status: string): boolean {
  return IN_FLIGHT_STATUSES.has(status.toLowerCase());
}
