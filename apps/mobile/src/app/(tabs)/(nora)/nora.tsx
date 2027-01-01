import { CurrentRuntime } from "@/components/runtimes/CurrentRuntime";
import { NoraChatScreen } from "@/components/screens/NoraChatScreen";

export default function NoraTab() {
  return <CurrentRuntime title="Nora">{(runtimeId) => <NoraChatScreen key={runtimeId} runtimeId={runtimeId} />}</CurrentRuntime>;
}
