import { useEffect, useState } from "react";
import { returnedFromCheckout } from "@/logic/billing";

/**
 * True from coming back from the payment page until the subscription shows, when `onStarted` runs once. The address
 * is tidied at once, so reloading or sharing it does not claim another payment.
 */
export function useCheckoutReturn(subscribed: boolean, onStarted: () => void): boolean {
  const [waiting, setWaiting] = useState(() => returnedFromCheckout(window.location.search));
  useEffect(() => {
    if (returnedFromCheckout(window.location.search)) window.history.replaceState(window.history.state, "", window.location.pathname);
  }, []);
  useEffect(() => {
    if (!waiting || !subscribed) return;
    setWaiting(false);
    onStarted();
  }, [waiting, subscribed, onStarted]);
  return waiting && !subscribed;
}
