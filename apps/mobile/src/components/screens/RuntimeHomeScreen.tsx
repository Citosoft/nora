import { useEffect } from "react";
import { Redirect } from "expo-router";
import { routes } from "@/navigation/routes";
import { useCurrentRuntime } from "@/hooks/useCurrentRuntime";
import { useIsWideLayout } from "@/hooks/useIsWideLayout";
import { NewConversationScreen } from "./NewConversationScreen";

/** Opening a computer makes it the one in use. Wide windows list its chats beside a new one; phones go to its threads. */
export function RuntimeHomeScreen({ runtimeId }: { runtimeId: string }) {
  const { select } = useCurrentRuntime();
  const wide = useIsWideLayout();
  useEffect(() => select(runtimeId), [runtimeId, select]);
  return wide ? <NewConversationScreen runtimeId={runtimeId} initialProjectId={null} /> : <Redirect href={routes.home} />;
}
