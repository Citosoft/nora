import { z } from "zod";
import type { BotListView } from "@/components/app/types/botList.types";

/** This computer's place in lists keyed by computer; the others use their runtime ID. */
export const THIS_COMPUTER_ID = "local";

export const DEFAULT_BOT_LIST_VIEW: BotListView = { hiddenComputers: [], offline: "show", workspaces: "all", show: "all", grouping: "computer", sort: "name", folded: [] };

export const botListViewSchema = z.object({
  hiddenComputers: z.array(z.string()).catch([]),
  offline: z.enum(["show", "hide"]).catch(DEFAULT_BOT_LIST_VIEW.offline),
  workspaces: z.enum(["all", "chosen"]).catch(DEFAULT_BOT_LIST_VIEW.workspaces),
  show: z.enum(["all", "needs-you", "working", "unread"]).catch(DEFAULT_BOT_LIST_VIEW.show),
  grouping: z.enum(["computer", "workspace", "activity", "none"]).catch(DEFAULT_BOT_LIST_VIEW.grouping),
  sort: z.enum(["name", "recent"]).catch(DEFAULT_BOT_LIST_VIEW.sort),
  folded: z.array(z.string()).catch([])
});

/** Whether anything but folding differs from the default, for the options button's mark. */
export function isBotListViewChanged({ folded: _folded, ...view }: BotListView): boolean {
  return view.hiddenComputers.length > 0 || view.offline !== DEFAULT_BOT_LIST_VIEW.offline || view.workspaces !== DEFAULT_BOT_LIST_VIEW.workspaces
    || view.show !== DEFAULT_BOT_LIST_VIEW.show || view.grouping !== DEFAULT_BOT_LIST_VIEW.grouping || view.sort !== DEFAULT_BOT_LIST_VIEW.sort;
}
