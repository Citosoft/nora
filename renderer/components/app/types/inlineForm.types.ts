import type { RefObject } from "react";

export interface InlineForm<TForm extends string> {
  /** The open form, or null while none is. */
  form: TForm | null;
  /** Goes on the button that opens the form, or the menu that does. */
  trigger: RefObject<HTMLButtonElement | null>;
  open(form: TForm): void;
  close(): void;
}
