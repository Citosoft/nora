import { router } from "expo-router";
import { routes } from "@/navigation/routes";
import { ListRow } from "@/components/common/ListRow";

export function AddServerRow() {
  return <ListRow title="Add a server" icon="server-outline" accessory="chevron" accessibilityHint="Installs Nora on a server of yours" onPress={() => router.push(routes.addServer)} />;
}
