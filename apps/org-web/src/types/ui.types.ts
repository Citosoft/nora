import type { ReactNode } from "react";
import type { AdminRoute, Navigate } from "./route.types";

export interface RouteLinkProps {
  readonly to: AdminRoute;
  readonly navigate: Navigate;
  readonly current?: boolean;
  readonly className?: string;
  readonly children: ReactNode;
}

export interface ModalProps {
  readonly title: string;
  readonly description?: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

export interface ConfirmDialogProps {
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
  readonly busy: boolean;
  readonly error: string | null;
  readonly confirmDisabled?: boolean;
  readonly onConfirm: () => void;
  readonly onClose: () => void;
  readonly children?: ReactNode;
}

export interface SelectOption<V extends string> {
  readonly value: V;
  readonly label: string;
  readonly description?: string;
}

export interface SelectFieldProps<V extends string> {
  readonly label: string;
  readonly value: V;
  readonly options: readonly SelectOption<V>[];
  readonly onChange: (value: V) => void;
  readonly disabled?: boolean;
  /** `quiet` sits inside a table row; `field` is a form control. */
  readonly variant?: "field" | "quiet";
}

export interface EmptyStateProps {
  readonly title: string;
  readonly description: string;
  readonly action?: ReactNode;
}

export interface PageHeaderProps {
  readonly title: ReactNode;
  readonly description: string;
  readonly actions?: ReactNode;
  /** The list a detail page came from. */
  readonly back?: BackLink;
}

export interface BackLink {
  readonly label: string;
  readonly to: AdminRoute;
  readonly navigate: Navigate;
}

export interface Fact {
  readonly label: string;
  readonly value: ReactNode;
}

export interface SettingsSectionProps {
  readonly title: string;
  readonly description: string;
  readonly children: ReactNode;
}

export interface Toaster {
  /** Confirms a finished change. */
  readonly notify: (message: string) => void;
}

export interface Toast {
  readonly id: number;
  readonly message: string;
}

export interface SwitchProps {
  readonly label: string;
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly onChange: (checked: boolean) => void;
}

export interface RowMenuItem {
  readonly label: string;
  readonly danger?: boolean;
  readonly onSelect: () => void;
}

export interface RowMenuProps {
  readonly label: string;
  readonly disabled: boolean;
  readonly items: readonly RowMenuItem[];
}
