import type { ForgeCreateIssuePayload, ForgeProvider } from "@shared/appTypes";

export interface CreateIssueDialogProps {
  open: boolean;
  provider: ForgeProvider;
  repoFullName: string | null;
  onOpenChange: (open: boolean) => void;
  onCreate: (payload: ForgeCreateIssuePayload) => Promise<void>;
}
