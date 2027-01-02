import { serverDescriptionSchema } from "@shared/remote-access/serverLink";
import { DEFAULT_CONTROL_PLANE_URL } from "@shared/remote-access/constants";
import { PUBLIC_SERVER_RELEASES_URL } from "@shared/updateRepository";
import { shellQuote } from "@shared/shellQuote";
import type { AddServerDeps, ServerCheck } from "@/types/addServer.types";
import type { SshResult } from "@/types/ssh.types";

type Places = Pick<AddServerDeps, "serviceUrl" | "releasesUrl">;
/** `scripts/server/setup.sh`, as published with each release. */
const SCRIPT = "setup-nora-server.sh";

const scriptUrl = ({ releasesUrl }: Places): string => shellQuote(`${releasesUrl}/latest/download/${SCRIPT}`);

/** Downloads the published script and runs it with a mode. Wrapped in `sh`, because the login shell may be another kind. */
export function runSetupScript(places: Places, mode: readonly string[]): string {
  const options = [...mode, "--service", shellQuote(places.serviceUrl), "--releases", shellQuote(places.releasesUrl)].join(" ");
  return `sh -c ${shellQuote([
    `say() { echo "nora-server: $1" >&2; exit 1; }`,
    `command -v curl >/dev/null || say "curl is needed on the server. Install it, then try again."`,
    `work=$(mktemp -d) || say "The server has no room for temporary files."`,
    `trap 'rm -rf "$work"' EXIT`,
    `curl -fsSL --connect-timeout 15 --max-time 60 ${scriptUrl(places)} -o "$work/setup.sh" || say "The server could not download Nora. Check that it can reach the internet."`,
    `sh "$work/setup.sh" ${options}`
  ].join("\n"))}`;
}

/** What the person runs by hand. It asks for the code, which keeps it out of the shell's history. */
export function manualCommand(places: Places): string {
  const service = places.serviceUrl === DEFAULT_CONTROL_PLANE_URL ? "" : ` --service ${shellQuote(places.serviceUrl)}`;
  const releases = places.releasesUrl === PUBLIC_SERVER_RELEASES_URL ? "" : ` --releases ${shellQuote(places.releasesUrl)}`;
  return `curl -fsSL ${places.releasesUrl}/latest/download/${SCRIPT} -o nora-setup.sh && sh nora-setup.sh${service}${releases}`;
}

/** Lets an account's programs run on after it signs out, where the server allows that without asking. */
export const allowLingering = (username: string): string =>
  `loginctl --no-ask-password enable-linger ${shellQuote(username)} || sudo -n loginctl enable-linger ${shellQuote(username)}`;
/** The same with the account's password, which `sudo` reads from the input. */
export const allowLingeringWithPassword = (username: string): string => `sudo -S -p '' loginctl enable-linger ${shellQuote(username)}`;

/** The `[key] value` lines of `--check`, among whatever else the server prints at login. */
export function readCheck(output: string): ServerCheck {
  const values = new Map([...output.matchAll(/^\[([a-z]+)\] (.+?)\r?$/gm)].map(([, key, value]) => [key, value]));
  const server = values.get("server");
  return { server: server ? serverDescriptionSchema.parse(JSON.parse(server)) : null, lingerUser: values.get("linger") ?? null };
}

/** The reason the script gave, or null when it was not the script that failed. */
export const reasonGiven = ({ stderr }: SshResult): string | null => [...stderr.matchAll(/^nora-server: (.+?)\r?$/gm)].at(-1)?.[1] ?? null;
