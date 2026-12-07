import { useCallback, useEffect, useState } from "react";
import { obsidianClient } from "@/components/app/clients/obsidianClient";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { MAX_PINNED_NOTES_PER_WORKSPACE, normalizeVaultRelativePath } from "@shared/obsidian/settings";
import type { ObsidianVaultConfig, ObsidianWorkspaceBinding } from "@shared/types/obsidian/settings.types";
import { AlertCircle, ExternalLink, FolderPlus, LoaderCircle, Pin, Plus, Trash2 } from "lucide-react";

const INHERIT_VAULT_VALUE = "__inherit__";
const NO_SUBFOLDER_VALUE = "__vault_root__";
const ROOT_PARENT_VALUE = "__root_parent__";
const PICK_NOTE_PLACEHOLDER = "__pick_note__";

function suggestWorkspaceFolder(workspaceName: string, existingFolders: readonly string[]): string {
  const safeName = workspaceName
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/^\.+|\.+$/g, "") || "project";
  const projectsFolder = existingFolders.find((folder) => folder.toLowerCase() === "projects");
  return projectsFolder ? `${projectsFolder}/${safeName}` : safeName;
}

interface ObsidianWorkspaceBindingCardProps {
  workspaceName: string;
  vaults: ObsidianVaultConfig[];
  defaultVaultId: string | null;
  binding: ObsidianWorkspaceBinding | undefined;
  onChange: (next: ObsidianWorkspaceBinding | null) => void;
}

