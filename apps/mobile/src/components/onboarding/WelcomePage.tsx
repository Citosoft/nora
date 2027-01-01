import { useState, type ReactNode } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { OnboardingArtName } from "@/types/onboarding.types";
import { layout, spacing } from "@/theme/tokens";
import { NoraMark } from "@/components/common/NoraMark";
import { SunriseField } from "@/components/visuals/SunriseField";
import { OnboardingArt } from "./OnboardingArt";

interface WelcomePageProps {
  width: number;
  /** The pager's height; every page fits inside it without scrolling. */
  height: number;
  /** Tallest the artwork area may grow; it gives up space first when the copy and actions need it. */
  heroHeight: number;
  /** The page's artwork, or null for Nora's mark. */
  art: OnboardingArtName | null;
  /** Largest edge length of the artwork; it shrinks further to fit the space the artwork area ends up with. */
  artSize: number;
  /** Replays the artwork's entrance each time the page becomes the current one. */
  active: boolean;
  /** Space kept clear at the bottom for the pinned footer. */
  bottomInset: number;
  /** Reports the artwork area's height, so the sunrise behind the pager can stop where the copy starts. */
  onHeroLayout?: (height: number) => void;
  /** Draws its own sunrise behind the artwork, for a page whose artwork area differs from the shared backdrop's. */
  sunrise?: boolean;
  children: ReactNode;
}

const contentWidth = 480;

/** One page of the welcome pager: its artwork or Nora's mark over the sunrise, then its copy and any actions, all on one screen. */
export function WelcomePage({ width, height, heroHeight, art, artSize, active, bottomInset, onHeroLayout, sunrise = false, children }: WelcomePageProps) {
  // The pinned top bar (back, brand and Skip) sits over the artwork, so the artwork centres in the space below it.
  const topBar = useSafeAreaInsets().top + layout.navBarHeight;
  const [heroSpace, setHeroSpace] = useState<number | null>(null);
  const onLayout = (event: LayoutChangeEvent): void => {
    const measured = event.nativeEvent.layout.height;
    setHeroSpace(measured);
    onHeroLayout?.(measured);
  };
  const size = heroSpace === null ? 0 : Math.min(artSize, Math.floor(heroSpace - topBar - spacing.lg * 2));
  const playKey = active ? "active" : "idle";
  return (
    <View style={[styles.page, { width, height, paddingBottom: bottomInset }]} accessibilityElementsHidden={!active}
      importantForAccessibility={active ? "auto" : "no-hide-descendants"}>
      <View style={[styles.hero, { maxHeight: heroHeight, minHeight: topBar, paddingTop: topBar }]} onLayout={onLayout}>
        {sunrise ? <SunriseField style={StyleSheet.absoluteFill} /> : null}
        {size < minimumArtSize ? null : art
          ? <OnboardingArt key={playKey} name={art} size={size} />
          : <NoraMark key={playKey} size={size} blink={active} enter />}
      </View>
      <View style={styles.column}>{children}</View>
    </View>
  );
}

/** Below this the artwork is too small to read, so it is left out. */
const minimumArtSize = 44;

const styles = StyleSheet.create({
  page: { overflow: "hidden" },
  hero: { flexGrow: 1, flexShrink: 1, alignItems: "center", justifyContent: "center", overflow: "hidden", paddingBottom: spacing.lg },
  column: { width: "100%", maxWidth: contentWidth, alignSelf: "center", paddingHorizontal: layout.gutter + spacing.sm, gap: spacing.lg }
});
