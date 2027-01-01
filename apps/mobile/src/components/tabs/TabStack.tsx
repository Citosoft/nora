import { Stack } from "expo-router";
import { useTheme } from "@/hooks/useTheme";

/** Each tab keeps its own history, so chats and other pages open inside it with the tab bar still on screen. */
export function TabStack() {
  const { colors } = useTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
