import { createContext, type ReactNode } from "react";

export const PaneVisibilityContext = createContext<boolean>(true);

export function PaneVisibilityProvider({
  visible,
  children
}: {
  visible: boolean;
  children: ReactNode;
}) {
  return <PaneVisibilityContext.Provider value={visible}>{children}</PaneVisibilityContext.Provider>;
}
