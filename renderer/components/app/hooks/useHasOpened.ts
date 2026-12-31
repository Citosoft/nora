import { useEffect, useState } from "react";

/** Whether something has been open at any point since this mounted. */
export function useHasOpened(open: boolean): boolean {
  const [opened, setOpened] = useState(open);
  useEffect(() => { if (open) setOpened(true); }, [open]);
  return opened || open;
}
