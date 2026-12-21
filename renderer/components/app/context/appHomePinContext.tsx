import { createContext } from "react";
import type { AppHomePins } from "@/components/app/types/work-home/widgets.types";

/** Present only where panels can be pinned to Work Home; app cards show a pin button when it is. */
export const AppHomePinContext = createContext<AppHomePins | null>(null);
