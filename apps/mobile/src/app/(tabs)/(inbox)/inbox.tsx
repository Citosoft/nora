import { InboxScreen } from "@/components/screens/InboxScreen";
import { CurrentRuntime } from "@/components/runtimes/CurrentRuntime";

export default function InboxTab() {
  return <CurrentRuntime title="Inbox">{(runtimeId) => <InboxScreen key={runtimeId} runtimeId={runtimeId} inTab />}</CurrentRuntime>;
}
