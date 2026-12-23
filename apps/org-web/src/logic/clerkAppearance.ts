/** Clerk's own components in the console's colours (styles/base.css), so they follow the light and dark themes. */
export const CLERK_APPEARANCE = {
  variables: {
    colorPrimary: "var(--action)", colorPrimaryForeground: "var(--action-ink)", colorForeground: "var(--ink)",
    colorMutedForeground: "var(--muted)", colorBackground: "var(--raised)", colorInput: "var(--canvas)",
    colorInputForeground: "var(--ink)", colorNeutral: "var(--ink)", fontFamily: "inherit"
  },
  elements: { userButtonBox: { flexDirection: "row-reverse" }, userButtonOuterIdentifier: { paddingLeft: 0 } }
} as const;