export function ObsidianWorkspaceBindingCard({
  workspaceName,
  vaults,
  defaultVaultId,
  binding,
  onChange
}: ObsidianWorkspaceBindingCardProps) {
  const effectiveVaultId = binding?.vaultId ?? defaultVaultId ?? vaults[0]?.id ?? null;
  const effectiveVault = vaults.find((item) => item.id === effectiveVaultId) ?? null;

  const [folders, setFolders] = useState<string[]>([]);
  const [notes, setNotes] = useState<string[]>([]);
  const [loadingStructure, setLoadingStructure] = useState(false);
  const [structureLoaded, setStructureLoaded] = useState(false);

  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderParent, setNewFolderParent] = useState<string>(ROOT_PARENT_VALUE);
  const [newFolderName, setNewFolderName] = useState("");
  const [savingFolder, setSavingFolder] = useState(false);
  const [folderError, setFolderError] = useState<string | null>(null);
  const [selectedPinCandidate, setSelectedPinCandidate] = useState<string>(PICK_NOTE_PLACEHOLDER);

  const loadStructure = useCallback(async (vaultId: string) => {
    const client = obsidianClient();
    if (!client) return;
    setLoadingStructure(true);
    try {
      const structure = await client.listVaultStructure(vaultId);
      setFolders(structure.folders);
      setNotes(structure.notes);
      setStructureLoaded(true);
    } catch {
      setFolders([]);
      setNotes([]);
      setStructureLoaded(true);
    } finally {
      setLoadingStructure(false);
    }
  }, []);

  useEffect(() => {
    setStructureLoaded(false);
    setCreatingFolder(false);
    setFolderError(null);
    setSelectedPinCandidate(PICK_NOTE_PLACEHOLDER);
    if (!effectiveVaultId) {
      setFolders([]);
      setNotes([]);
      return;
    }
    void loadStructure(effectiveVaultId);
  }, [effectiveVaultId, workspaceName, loadStructure]);

  const currentVaultId = binding?.vaultId ?? null;
  const currentFolder = binding?.folder ?? null;
  const currentPinned = binding?.pinnedNotes ?? [];

  const emit = (next: { vaultId: string | null; folder: string | null; pinnedNotes: string[] }) => {
    if (!next.vaultId && !next.folder && next.pinnedNotes.length === 0) {
      onChange(null);
      return;
    }
    onChange(next);
  };

  const handleVaultChange = (value: string) => {
    emit({
      vaultId: value === INHERIT_VAULT_VALUE ? null : value,
      folder: null,
      pinnedNotes: []
    });
  };

  const handleFolderSelect = (value: string) => {
    setFolderError(null);
    emit({
      vaultId: currentVaultId,
      folder: value === NO_SUBFOLDER_VALUE ? null : value,
      pinnedNotes: currentPinned
    });
  };

  const createAndBindFolder = async (folderPath: string) => {
    const client = obsidianClient();
    if (!client || !effectiveVaultId) return;
    const normalized = normalizeVaultRelativePath(folderPath);
    if (!normalized) {
      setFolderError("Enter a valid folder name (avoid '..' or '.obsidian').");
      return;
    }
    setSavingFolder(true);
    setFolderError(null);
    try {
      const created = await client.createFolder(effectiveVaultId, normalized);
      await loadStructure(effectiveVaultId);
      setCreatingFolder(false);
      setNewFolderName("");
      emit({
        vaultId: currentVaultId,
        folder: created,
        pinnedNotes: currentPinned
      });
    } catch (cause) {
      setFolderError(readIpcErrorMessage(cause, "Could not create the folder in this vault."));
    } finally {
      setSavingFolder(false);
    }
  };

  const openNewFolderCreator = () => {
    const projectsFolder = folders.find((folder) => folder.toLowerCase() === "projects");
    setNewFolderParent(projectsFolder ?? ROOT_PARENT_VALUE);
    setNewFolderName(workspaceName);
    setFolderError(null);
    setCreatingFolder(true);
  };

  const submitNewFolder = () => {
    const cleanedName = newFolderName.trim().replace(/^\/+|\/+$/g, "");
    if (!cleanedName) {
      setFolderError("Enter a folder name.");
      return;
    }
    const targetPath = newFolderParent === ROOT_PARENT_VALUE
      ? cleanedName
      : `${newFolderParent}/${cleanedName}`;
    void createAndBindFolder(targetPath);
  };

  const addPinnedNote = (notePath: string) => {
    if (!notePath || notePath === PICK_NOTE_PLACEHOLDER) return;
    if (currentPinned.includes(notePath) || currentPinned.length >= MAX_PINNED_NOTES_PER_WORKSPACE) return;
    setSelectedPinCandidate(PICK_NOTE_PLACEHOLDER);
    emit({
      vaultId: currentVaultId,
      folder: currentFolder,
      pinnedNotes: [...currentPinned, notePath]
    });
  };

  const removePinnedNote = (notePath: string) => {
    emit({
      vaultId: currentVaultId,
      folder: currentFolder,
      pinnedNotes: currentPinned.filter((item) => item !== notePath)
    });
  };

  const folderMissingOnDisk = Boolean(
    structureLoaded && currentFolder && !folders.includes(currentFolder)
  );
  const suggestedFolder = suggestWorkspaceFolder(workspaceName, folders);
  const matchingExistingFolder = folders.find(
    (folder) => folder.toLowerCase() === suggestedFolder.toLowerCase() || folder.split("/").pop()?.toLowerCase() === workspaceName.trim().toLowerCase()
  );

  const availableNotes = notes.filter((note) => !currentPinned.includes(note));
  const scopedNotes = currentFolder
    ? availableNotes.filter((note) => note.startsWith(`${currentFolder}/`))
    : availableNotes;
  const otherNotes = currentFolder
    ? availableNotes.filter((note) => !note.startsWith(`${currentFolder}/`))
    : [];

  return (
    <div className="space-y-3 rounded-lg border border-border/60 bg-background/60 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">Vault</label>
          <Select
            value={currentVaultId ?? INHERIT_VAULT_VALUE}
            onChange={(event) => handleVaultChange(event.target.value)}
            aria-label={`Obsidian vault for ${workspaceName}`}
            className="h-8 text-xs"
          >
            <option value={INHERIT_VAULT_VALUE}>
              Default vault{effectiveVault && !currentVaultId ? ` (${effectiveVault.name})` : ""}
            </option>
            {vaults.map((vault) => (
              <option key={vault.id} value={vault.id}>
                {vault.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            Project subfolder <span className="font-normal">(optional)</span>
          </label>
          <div className="flex gap-1.5">
            <Select
              value={currentFolder ?? NO_SUBFOLDER_VALUE}
              onChange={(event) => handleFolderSelect(event.target.value)}
              disabled={loadingStructure || savingFolder}
              aria-label={`Obsidian subfolder for ${workspaceName}`}
              className="h-8 flex-1 text-xs"
            >
              <option value={NO_SUBFOLDER_VALUE}>Entire vault (no subfolder)</option>
              {folderMissingOnDisk && currentFolder ? (
                <option value={currentFolder}>{currentFolder} (not created yet)</option>
              ) : null}
              {folders.map((folder) => (
                <option key={folder} value={folder}>
                  {folder}
                </option>
              ))}
            </Select>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 shrink-0 gap-1 text-xs"
              disabled={!effectiveVaultId || savingFolder}
              onClick={openNewFolderCreator}
            >
              <FolderPlus className="size-3.5" aria-hidden="true" />
              New
            </Button>
          </div>
        </div>
      </div>

      {folderMissingOnDisk && currentFolder && !creatingFolder ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
          <span className="flex items-center gap-1.5 text-foreground">
            <AlertCircle className="size-3.5 shrink-0 text-amber-500" aria-hidden="true" />
            <span>
              Folder <code className="font-mono text-[11px]">{currentFolder}</code> does not exist in{" "}
              <strong>{effectiveVault?.name}</strong> yet.
            </span>
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 gap-1 text-xs"
            disabled={savingFolder}
            onClick={() => { void createAndBindFolder(currentFolder); }}
          >
            {savingFolder ? <LoaderCircle className="size-3 animate-spin" aria-hidden="true" /> : <FolderPlus className="size-3" aria-hidden="true" />}
            Create folder
          </Button>
        </div>
      ) : null}

      {structureLoaded && !currentFolder && !creatingFolder && effectiveVault ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 bg-muted/25 px-3 py-2 text-xs">
          {matchingExistingFolder ? (
            <>
              <span className="text-muted-foreground">
                Found <code className="font-mono text-[11px] text-foreground">{matchingExistingFolder}</code> in{" "}
                <strong>{effectiveVault.name}</strong>.
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => handleFolderSelect(matchingExistingFolder)}
              >
                Use {matchingExistingFolder}
              </Button>
            </>
          ) : (
            <>
              <span className="text-muted-foreground">
                No subfolder for <strong>{workspaceName}</strong> yet in <strong>{effectiveVault.name}</strong>.
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 gap-1 text-xs"
                disabled={savingFolder}
                onClick={() => { void createAndBindFolder(suggestedFolder); }}
              >
                {savingFolder ? <LoaderCircle className="size-3 animate-spin" aria-hidden="true" /> : <FolderPlus className="size-3" aria-hidden="true" />}
                Create {suggestedFolder}
              </Button>
            </>
          )}
        </div>
      ) : null}

      {creatingFolder ? (
        <div className="space-y-2 rounded-md border border-border/70 bg-muted/20 p-3">
          <p className="text-xs font-medium text-foreground">Create subfolder in {effectiveVault?.name}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-[11px] text-muted-foreground">Parent folder</label>
              <Select
                value={newFolderParent}
                onChange={(event) => setNewFolderParent(event.target.value)}
                disabled={savingFolder}
                aria-label="Parent folder"
                className="h-8 text-xs"
              >
                <option value={ROOT_PARENT_VALUE}>Vault root</option>
                {folders.map((folder) => (
                  <option key={folder} value={folder}>
                    {folder}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-muted-foreground">Folder name</label>
              <Input
                value={newFolderName}
                onChange={(event) => setNewFolderName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    submitNewFolder();
                  } else if (event.key === "Escape") {
                    setCreatingFolder(false);
                    setFolderError(null);
                  }
                }}
                placeholder={workspaceName}
                disabled={savingFolder}
                className="h-8 text-xs"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              disabled={savingFolder}
              onClick={() => {
                setCreatingFolder(false);
                setFolderError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-7 gap-1 text-xs"
              disabled={savingFolder || !newFolderName.trim()}
              onClick={submitNewFolder}
            >
              {savingFolder ? <LoaderCircle className="size-3 animate-spin" aria-hidden="true" /> : <FolderPlus className="size-3" aria-hidden="true" />}
              Create &amp; select
            </Button>
          </div>
        </div>
      ) : null}

      {folderError ? (
        <p role="alert" className="text-xs text-destructive">{folderError}</p>
      ) : null}

      <div className="space-y-2 border-t border-border/50 pt-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
              <Pin className="size-3.5 text-muted-foreground" aria-hidden="true" />
              Pinned context notes <span className="font-normal text-muted-foreground">(optional)</span>
            </p>
            <p className="text-xs text-muted-foreground">
              Pinned notes are automatically included at the start of new threads in {workspaceName}.
            </p>
          </div>
          {loadingStructure ? (
            <span className="text-[11px] text-muted-foreground">Scanning vault…</span>
          ) : null}
        </div>

        <div className="flex gap-1.5">
          <Select
            value={selectedPinCandidate}
            onChange={(event) => setSelectedPinCandidate(event.target.value)}
            disabled={loadingStructure || availableNotes.length === 0 || currentPinned.length >= MAX_PINNED_NOTES_PER_WORKSPACE}
            aria-label={`Select a note to pin for ${workspaceName}`}
            className="h-8 flex-1 text-xs"
          >
            <option value={PICK_NOTE_PLACEHOLDER}>
              {availableNotes.length === 0 ? "No notes found in vault" : "Select a note to pin…"}
            </option>
            {scopedNotes.length > 0 ? (
              <optgroup label={currentFolder ? `In ${currentFolder}` : "Vault notes"}>
                {scopedNotes.map((note) => (
                  <option key={note} value={note}>
                    {note}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {otherNotes.length > 0 ? (
              <optgroup label="Other vault notes">
                {otherNotes.map((note) => (
                  <option key={note} value={note}>
                    {note}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </Select>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 shrink-0 gap-1 text-xs"
            disabled={selectedPinCandidate === PICK_NOTE_PLACEHOLDER || currentPinned.length >= MAX_PINNED_NOTES_PER_WORKSPACE}
            onClick={() => addPinnedNote(selectedPinCandidate)}
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Pin note
          </Button>
        </div>

        {currentPinned.length > 0 ? (
          <ul className="space-y-1.5 pt-1">
            {currentPinned.map((notePath) => (
              <li
                key={notePath}
                className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-background px-2.5 py-1.5 text-xs"
              >
                <span className="min-w-0 truncate font-mono text-[11px] text-foreground" title={notePath}>
                  {notePath}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  {effectiveVault ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-6"
                      aria-label={`Open ${notePath} in Obsidian`}
                      onClick={() => {
                        void obsidianClient()?.openNote(effectiveVault.name, notePath);
                      }}
                    >
                      <ExternalLink className="size-3.5" aria-hidden="true" />
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-6 text-muted-foreground hover:text-destructive"
                    aria-label={`Unpin ${notePath}`}
                    onClick={() => removePinnedNote(notePath)}
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">
            No pinned notes. Agents can still read, search, and update any note via Nora&apos;s Obsidian tools.
          </p>
        )}
      </div>
    </div>
  );
}
