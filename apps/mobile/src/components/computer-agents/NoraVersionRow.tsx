import { useState } from "react";
import type { AppSoftware } from "@shared/types/software-updates/software.types";
import { ActivityIndicator } from "react-native";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { ListRow } from "@/components/common/ListRow";

const statusText: Record<AppSoftware["status"], string> = {
  current: "Up to date", available: "An update is available", downloading: "Updating…", ready: "Restart Nora there to finish updating",
  manual: "Updated outside Nora", unknown: "Updates could not be checked"
};

interface NoraVersionRowProps { app: AppSoftware; canUpdate: boolean; computerName: string; onUpdate: () => void }

export function NoraVersionRow({ app, canUpdate, computerName, onUpdate }: NoraVersionRowProps) {
  const [confirming, setConfirming] = useState(false);
  return <>
    <ListRow title={`Version ${app.version}`} subtitle={app.status === "available" && app.latest ? `Version ${app.latest} is available` : statusText[app.status]}
      {...(app.status === "downloading" ? { trailing: <ActivityIndicator /> } : {})}
      {...(canUpdate ? { value: "Update", accessory: "chevron", accessibilityHint: `Updates Nora on ${computerName}`, onPress: () => setConfirming(true) } : {})} />
    <ConfirmDialog visible={confirming} title={`Update Nora on ${computerName}?`} message="Nora may restart there, which stops agents that are working." confirmLabel="Update"
      onConfirm={() => { setConfirming(false); onUpdate(); }} onCancel={() => setConfirming(false)} />
  </>;
}
