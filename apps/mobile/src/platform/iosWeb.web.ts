/** Web: whether this is an iPhone or iPad, in a browser or from the Home Screen. iPads report themselves as Macs, but Macs have no touch screen. */
export function isIosWeb(): boolean {
  if (typeof navigator === "undefined") return false;
  const agent = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(agent) || (agent.includes("Macintosh") && navigator.maxTouchPoints > 1);
}
