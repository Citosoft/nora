import { useId } from "react";
import type { SettingsSectionProps } from "@/types/ui.types";

export function SettingsSection({ title, description, children }: SettingsSectionProps) {
  const titleId = useId();
  return <section className="settings-section" aria-labelledby={titleId}><div><h2 id={titleId}>{title}</h2><p>{description}</p></div><div>{children}</div></section>;
}
