/** The eight base terminal colours; bright variants map onto the same tokens. */
export type AnsiColor = "black" | "red" | "green" | "yellow" | "blue" | "magenta" | "cyan" | "white";

export interface AnsiSegment {
  text: string;
  color: AnsiColor | null;
  bold: boolean;
  dim: boolean;
}
