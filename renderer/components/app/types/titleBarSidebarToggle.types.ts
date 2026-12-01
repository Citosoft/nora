export interface TitleBarSidebarToggleProps {
  side: "left" | "right";
  target: "workspace" | "changes";
  collapsed: boolean;
  iconToneClass: string;
  onToggle(): void;
}
