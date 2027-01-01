import { useState } from "react";
import type { OptionsMenuProps } from "@/types/listUi.types";
import { ActionSheet } from "./ActionSheet";

/** A button that offers a few choices: in an action sheet here, in a system menu that grows out of the button on iOS (`.ios.tsx`). */
export function OptionsMenu({ title, message, options, children }: OptionsMenuProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {children(() => setOpen(true))}
      <ActionSheet visible={open} title={title} message={message} options={options} onClose={() => setOpen(false)} />
    </>
  );
}
