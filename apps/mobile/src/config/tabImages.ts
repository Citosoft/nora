import type { ImageSourcePropType } from "react-native";
import type { TabRoute } from "@/types/tabs.types";
import threads from "../../assets/tabs/threads.png";
import threadsSelected from "../../assets/tabs/threads-selected.png";
import bots from "../../assets/tabs/bots.png";
import botsSelected from "../../assets/tabs/bots-selected.png";
import nora from "../../assets/tabs/nora.png";
import noraSelected from "../../assets/tabs/nora-selected.png";
import inbox from "../../assets/tabs/inbox.png";
import inboxSelected from "../../assets/tabs/inbox-selected.png";
import dashboard from "../../assets/tabs/dashboard.png";
import dashboardSelected from "../../assets/tabs/dashboard-selected.png";

/** The system tab bar's icons, made by `generate:icons`. Bundled, so both states of a tab are ready together: the bar crashes the app if only the selected one is. */
export const tabImages: Readonly<Record<TabRoute, { default: ImageSourcePropType; selected: ImageSourcePropType }>> = {
  "(chats)": { default: threads, selected: threadsSelected },
  "(directory)": { default: bots, selected: botsSelected },
  "(nora)": { default: nora, selected: noraSelected },
  "(inbox)": { default: inbox, selected: inboxSelected },
  "(dashboard)": { default: dashboard, selected: dashboardSelected }
};
