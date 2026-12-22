import { useLocalSearchParams } from "expo-router";
import { HelpScreen } from "@/components/screens/HelpScreen";

export default function HelpRoute() {
  const { topic } = useLocalSearchParams<{ topic: string }>();
  return <HelpScreen topic={topic} />;
}
