import { useState } from "react";
import { Text } from "react-native";
import type { Theme } from "@/types/theme.types";
import { type } from "@/theme/tokens";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Button } from "@/components/common/Button";
import { Inset } from "@/components/common/Inset";
import { TextField } from "@/components/common/TextField";

interface PasswordStepProps {
  title: string;
  message: string;
  problem: string | null;
  /** A new password is offered to the phone's password manager. */
  isNew: boolean;
  onSubmit: (password: string) => void;
  onCancel: () => void;
}

/** One more password the server asks for. */
export function PasswordStep({ title, message, problem, isNew, onSubmit, onCancel }: PasswordStepProps) {
  const styles = useThemedStyles(createStyles);
  const [password, setPassword] = useState("");
  const [hidden, setHidden] = useState(!isNew);
  const submit = (): void => { if (password) onSubmit(password); };
  return (
    <Inset>
      <Text style={styles.title} accessibilityRole="header">{title}</Text>
      <Text style={styles.text}>{message}</Text>
      <TextField label={isNew ? "New password" : "Password"} value={password} onChangeText={setPassword} error={problem} secureTextEntry={hidden} autoFocus
        autoCapitalize="none" autoCorrect={false} textContentType={isNew ? "newPassword" : "password"} autoComplete={isNew ? "new-password" : "current-password"}
        returnKeyType="go" onSubmitEditing={submit} />
      <Button label={hidden ? "Show password" : "Hide password"} variant="ghost" compact onPress={() => setHidden(!hidden)} />
      <Button label="Continue" variant="primary" disabled={!password} onPress={submit} />
      <Button label="Cancel" variant="ghost" onPress={onCancel} />
    </Inset>
  );
}

const createStyles = (theme: Theme) => ({
  title: { ...type.headline, color: theme.colors.text },
  text: { ...type.callout, color: theme.colors.textMuted }
});
