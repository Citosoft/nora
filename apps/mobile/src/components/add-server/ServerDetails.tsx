import { useState } from "react";
import type { ServerForm, ServerFormResult, ServerLogin } from "@/types/addServer.types";
import type { SegmentOption } from "@/types/listUi.types";
import { readServerForm } from "@/server-setup/serverForm";
import { Banner } from "@/components/common/Banner";
import { Button } from "@/components/common/Button";
import { Inset } from "@/components/common/Inset";
import { ListSection } from "@/components/common/ListSection";
import { SegmentedControl } from "@/components/common/SegmentedControl";
import { TextField } from "@/components/common/TextField";
import { RoleRow } from "./RoleRow";

const secretKinds: readonly SegmentOption<ServerForm["secretKind"]>[] = [{ id: "password", text: "Password" }, { id: "key", text: "SSH key" }];

interface ServerDetailsProps {
  form: ServerForm;
  problem: string | null;
  onChange: (change: Partial<ServerForm>) => void;
  onSubmit: (login: ServerLogin) => void;
}

/** Where the server is and how to sign in to it. */
export function ServerDetails({ form, problem, onChange, onSubmit }: ServerDetailsProps) {
  const [invalid, setInvalid] = useState<Extract<ServerFormResult, { ok: false }> | null>(null);
  const edit = (change: Partial<ServerForm>): void => { setInvalid(null); onChange(change); };
  const errorOf = (field: "address" | "secret"): string | null => invalid?.field === field ? invalid.message : null;
  const submit = (): void => {
    const result = readServerForm(form);
    if (result.ok) onSubmit(result.login); else setInvalid(result);
  };
  return <>
    {problem ? <Inset><Banner tone="danger" title="The server was not added" message={problem} /></Inset> : null}
    <Inset>
      <TextField label="Address" placeholder="203.0.113.10" value={form.address} onChangeText={(address) => edit({ address })} error={errorOf("address")}
        keyboardType="url" autoCapitalize="none" autoCorrect={false} returnKeyType="next" />
      <TextField label="Username" placeholder="root" value={form.username} onChangeText={(username) => edit({ username })}
        autoCapitalize="none" autoCorrect={false} textContentType="username" autoComplete="username" returnKeyType="next" />
      <SegmentedControl label="How to sign in to the server" options={secretKinds} selectedId={form.secretKind} onSelect={(secretKind) => edit({ secretKind })} />
      {form.secretKind === "password"
        ? <TextField label="Password" value={form.password} onChangeText={(password) => edit({ password })} error={errorOf("secret")} secureTextEntry
            autoCapitalize="none" autoCorrect={false} textContentType="password" autoComplete="current-password" returnKeyType="go" onSubmitEditing={submit} />
        : <>
          <TextField label="Private key" placeholder="-----BEGIN OPENSSH PRIVATE KEY-----" value={form.privateKey} onChangeText={(privateKey) => edit({ privateKey })}
            error={errorOf("secret")} multiline autoCapitalize="none" autoCorrect={false} />
          <TextField label="Key passphrase" placeholder="If it has one" value={form.passphrase} onChangeText={(passphrase) => edit({ passphrase })} secureTextEntry
            autoCapitalize="none" autoCorrect={false} textContentType="password" autoComplete="off" />
        </>}
    </Inset>
    <RoleRow role={form.role} onChange={(role) => edit({ role })} />
    <Inset><Button label="Continue" variant="primary" onPress={submit} /></Inset>
    <ListSection footer="Needs Linux. Your password or key is used once to set the server up and is never saved. If you sign in as root, Nora gets its own account on the server, called nora.">{null}</ListSection>
  </>;
}
