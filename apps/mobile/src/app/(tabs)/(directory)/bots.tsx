import { BotsScreen } from "@/components/screens/BotsScreen";
import { CurrentRuntime } from "@/components/runtimes/CurrentRuntime";

export default function BotsTab() {
  return <CurrentRuntime title="Bots">{(runtimeId) => <BotsScreen key={runtimeId} runtimeId={runtimeId} intent={{ kind: "list" }} inTab />}</CurrentRuntime>;
}
