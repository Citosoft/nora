/**
 * The slice of the `unpdf` package (Mozilla pdf.js) that knowledge import uses. The package publishes its types only through
 * `exports`, which this CommonJS build's `moduleResolution: Node` cannot read, so the shape Nora relies on is declared here.
 */
export interface UnpdfDocument {
  /** Destroying the loading task releases the document and its pdf.js worker state. */
  loadingTask: { destroy(): Promise<void> };
}
export interface UnpdfModule {
  getDocumentProxy(data: Uint8Array): Promise<UnpdfDocument>;
  extractText(document: UnpdfDocument, options: { mergePages: true }): Promise<{ totalPages: number; text: string }>;
}
