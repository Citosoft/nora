export type ReleaseNotesSectionKind = "features" | "improvements" | "fixes" | "other";

export type ReleaseNotesSection = {
  kind: ReleaseNotesSectionKind;
  title: string;
  items: string[];
};

export type ParsedReleaseNotes = {
  sections: ReleaseNotesSection[];
  fallbackMarkdown: string;
};

export type ReleaseNotesPayload = {
  version: string;
  markdown: string;
};

export type PostUpdateReleaseNotesVisibilityInput = {
  currentVersion: string;
  lastSeenVersion: string | null;
  isExistingInstall: boolean;
  dismissed: boolean;
  blocked: boolean;
};

export type ReleaseNotesState = {
  open: boolean;
  setOpen: (open: boolean) => void;
  show: () => void;
  notes: ReleaseNotesPayload;
};

export type ReleaseNotesDialogProps = {
  releaseNotes: ReleaseNotesState;
  subtitle?: string;
};

export type ReleaseNotesHeroProps = {
  version: string;
  subtitle?: string;
  sections: ReleaseNotesSection[];
  onClose: () => void;
};

export type DitherCell = {
  x: number;
  y: number;
  tone: "primary" | "highlight";
  opacity: number;
};
