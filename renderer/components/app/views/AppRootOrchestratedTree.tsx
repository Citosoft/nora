import { AppMainViewProvider } from "@/components/app/context/appMainViewContext";
import { AppModalDialogsProvider } from "@/components/app/context/appModalDialogsContext";
import { useAppRootShellFrame } from "@/components/app/context/appRootShellFrameContext";
import { useChromeShellPorts } from "@/components/app/hooks/useChromeShellPorts";
import { useAppChromeComposition } from "@/components/app/hooks/useAppChromeComposition";
import { useAppMainViewValue } from "@/components/app/hooks/useAppMainViewValue";
import { useAppModalDialogsValue } from "@/components/app/hooks/useAppModalDialogsValue";
import { useBotDirectMessageToasts } from "@/components/app/hooks/useBotDirectMessageToasts";
import { useGitHubStarPrompt } from "@/components/app/hooks/useGitHubStarPrompt";
import { useOpenAssistantChat } from "@/components/app/hooks/useOpenAssistantChat";
import { useSettingsRuntimeValue } from "@/components/app/hooks/useSettingsRuntimeValue";
import { StatusBarContext } from "@/components/app/logic/statusBarContext";
import { AppMainView } from "@/components/app/views/AppMainView";
import { AppModalDialogs } from "@/components/app/views/AppModalDialogs";
import { AppToastRegions } from "@/components/app/views/AppToastRegions";
import { useSignedInWorkspaceViewMount } from "@/components/app/views/signedInWorkspaceViewMount";
import { useCallback, type ReactElement } from "react";

export function AppRootOrchestratedTree(): ReactElement {
  const chrome = useChromeShellPorts().compose;
  const { statusBar, toasts, showToast, dismissToast } = useAppRootShellFrame();

  const appModalDialogsValue = useAppModalDialogsValue();
  const settingsRuntimeValue = useSettingsRuntimeValue();
  const settingsOpen = chrome.titleBar.activeView === "settings";

  useBotDirectMessageToasts({
    settingsOpen,
    closeSettingsPage: settingsRuntimeValue.closeSettingsPage,
    showToast,
    dismissToast
  });

  useGitHubStarPrompt({
    showToast,
    dismissToast
  });

  const handleOpenAssistantChatError = useCallback(
    (message: string) => {
      showToast({
        variant: "error",
        title: "Could not open Nora assistant",
        description: message
      });
    },
    [showToast]
  );

  const { openAssistantChat, assistantChatActive } = useOpenAssistantChat({
    settingsOpen,
    closeSettingsPage: settingsRuntimeValue.closeSettingsPage,
    onError: handleOpenAssistantChatError
  });

  const appChromeComposition = useAppChromeComposition({
    titleBar: {
      ...chrome.titleBar,
      onOpenAssistantChat: openAssistantChat,
      assistantChatActive
    },
    topBanners: chrome.topBanners,
    settings: {
      open: settingsOpen,
      runtimeValue: settingsRuntimeValue,
      initialGroup: chrome.settingsGroup
    }
  });

  const signedInWorkspaceView = useSignedInWorkspaceViewMount();

  const appMainViewValue = useAppMainViewValue({
    titleBar: appChromeComposition.titleBar,
    topBanners: appChromeComposition.topBanners,
    signedInWorkspaceView
  });

  return (
    <StatusBarContext.Provider value={statusBar}>
      <AppModalDialogsProvider value={appModalDialogsValue}>
        <>
          <AppMainViewProvider value={appMainViewValue}>
            <AppMainView />
          </AppMainViewProvider>

          {appChromeComposition.settingsDialog}
          <AppModalDialogs />
          <AppToastRegions toasts={toasts} onDismiss={dismissToast} />
        </>
      </AppModalDialogsProvider>
    </StatusBarContext.Provider>
  );
}
