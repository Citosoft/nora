export interface ThreadAdditionalDirectoriesProps {
  /** Primary workspace root path, used as default picker location and excluded from extra directories. */
  primaryPath: string;
  directories: readonly string[];
  disabled: boolean;
  onChange(next: readonly string[]): void;
}
