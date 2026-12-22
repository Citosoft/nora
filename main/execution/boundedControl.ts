const CONTROL_TIMEOUT_MS = 15_000;

/** Bounds an awaited native runtime control call so a wedged CLI cannot hang execution or IPC indefinitely. */
export async function boundedControl<T>(work: Promise<T>, timeoutMs = CONTROL_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Runtime control timed out")), timeoutMs);
      timer.unref();
    })]);
  } finally { clearTimeout(timer); }
}
