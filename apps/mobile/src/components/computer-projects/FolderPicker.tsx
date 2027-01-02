import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { layout } from "@/theme/tokens";
import { useFolderBrowser } from "@/hooks/useFolderBrowser";
import { Banner } from "@/components/common/Banner";
import { Button } from "@/components/common/Button";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";
import { StateView } from "@/components/common/StateView";

interface FolderPickerProps { session: RuntimeSession; busy: boolean; onPick: (path: string) => void }

/** Folders on the computer, one level at a time. */
export function FolderPicker({ session, busy, onPick }: FolderPickerProps) {
  const { listing, loading, error, browse } = useFolderBrowser(session);
  if (!listing) return error ? <StateView kind="error" title="Couldn’t read folders" message={error} onRetry={() => browse("~")} /> : <StateView kind="loading" message="Reading folders…" />;
  const { currentPath, parentPath, homeDirectory, entries } = listing;
  const folders = entries.filter(({ isHidden }) => !isHidden);
  return <>
    {error ? <Banner tone="danger" title="Couldn’t open that folder" message={error} /> : null}
    <Button label="Use this folder" variant="primary" busy={busy} disabled={loading || currentPath === homeDirectory} accessibilityLabel={`Use ${currentPath}`} onPress={() => onPick(currentPath)} />
    <ListSection header={currentPath} separatorInset={layout.rowIconInset} footer={folders.length ? undefined : "There are no folders in here."}>
      {parentPath ? <ListRow title="Up one folder" icon="arrow-up-outline" disabled={loading} onPress={() => browse(parentPath)} /> : null}
      {folders.map(({ name, path, isGitRepository }) => <ListRow key={path} title={name} titleLines={1} icon={isGitRepository ? "git-branch-outline" : "folder-outline"}
        subtitle={isGitRepository ? "Git repository" : null} accessory="chevron" disabled={loading} onPress={() => browse(path)} />)}
    </ListSection>
  </>;
}
