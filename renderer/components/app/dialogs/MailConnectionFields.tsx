import { Button } from "@/components/ui/button";
import { MAIL_PRESETS, MAIL_URLS } from "@shared/connectors/mail";
import type { AddConnectorFormStepProps } from "@/components/app/types/noraConnectors.types";
import { Field } from "@/components/app/shared/Field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

export function MailConnectionFields({ form, update }: AddConnectorFormStepProps) {
  return <>
    <Field label="Connection name">
      <Input required maxLength={80} value={form.name} onChange={(event) => update({ name: event.target.value })} />
    </Field>
    {form.url === MAIL_URLS.microsoft && <>
      <Field label="Microsoft account">
        <Select value={form.microsoftAccount} onChange={(event) => update({ microsoftAccount: event.target.value === "personal" ? "personal" : "work" })}>
          <option value="work">Work or school</option>
          <option value="personal">Personal Outlook.com or Hotmail</option>
        </Select>
      </Field>
      <p className="text-sm text-muted-foreground">After adding the connection, choose Sign in. Nora uses the bundled Softeria MCP server to request read access to your email.</p>
    </>}
    {form.url === MAIL_URLS.apple && <p className="text-sm text-muted-foreground">
      Allow Nora to control Mail when macOS asks. Nora reads previews from the combined Inbox, including all accounts shown there.
    </p>}
    {form.url === MAIL_URLS.imap && <>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Fill server details</span>
        {Object.entries(MAIL_PRESETS).map(([provider, host]) => (
          <Button key={provider} type="button" size="sm" variant="outline" onClick={() => update({
            imapHost: host.imap, smtpHost: host.smtp, smtpPort: String(host.port), imapPort: "993", imapPassword: "",
            name: form.name === "IMAP" || Object.hasOwn(MAIL_PRESETS, form.name) ? provider : form.name
          })}>{provider}</Button>
        ))}
      </div>
      <div className="grid grid-cols-[1fr_6rem] gap-3">
        <Field label="IMAP server"><Input required placeholder="imap.mail.yahoo.com" value={form.imapHost}
          onChange={(event) => update({ imapHost: event.target.value, imapPassword: "" })} /></Field>
        <Field label="TLS port"><Input required type="number" min={1} max={65535} value={form.imapPort}
          onChange={(event) => update({ imapPort: event.target.value })} /></Field>
      </div>
      <Field label="Email address or username"><Input required autoComplete="username" value={form.imapUser}
        onChange={(event) => update({ imapUser: event.target.value })} /></Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={form.smtpEnabled}
          onChange={(event) => update({ smtpEnabled: event.target.checked, imapPassword: "" })} />
        Allow sending with approval
      </label>
      {form.smtpEnabled && <>
        <div className="grid grid-cols-[1fr_9rem] gap-3">
          <Field label="SMTP server"><Input required placeholder="smtp.example.com" value={form.smtpHost}
            onChange={(event) => update({ smtpHost: event.target.value, imapPassword: "" })} /></Field>
          <Field label="Security"><Select value={form.smtpPort} onChange={(event) => update({ smtpPort: event.target.value })}>
            <option value="465">465 · TLS</option>
            <option value="587">587 · STARTTLS</option>
          </Select></Field>
        </div>
        <Field label="From address"><Input type="email" placeholder={form.imapUser || "you@example.com"} value={form.smtpFrom}
          onChange={(event) => update({ smtpFrom: event.target.value })} /></Field>
        <p className="text-xs text-muted-foreground">Nora uses the same username and app password for both servers. Check both addresses before entering your password. Each message needs your approval. Home triage stays read-only.</p>
      </>}
      <Field label="App password"><Input required type="password" autoComplete="new-password" value={form.imapPassword}
        onChange={(event) => update({ imapPassword: event.target.value })} /></Field>
      <p className="text-xs text-muted-foreground">Use your provider’s IMAP app password. Nora opens the Inbox in read-only mode over TLS and stores the password encrypted on this device.</p>
    </>}
  </>;
}
