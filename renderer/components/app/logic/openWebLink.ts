import { noraSystemClient } from "@/components/app/clients/noraSystemClient";

/** Opens a web address from rendered text in the user's browser. Anything else, such as a repository-relative path, is ignored. */
export function openWebLink(href: string): void {
  if (/^https?:\/\//i.test(href) && URL.canParse(href)) void noraSystemClient.openExternalUrl(new URL(href).href).catch(() => undefined);
}
