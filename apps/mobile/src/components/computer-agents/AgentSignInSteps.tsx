import { useState } from "react";
import { ActivityIndicator, Linking, Text, View } from "react-native";
import type { AgentRef, AgentSignIn } from "@shared/types/remote-access/client/computerWork.types";
import type { SignInPrompt } from "@shared/types/remote-access/agentAccounts.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import type { Theme } from "@/types/theme.types";
import { spacing, type } from "@/theme/tokens";
import { useAgentSignIn } from "@/hooks/useAgentSignIn";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Banner } from "@/components/common/Banner";
import { Button } from "@/components/common/Button";
import { CopyField } from "@/components/common/CopyField";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";
import { TextField } from "@/components/common/TextField";

function Progress({ children }: { children: string }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  return <View style={styles.progress} accessibilityLiveRegion="polite"><ActivityIndicator color={colors.textMuted} /><Text style={styles.muted}>{children}</Text></View>;
}

function PromptSteps({ prompt: { url, userCode, acceptsCode }, label, codeError, signIn }: { prompt: SignInPrompt; label: string; codeError: string | null; signIn: AgentSignIn }) {
  const styles = useThemedStyles(createStyles);
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(false);
  const submit = (): void => { setSending(true); void signIn.submitCode(code.trim()).finally(() => setSending(false)); };
  return (
    <View style={styles.steps}>
      {userCode ? <><Text style={styles.text}>1. Copy this code.</Text><CopyField label="Code" text={userCode} /></> : null}
      <Text style={styles.text}>{userCode ? "2. Enter it on the sign-in page." : `1. Sign in to ${label} on its page.`}</Text>
      {/* The system browser, where the person is usually signed in already. */}
      <Button label="Open sign-in page" icon="open-outline" variant={code ? "secondary" : "primary"} onPress={() => void Linking.openURL(url)} />
      {acceptsCode ? <>
        <Text style={styles.text}>{userCode ? "3" : "2"}. Paste the code the page ends with.</Text>
        <TextField label="Code from the page" hideLabel placeholder="Code" value={code} onChangeText={setCode} error={codeError} autoCapitalize="none" autoCorrect={false} />
        <Button label="Finish" variant={code ? "primary" : "secondary"} busy={sending} disabled={!code.trim()} onPress={submit} />
      </> : <Progress>Waiting for you to finish in the browser…</Progress>}
    </View>
  );
}

interface AgentSignInStepsProps { session: RuntimeSession; agent: AgentRef; label: string; computerName: string; onSignedIn: () => void; onClose: () => void }

/** Signs in an agent with this device's browser. The sign-in itself is kept only on the computer. */
export function AgentSignInSteps({ session, agent, label, computerName, onSignedIn, onClose }: AgentSignInStepsProps) {
  const { snapshot: { view, codeError }, signIn } = useAgentSignIn(session, agent, onSignedIn);
  switch (view.status) {
    case "loading":
    case "starting": return <Progress>{`Asking ${label} on ${computerName}…`}</Progress>;
    case "choosing": return <ListSection header="How do you want to sign in?">{view.methods.map(({ id, label: title, description }) =>
      <ListRow key={id} title={title} subtitle={description} accessory="chevron" onPress={() => void signIn.choose(id)} />)}</ListSection>;
    case "waiting": return <PromptSteps prompt={view.prompt} label={label} codeError={codeError} signIn={signIn} />;
    case "checking": return <Progress>Checking the code…</Progress>;
    case "done": return <><Banner tone="success" title={`${label} is signed in on ${computerName}`} /><Button label="Done" variant="primary" onPress={onClose} /></>;
    case "failed": return <><Banner tone="danger" title={`${label} is not signed in`} message={view.message} /><Button label="Try again" onPress={() => void signIn.start()} /></>;
  }
}

const createStyles = (theme: Theme) => ({
  steps: { gap: spacing.md },
  text: { ...type.callout, color: theme.colors.text },
  muted: { ...type.callout, color: theme.colors.textMuted, flexShrink: 1 },
  progress: { flexDirection: "row" as const, alignItems: "center" as const, justifyContent: "center" as const, gap: spacing.sm, paddingVertical: spacing.lg }
});
