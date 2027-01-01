import { View } from "react-native";
import Svg, { Mask, Path, Rect } from "react-native-svg";
import { NORA_GLYPH, NORA_MARK } from "@shared/brand/noraMark";

/** Nora's face as a tab icon: outlined, and filled with the face cut out while selected. The system bar uses the same art as images (`generate:icons`). */
export function NoraTabIcon({ size, color, selected }: { size: number; color: string; selected: boolean }) {
  const { head, eyes, bridge } = NORA_MARK;
  const face = (ink: string) => (
    <>
      <Path d={bridge.path} fill="none" stroke={ink} strokeLinecap="round" strokeWidth={bridge.width} strokeOpacity={bridge.opacity} />
      <Path d={eyes.path} fill="none" stroke={ink} strokeLinecap="round" strokeWidth={eyes.width} />
    </>
  );
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants">
      <Svg viewBox="-7 -7 114 114" width={size} height={size}>
        {selected ? (
          <>
            <Mask id="nora-tab-face" maskUnits="userSpaceOnUse" x={0} y={0} width={100} height={100}><Rect width={100} height={100} fill="#FFFFFF" />{face("#000000")}</Mask>
            <Path d={head} fill={color} mask="url(#nora-tab-face)" />
          </>
        ) : (
          <>
            <Path d={head} transform={NORA_GLYPH.outlineTransform} fill="none" stroke={color} strokeWidth={NORA_GLYPH.outlineWidth} />
            {face(color)}
          </>
        )}
      </Svg>
    </View>
  );
}
