import { TitleBarLayoutProvider } from "@/components/app/context/titleBarLayoutContext";
import type { AppMainChromeShellProps } from "@/components/app/types/component.types";

export const AppMainChromeShell = ({
  titleBar,
  topBanners,
  mainContent
}: AppMainChromeShellProps) => (
  <TitleBarLayoutProvider>
    <div className="flex h-screen flex-col overflow-hidden">
      {titleBar}
      {topBanners}
      <div className="min-h-0 flex-1 overflow-hidden">{mainContent}</div>
    </div>
  </TitleBarLayoutProvider>
);
