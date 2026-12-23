import { createHash } from "node:crypto";
import { ConnectorToolError } from "@main/connectors/toolError";
import type { ExtraSignals, HomeFocusDeps, MailSearch, MailTool } from "@main/types/focus/home.types";
import type { FocusInput, HomeFocus } from "@shared/types/focus/home.types";
import type { ForgeCredentials } from "@shared/types/integrations.types";
import { mailSource } from "@shared/focus/mail";
import { readMailList } from "./mailList";
import { searchGmail } from "./gmail";

const NO_EXTRA_SIGNALS: ExtraSignals = { candidates: [], unreadRepositories: [] };

export function createHomeFocus({ connectors, workspaces, triage, extraSources }: HomeFocusDeps) {
  const scan = async (items: readonly FocusInput[], credentials: ForgeCredentials): Promise<HomeFocus> => {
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
      extraSources ? extraSources(credentials).catch(() => NO_EXTRA_SIGNALS) : NO_EXTRA_SIGNALS
    ]);
    if (!triage.enabled() || JSON.stringify(choices) !== JSON.stringify(triage.mailSources())) return { status: "disabled", actions: [] };
    const mail = !results.length ? (available ? "unselected" : "not-connected") : results.every((result) => result.status === results[0].status)
      ? results[0].status : "incomplete";
    const messages = results.flatMap((result) => result.messages).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
    const local = items.map((item) => ({ item, key: createHash("sha256").update(JSON.stringify(item)).digest("hex") }));
    const { candidates, unreadRepositories } = extras;
    const review: HomeFocus = messages.length || local.length || candidates.length
      ? await triage.evaluate([...messages, ...candidates, ...local], list) : { status: "ready", actions: [] };
    return { ...review, ...(mail !== "ready" && { mail }), ...(unreadRepositories.length > 0 && { unreadRepositories }) };
  };
  let pending: Promise<HomeFocus> | undefined;
  let selection = "";
  // Serialize changes to the selected or signed-in accounts so two scans cannot reserve the same budget.
  function read(items: readonly FocusInput[] = [], credentials: ForgeCredentials = {}): Promise<HomeFocus> {
    const current = JSON.stringify([triage.mailSources(), credentials]);
    if (pending) return current === selection ? pending : pending.then(() => read(items, credentials));
    selection = current;
    pending = scan(items, credentials).finally(() => { pending = undefined; });
    return pending;
  }
  return read;
}
