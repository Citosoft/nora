export function buildFileEditorBreadcrumbs(pathName: string): string[] {
  const normalizedPath = pathName.replace(/\\/g, "/");
  return normalizedPath.split("/").filter((segment) => segment.length > 0);
}

export function getFileEditorLeafName(pathName: string): string {
  const breadcrumbs = buildFileEditorBreadcrumbs(pathName);
  return breadcrumbs[breadcrumbs.length - 1] || pathName;
}

export function splitDisplayPath(pathName: string): { prefix: string; leaf: string } {
  const trimmed = pathName.replace(/[\\/]+$/, "");
  if (!trimmed) {
    return { prefix: "", leaf: pathName };
  }
  const lastSlash = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  if (lastSlash < 0) {
    return { prefix: "", leaf: trimmed };
  }
  return {
    prefix: trimmed.slice(0, lastSlash + 1),
    leaf: trimmed.slice(lastSlash + 1)
  };
}
