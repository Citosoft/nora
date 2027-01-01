import { StyleSheet } from "react-native";
import Svg, { Path } from "react-native-svg";
import { NORA_MARK, NORA_MARK_COLORS } from "@shared/brand/noraMark";
import type { OnboardingArtProps } from "@/types/onboarding.types";
import { BrandTile, brandTileViewBox } from "@/components/common/BrandTile";
import { onboardingArt } from "@/visuals/onboardingArt";

/** A welcome page's symbol, drawn in the same strokes as the face on Nora's mark. Decorative. */
export function OnboardingArt({ name, size }: OnboardingArtProps) {
  const { stops, strokes } = onboardingArt[name];
  return (
    <BrandTile size={size} stops={stops} enter>
      <Svg viewBox={brandTileViewBox} width={size} height={size} style={StyleSheet.absoluteFill}>
        {strokes.map(({ path, width, soft }) => (
          <Path key={path} d={path} fill="none" stroke={NORA_MARK_COLORS.face} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round"
            strokeOpacity={soft ? NORA_MARK.bridge.opacity : 1} />
        ))}
      </Svg>
    </BrandTile>
  );
}
