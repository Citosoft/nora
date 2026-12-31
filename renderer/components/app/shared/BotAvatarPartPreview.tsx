import { Shuffle } from "lucide-react";
import { botShapeGeometry } from "@shared/bots/avatar/shapes";
import { botFaceEyes } from "@shared/bots/avatar/face";
import { BotBody } from "./BotBody";
import { BotFaceEyes } from "./BotFaceEyes";
import type { BotAvatarPartPreviewProps } from "@/components/app/types/botAvatar.types";

/** Open eyes at rest, framed tightly so the pair fills the preview. */
const EYES_VIEWBOX = "30 30 40 40";
const EYES_GAP = 11;

/** Just one part of an avatar, as a plain silhouette, a lit ball of colour or a pair of eyes. Decorative; the option text names the choice. */
export function BotAvatarPartPreview({ part, size }: BotAvatarPartPreviewProps) {
  const svg = { width: size, height: size, "aria-hidden": true, className: "shrink-0" } as const;
  switch (part.kind) {
    case "shape": return <svg {...svg} viewBox="0 0 100 100" className="shrink-0 text-muted-foreground">
      <path d={botShapeGeometry(part.shape).path} fill="currentColor" /></svg>;
    case "palette": return <svg {...svg} viewBox="0 0 100 100"><BotBody geometry={botShapeGeometry("circle")} palette={part.palette} /></svg>;
    case "eyes": return <svg {...svg} viewBox={EYES_VIEWBOX} className="shrink-0 text-foreground">
      <BotFaceEyes eyes={botFaceEyes({ eyes: part.eyes, gap: EYES_GAP }, "idle")} ink="currentColor" glint="hsl(var(--background))" /></svg>;
    case "seed": return <Shuffle aria-hidden="true" className="shrink-0 text-muted-foreground" style={{ width: size, height: size }} />;
  }
}
