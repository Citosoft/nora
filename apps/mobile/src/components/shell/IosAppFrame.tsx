import type { ReactNode } from "react";
import { useIosAppOffer } from "@/hooks/useIosAppOffer";
import { TopStripFrame } from "@/components/common/TopStripFrame";
import { IosAppBanner } from "./IosAppBanner";

/** Offers the iPhone app above every screen of the web app on iOS, sign-in included. */
export function IosAppFrame({ children }: { children: ReactNode }) {
  const { visible, dismiss } = useIosAppOffer();
  return <TopStripFrame strip={visible ? <IosAppBanner onDismiss={dismiss} /> : null}>{children}</TopStripFrame>;
}
