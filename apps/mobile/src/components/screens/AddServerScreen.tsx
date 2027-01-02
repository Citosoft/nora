import { useEffect, useState } from "react";
import type { ServerForm } from "@/types/addServer.types";
import { routes } from "@/navigation/routes";
import { emptyServerForm } from "@/server-setup/serverForm";
import { useAddServer } from "@/hooks/useAddServer";
import { Banner } from "@/components/common/Banner";
import { Button } from "@/components/common/Button";
import { Inset } from "@/components/common/Inset";
import { Screen } from "@/components/common/Screen";
import { StateView } from "@/components/common/StateView";
import { FingerprintStep } from "@/components/add-server/FingerprintStep";
import { InstallProgress } from "@/components/add-server/InstallProgress";
import { ManualStart } from "@/components/add-server/ManualStart";
import { PasswordStep } from "@/components/add-server/PasswordStep";
import { ServerDetails } from "@/components/add-server/ServerDetails";
import { ServerReady } from "@/components/add-server/ServerReady";

function AddServerSteps() {
  const { state, server } = useAddServer();
  const [form, setForm] = useState<ServerForm>(emptyServerForm);
  const change = (next: Partial<ServerForm>): void => setForm((current) => ({ ...current, ...next }));
  const installing = state.status === "installing" || state.status === "linked";
  useEffect(() => { if (installing) setForm(emptyServerForm); }, [installing]);
  // A finished server is done with once its page closes; one still installing is there again on return.
  useEffect(() => () => { if (server.getSnapshot().status === "linked") server.reset(); }, [server]);
  const role = { id: form.role };
  const cancel = (): void => void server.cancel();

  switch (state.status) {
    case "details": return server.connects ? <ServerDetails form={form} problem={state.problem} onChange={change} onSubmit={(login) => void server.connect(login, role)} />
      : <ManualStart role={form.role} problem={state.problem} onChangeRole={(next) => change({ role: next })} onStart={() => void server.startManually(role)} />;
    case "connecting": return <><StateView kind="loading" message={`Connecting to ${state.host}…`} /><Inset><Button label="Cancel" variant="ghost" onPress={cancel} /></Inset></>;
    case "fingerprint": return <FingerprintStep host={state.host} fingerprint={state.fingerprint} onTrust={() => void server.trustFingerprint()} onCancel={cancel} />;
    case "new-password": return <PasswordStep title="Choose a new password" isNew problem={state.problem} onCancel={cancel} onSubmit={(password) => void server.setNewPassword(password)}
      message="This server needs a new password before it can be used. Keep it somewhere safe: Nora doesn't save it." />;
    case "account-password": return <PasswordStep title={`Password for ${state.username}`} isNew={false} problem={state.problem} onCancel={cancel} onSubmit={(password) => void server.giveAccountPassword(password)}
      message="The server asks for it once, to let Nora keep running after you sign out. It isn't saved." />;
    case "installing": return <InstallProgress state={state} onCancel={() => server.cancel()} />;
    case "linked": return <ServerReady installationId={state.installationId} name={state.name} already={state.already} />;
    case "failed": return <Inset><Banner tone="danger" title="The server was not added" message={state.message} /><Button label="Try again" variant="primary" onPress={() => server.reset()} /></Inset>;
  }
}

/** Puts Nora on a server and the server on the account, without a desktop. */
export function AddServerScreen() {
  return <Screen title="Add a server" largeTitle narrow back={{ label: "Computers", fallbackHref: routes.computers }}><AddServerSteps /></Screen>;
}
