import { useState } from "react";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { useAddProject } from "@/hooks/useAddProject";
import { Banner } from "@/components/common/Banner";
import { BottomSheet } from "@/components/common/BottomSheet";
import { Button } from "@/components/common/Button";
import { Inset } from "@/components/common/Inset";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";
import { SectionHeader } from "@/components/common/SectionHeader";
import { TextField } from "@/components/common/TextField";
import { FolderPicker } from "./FolderPicker";

/** Puts a project on a computer: a repository cloned there, or a folder it already has. */
export function AddProject({ session, onAdded }: { session: RuntimeSession; onAdded: () => void }) {
  const { progress, cloning, cancelling, error, addFolder, clone, cancelClone } = useAddProject(session, onAdded);
  const [repository, setRepository] = useState("");
  const [picking, setPicking] = useState(false);
  const busy = progress !== null;
  const submit = async (): Promise<void> => { if (repository.trim() && !busy && await clone(repository.trim())) setRepository(""); };
  return <>
    <SectionHeader title="Clone a repository" />
    <Inset>
      <TextField label="Repository address" hideLabel placeholder="https://github.com/you/project.git" value={repository} onChangeText={setRepository}
        keyboardType="url" autoCapitalize="none" autoCorrect={false} returnKeyType="go" onSubmitEditing={() => void submit()}
        hint={cloning && progress ? progress : "It goes in the home folder there. Private repositories need Git signed in on that computer."} />
      {error && !picking ? <Banner tone="danger" title="The project was not added" message={error} /> : null}
      <Button label={cloning ? "Cloning…" : "Clone"} variant="primary" busy={cloning} disabled={!repository.trim() || busy} onPress={() => void submit()} />
      {cloning ? <Button label="Cancel" variant="ghost" busy={cancelling} onPress={cancelClone} /> : null}
    </Inset>
    <ListSection><ListRow title="Use a folder that is already there" icon="folder-open-outline" accessory="chevron" disabled={busy} onPress={() => setPicking(true)} /></ListSection>
    <BottomSheet visible={picking} title="Choose a folder" onClose={() => setPicking(false)}>
      {error ? <Banner tone="danger" title="The project was not added" message={error} /> : null}
      <FolderPicker session={session} busy={busy} onPick={(path) => void addFolder(path).then((added) => { if (added) setPicking(false); })} />
    </BottomSheet>
  </>;
}
