import type { ReactNode } from "react";
import { PushDecision } from "./PushDecision";
import { Stack } from "expo-router";
import { useAppAccount } from "@/hooks/useAppAccount";
import { DemoFrame } from "@/components/demo/DemoFrame";
import { IosAppFrame } from "./IosAppFrame";
import { RemoteAccessProvider } from "@/context/remoteAccessContext";
import { PushNotificationsProvider } from "@/context/pushNotificationsContext";
import { usePushNotificationTaps } from "@/hooks/usePushNotificationTaps";
import { CurrentRuntimeProvider } from "@/context/currentRuntimeContext";
import { RuntimeDirectoryProvider } from "@/context/runtimeDirectoryContext";
import { AuthLoading } from "./AuthLoading";
import { useTheme } from "@/hooks/useTheme";

/** Real sessions and the isolated offline demo share the same guarded routes and views. */
export function AppNavigator() {
  const account = useAppAccount();
  const { colors } = useTheme();
  const { decision, setDecision } = usePushNotificationTaps();
  if (account.status === "loading") return <AuthLoading />;
  const signedIn = account.status === "signed-in" || account.status === "demo";
  return (
    <RemoteAccessProvider>
      <PushNotificationsProvider>
      <SignedInData signedIn={signedIn}>
        {decision ? <PushDecision request={decision} clear={setDecision} /> : null}
        <DemoFrame>
          <IosAppFrame>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
              <Stack.Protected guard={!signedIn}>
                <Stack.Screen name="sign-in" />
              </Stack.Protected>
              <Stack.Protected guard={signedIn}>
                <Stack.Screen name="(tabs)" />
              </Stack.Protected>
            </Stack>
          </IosAppFrame>
        </DemoFrame>
      </SignedInData>
      </PushNotificationsProvider>
    </RemoteAccessProvider>
  );
}

function SignedInData({ signedIn, children }: { signedIn: boolean; children: ReactNode }) {
  return signedIn ? <RuntimeDirectoryProvider><CurrentRuntimeProvider>{children}</CurrentRuntimeProvider></RuntimeDirectoryProvider> : <>{children}</>;
}
