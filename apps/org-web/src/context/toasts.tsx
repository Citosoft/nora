import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import type { Toast, Toaster } from "@/types/ui.types";

const VISIBLE_MS = 5_000;
const ToastContext = createContext<Toaster | null>(null);

export function ToastProvider({ children }: { readonly children: ReactNode }) {
  const [toasts, setToasts] = useState<readonly Toast[]>([]);
  const nextId = useRef(0);
  const notify = useCallback((message: string) => {
    const id = nextId.current++;
    setToasts((current) => [...current, { id, message }]);
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), VISIBLE_MS);
  }, []);
  const toaster = useMemo<Toaster>(() => ({ notify }), [notify]);
  return (
    <ToastContext.Provider value={toaster}>
      {children}
      <div className="toasts" role="status">{toasts.map((toast) => <p key={toast.id} className="toast">{toast.message}</p>)}</div>
    </ToastContext.Provider>
  );
}

export function useToaster(): Toaster {
  const toaster = useContext(ToastContext);
  if (toaster === null) throw new Error("useToaster needs a ToastProvider");
  return toaster;
}
