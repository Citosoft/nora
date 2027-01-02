import type { PresetRoleId } from "@shared/types/personalization/roles.types";
import { Text } from "react-native";
import type { Theme } from "@/types/theme.types";
import { type } from "@/theme/tokens";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Banner } from "@/components/common/Banner";
import { Button } from "@/components/common/Button";
import { Inset } from "@/components/common/Inset";
import { RoleRow } from "./RoleRow";

interface ManualStartProps { role: PresetRoleId; problem: string | null; onChangeRole: (role: PresetRoleId) => void; onStart: () => void }

/** For browsers, which cannot connect to a server themselves. */
export function ManualStart({ role, problem, onChangeRole, onStart }: ManualStartProps) {
  const styles = useThemedStyles(createStyles);
  return <>
    <Inset>
      {problem ? <Banner tone="danger" title="The server was not added" message={problem} /> : null}
      <Text style={styles.text}>You'll run one command on your Linux server. In the Nora app for iPhone or Android you only need its address and password.</Text>
    </Inset>
    <RoleRow role={role} onChange={onChangeRole} />
    <Inset><Button label="Get the command" variant="primary" onPress={onStart} /></Inset>
  </>;
}

const createStyles = (theme: Theme) => ({ text: { ...type.callout, color: theme.colors.textMuted } });
