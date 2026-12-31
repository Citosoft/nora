import { useWorkspaceFileSearch } from "@/components/app/hooks/useWorkspaceFileSearch";
import { FileTreePanel } from "@/components/app/panels/FileTreePanel";
import type { SearchableFileTreeProps, WorkspaceFileTreeProps } from "@/components/app/types/workspaceFiles.types";

/** The workspace file tree with its own content search, used by the changes column and the Files sidebar. */
export function WorkspaceFileTree({ files, activePath, searchEnabled }: WorkspaceFileTreeProps) {
  return <SearchableFileTree files={files} activePath={activePath} search={useWorkspaceFileSearch(searchEnabled)} />;
}

/** A workspace's file tree, on this computer or another. */
export function SearchableFileTree({ files, activePath, search }: SearchableFileTreeProps) {
  return (
    <FileTreePanel
      files={files.paths}
      directoryPaths={files.directoryPaths}
      changesByPath={files.changeCounts}
      activePath={activePath}
      isLoading={files.loading}
      errorMessage={files.errorMessage}
      searchQuery={search.query}
      searchResults={search.results}
      isSearching={search.isSearching}
      isCaseSensitiveSearch={search.isCaseSensitive}
      onSearchQueryChange={search.setQuery}
      onCaseSensitiveSearchChange={search.setIsCaseSensitive}
      onOpenFile={files.onOpenFile}
      onImportImageToDirectory={files.onImportImageToDirectory}
      onCreateFile={files.onCreateFile}
      onCreateDirectory={files.onCreateDirectory}
      onRenameFile={files.onRenameFile}
      onDeleteFile={files.onDeleteFile}
    />
  );
}
