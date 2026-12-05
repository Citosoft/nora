export interface ImagePreviewOptions {
  /** Longest output edge in pixels; smaller images keep their size. */
  maxEdge: number;
  /** Larger source files are skipped rather than decoded. */
  maxBytes: number;
  /** WebP quality, 1–100. */
  quality: number;
}
/** A decoded image re-encoded as bounded WebP bytes. */
export interface EncodedImage {
  data: Buffer;
  width: number;
  height: number;
}
