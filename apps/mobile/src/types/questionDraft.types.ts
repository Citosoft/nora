export interface QuestionDraftEntry {
  readonly selected: readonly string[];
  readonly other: string;
  /** Whether the "Something else" field is chosen; always irrelevant for questions without options. */
  readonly otherOpen: boolean;
}

/** In-progress answers to a question request, per question ID. */
export type QuestionDraft = Readonly<Record<string, QuestionDraftEntry>>;

export interface QuestionOptionsProps {
  label: string;
  options: readonly { key: string; text: string; selected: boolean; onPress: () => void }[];
  multiple: boolean;
  disabled: boolean;
}
