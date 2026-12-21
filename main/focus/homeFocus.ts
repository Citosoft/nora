import { createHash } from "node:crypto";
import { ConnectorToolError } from "@main/connectors/toolError";
import type { HomeFocusDeps, MailSearch, MailTool } from "@main/types/focus/home.types";
import type { FocusInput, HomeFocus } from "@shared/types/focus/home.types";
import { mailSource } from "@shared/focus/mail";
import { readMailList } from "./mailList";
import { searchGmail } from "./gmail";

export function createHomeFocus({ connectors, workspaces, triage, extraSources }: HomeFocusDeps) {
  const scan = async (items: readonly FocusInput[]): Promise<HomeFocus> => {
    if (!triage.enabled()) return { status: "disabled", actions: [] };
    const choices = triage.mailSources();
    const list = workspaces();
    let available = false;
    const accounts = new Map<string, Promise<MailSearch>>();
    for (const { id: workspaceId } of list) {
      const subject = { workspaceId, botId: null };
      for (const connector of connectors.available(subject)) {
        if (!connector.enabled || accounts.has(connector.id)) continue;
        const source = mailSource(connector, choices);
        if (!source) continue;
        available = true;
        if (!source.selected) continue;
        const load = async (): Promise<MailSearch> => {
          if (connector.status === "needs-auth") return { status: "needs-sign-in", messages: [] };
          try {
            const call: MailTool = (tool, args) => connectors.call(connector.id, tool, args, { subject, caller: { kind: "home-mail" } });
            const account = connector.name.slice(0, 120);
            if (source.kind === "gmail") return await searchGmail(connector.id, call, account);
            return readMailList(connector.id, account, await call(source.tool, source.args));
          } catch (error) {
            return { status: error instanceof ConnectorToolError && error.kind === "needs-auth" ? "needs-sign-in" : "failed", messages: [] };
          }
        };
        accounts.set(connector.id, load());
      }
    }
    const [results, extras] = await Promise.all([
      Promise.all(accounts.values()),
      extraSources ? extraSources().catch(() => []) : Promise.resolve([])
    ]);
    if (!triage.enabled() || JSON.stringify(choices) !== JSON.stringify(triage.mailSources())) return { status: "disabled", actions: [] };
    const mail = !results.length ? (available ? "unselected" : "not-connected") : results.every((result) => result.status === results[0].status)
      ? results[0].status : "incomplete";
    const messages = results.flatMap((result) => result.messages).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
    const local = items.map((item) => ({ item, key: createHash("sha256").update(JSON.stringify(item)).digest("hex") }));
    if (!messages.length && !local.length && !extras.length) return { status: "ready", actions: [], ...(mail !== "ready" && { mail }) };
    const review = await triage.evaluate([...messages, ...extras, ...local], list);
    return mail === "ready" ? review : { ...review, mail };
  };
  let pending: Promise<HomeFocus> | undefined;
  let selection = "";
  // Serialize changes to the selected accounts so two scans cannot reserve the same budget.
  function read(items: readonly FocusInput[] = []): Promise<HomeFocus> {
    const current = JSON.stringify(triage.mailSources());
    if (pending) return current === selection ? pending : pending.then(() => read(items));
    selection = current;
    pending = scan(items).finally(() => { pending = undefined; });
    return pending;
  }
  return read;
}
