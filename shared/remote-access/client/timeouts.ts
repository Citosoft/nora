/** Request budgets. The runtime sits behind a tunnel to a possibly sleepy laptop, so reads get more room than probes. */
export const REQUEST_TIMEOUTS = Object.freeze({
  probeMs: 5_000,
  runtimeMs: 15_000,
  commandMs: 20_000,
  /** Some thread reads start a provider on the computer, for example to list its models. */
  threadReadMs: 45_000,
  /** Git may talk to its own server, and searching a large folder takes a while. */
  workbenchMs: 45_000,
  directoryMs: 12_000
});
