import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useObsidianWorkspaceSetupPrompt } from "@/components/app/hooks/useObsidianWorkspaceSetupPrompt";
import { ObsidianWorkspaceBindingCard } from "@/components/app/panels/settings/ObsidianWorkspaceBindingCard";
import { Button } from "@/components/ui/button";
import { DialogBody, DialogContent, DialogFooter } from "@/components/ui/dialog";
import type { ObsidianWorkspaceBinding } from "@shared/types/obsidian/settings.types";
import { BookOpen } from "lucide-react";

interface ObsidianWorkspaceSetupDialogProps {
  blocked: boolean;
}

export function ObsidianWorkspaceSetupDialog({ blocked }: ObsidianWorkspaceSetupDialogProps) {
  const { open, workspace, obsidian, save, dismiss } = useObsidianWorkspaceSetupPrompt(blocked);
  const [draft, setDraft] = useState<ObsidianWorkspaceBinding | null>(null);

  useEffect(() => {
    setDraft(null);
  }, [workspace?.id, open]);

  if (!open || !workspace || !obsidian) {
    return null;
  }

  const defaultVault = obsidian.vaults.find((vault) => vault.id === obsidian.defaultVaultId) ?? obsidian.vaults[0] ?? null;

  return (
    <Dialog.Root open={open} onOpenChange={(nextOpen) => { if (!nextOpen) dismiss(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[30000] bg-background/80 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[30001] -translate-x-1/2 -translate-y-1/2 focus:outline-none">
          <DialogContent
            className="w-[min(36rem,calc(100vw-2rem))]"
            onClose={dismiss}
            headerTitle={(
              <Dialog.Title className="flex items-center gap-2">
                <BookOpen className="size-4 text-primary" aria-hidden="true" />
                <span>Connect {workspace.name} to Obsidian</span>
              </Dialog.Title>
            )}
          >
            <DialogBody className="space-y-4">
              <Dialog.Description className="text-sm text-muted-foreground">
                Choose a vault and optional project subfolder so threads in <strong>{workspace.name}</strong> know where to read and record project notes. You can change this anytime in Settings → Obsidian.
              </Dialog.Description>
              <ObsidianWorkspaceBindingCard
                workspaceName={workspace.name}
                vaults={obsidian.vaults}
                defaultVaultId={obsidian.defaultVaultId}
                binding={draft ?? undefined}
                onChange={setDraft}
              />
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={dismiss}>
                Use default vault{defaultVault ? ` (${defaultVault.name})` : ""}
              </Button>
              <Button type="button" onClick={() => save(draft)}>
                Save connection
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
