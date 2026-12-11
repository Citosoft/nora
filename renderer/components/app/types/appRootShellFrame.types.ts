import type { StatusBarContextValue } from "@/components/app/logic/statusBarContext";
import type { AppToast } from "@/components/app/types/appToast.types";

export type AppRootShellFrameValue = {
  statusBar: StatusBarContextValue;
  toasts: AppToast[];
  showToast: (toast: Omit<AppToast, "id">) => number;
  dismissToast: (toastId: number) => void;
};
