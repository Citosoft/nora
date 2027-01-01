import { TabStack } from "@/components/tabs/TabStack";

/**
 * Every page here opens in whichever tab is showing. One opened from a web address belongs to the first group by name, so the
 * Threads tab is `chats` and the Bots tab is `directory`. The anchor is the page a tab starts on, kept beneath what a link opens.
 */
export const unstable_settings = {
  chats: { anchor: "index" },
  dashboard: { anchor: "dashboard" },
  directory: { anchor: "bots" },
  inbox: { anchor: "inbox" },
  nora: { anchor: "nora" }
};

export default TabStack;
