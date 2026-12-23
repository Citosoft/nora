import { useState, type FormEvent } from "react";
import { ORG_LIMITS } from "@shared/org-server/constants";
import { isSafeWebhookUrl } from "@shared/org-server/policies";
import { SettingsSection } from "@/components/SettingsSection";
import { Switch } from "@/components/Switch";
import { useToaster } from "@/context/toasts";
import { policyUpdate } from "@shared/org-server/policyChanges";
import type { WebhookSectionProps } from "@/types/governance.types";

export function WebhookSection({ policy, controls }: WebhookSectionProps) {
  const saved = policy.approvalWebhook;
  const { notify } = useToaster();
  const [url, setUrl] = useState(saved?.url ?? "");
  const [invalid, setInvalid] = useState(false);
  const nextUrl = url.trim();

  const save = async (webhook: typeof saved, message: string): Promise<void> => {
    if (await controls.change((latest) => ({ ...policyUpdate(latest), approvalWebhook: webhook }))) notify(message);
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const usable = nextUrl === "" || isSafeWebhookUrl(nextUrl);
    setInvalid(!usable);
    if (!usable) return;
    // A first address turns notifications on; changing it later keeps the switch as it was.
    void save(nextUrl === "" ? null : { url: nextUrl, enabled: saved?.enabled ?? true }, nextUrl === "" ? "Webhook removed" : "Webhook saved");
  };

  return (
    <SettingsSection title="Approval notifications" description="Posts to Slack, Microsoft Teams or another webhook when an approval is requested. Request details and files stay in Nora.">
      <form className="stack" onSubmit={submit} noValidate>
        <label className="field">Webhook address
          <span className="copy-field">
            <input className="input" type="url" value={url} maxLength={ORG_LIMITS.webhookUrlMaxLength} disabled={controls.busy} autoComplete="off" placeholder="https://hooks.slack.com/services/…" onChange={(event) => setUrl(event.target.value)} />
            <button type="submit" className="button" disabled={controls.busy || nextUrl === (saved?.url ?? "")}>Save address</button>
          </span>
          <small>Anyone with this address can post to your channel, so only owners and admins see it.</small>
        </label>
        {invalid && <p className="error" role="alert">Enter a public https:// address.</p>}
        {saved && <Switch label="Send notifications" checked={saved.enabled} disabled={controls.busy} onChange={(enabled) => void save({ ...saved, enabled }, enabled ? "Notifications turned on" : "Notifications turned off")} />}
      </form>
    </SettingsSection>
  );
}
