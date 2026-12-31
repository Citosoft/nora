import { useCallback, useEffect, useRef, useState } from "react";
import type { InlineForm } from "@/components/app/types/inlineForm.types";

/** Which form is open in place of the button that opens it. Closing it returns focus to that button. */
export function useInlineForm<TForm extends string>(): InlineForm<TForm> {
  const [form, setForm] = useState<TForm | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  useEffect(() => {
    if (form === null && restoreFocus.current) { trigger.current?.focus(); restoreFocus.current = false; }
  }, [form]);
  const close = useCallback(() => { restoreFocus.current = true; setForm(null); }, []);
  return { form, trigger, open: setForm, close };
}
