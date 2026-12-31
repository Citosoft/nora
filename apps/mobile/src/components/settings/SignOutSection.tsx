import { useState } from "react";
import { useAppAccount } from "@/hooks/useAppAccount";
import { errorMessage } from "@shared/remote-access/client/remoteRequestError";
import { useRemoteAccess } from "@/hooks/useRemoteAccess";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";

export function SignOutSection() {
  const account = useAppAccount();
  const services = useRemoteAccess();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signOut = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await services.forgetDeviceData();
      await account.signOut();
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  };
  return (
    <>
    <ListSection>
      <ListRow title={account.status === "demo" ? "Leave demo" : "Sign out"} centered destructive onPress={() => setConfirming(true)} />
    </ListSection>
      <ConfirmDialog visible={confirming} title={account.status === "demo" ? "Leave demo mode?" : "Sign out of Nora?"} confirmLabel={account.status === "demo" ? "Leave demo" : "Sign out"} destructive busy={busy} error={error}
        message={account.status === "demo" ? "The simulated chats and changes will be reset. Your real account is unaffected." : "This device forgets your computers and any messages that haven't been delivered. Agents keep running on your computers."}
        onConfirm={() => void signOut()} onCancel={() => setConfirming(false)} />
    </>
  );
}
