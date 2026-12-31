import type { ReferencePillProps } from "@/components/app/types/referencePill.types";

/** The label sets the pill's baseline, so its text sits level with the sentence whatever the icon is. Tints of the text colour stay visible on any surface. */
export function ReferencePill({ icon, title, children }: ReferencePillProps) {
  return <span className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-foreground/20 bg-foreground/10 px-1.5 align-baseline text-[0.93em] font-medium leading-5 text-foreground" title={title}>
    <span aria-hidden="true" className="inline-flex size-3.5 shrink-0 items-center justify-center [&>svg]:size-full">{icon}</span>
    <span className="inline-flex min-w-0 items-center gap-1.5 self-baseline">{children}</span>
  </span>;
}
