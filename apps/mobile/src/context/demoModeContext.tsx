import { createContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { DemoMode } from "@/types/demo.types";
import { createDemoConnection } from "@/demo/connection";
import { createMemoryStorage } from "@/demo/memoryStorage";

export const DemoModeContext = createContext<DemoMode | null>(null);

export function DemoModeProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState(false);
  const storage = useMemo(createMemoryStorage, [active]);
  const connection = useMemo(() => createDemoConnection(), [active]);
  useEffect(() => () => connection.dispose(), [connection]);
  const value = useMemo<DemoMode>(() => ({ active, storage, connection, enter: () => setActive(true), exit: () => setActive(false) }), [active, connection, storage]);
  return <DemoModeContext.Provider value={value}>{children}</DemoModeContext.Provider>;
}
