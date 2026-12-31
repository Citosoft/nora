import { commitWorkspaceChanges, createWorkspaceDirectory, deleteWorkspaceFile, discardWorkspaceChange, execGit, getWorkspaceImageMimeType, listWorkspaceDirectories,
  listWorkspaceFilePaths, moveWorkspaceFile, pullWorkspaceChanges, pushWorkspaceChanges, readCommitChanges, readCommitHistory, readCurrentBranch, readGitChanges,
  readProjectBranches, resolveLocalWorkspaceFilePath, searchWorkspaceFiles, writeWorkspaceTextFile } from "@main/orchestrator/orchestratorModuleScope";
import type { WorkbenchOperations } from "@main/types/remote-access/workbench.types";

export const workbenchOperations: WorkbenchOperations = {
  execGit, listFiles: listWorkspaceFilePaths, listDirectories: listWorkspaceDirectories, search: searchWorkspaceFiles, locate: resolveLocalWorkspaceFilePath,
  imageType: getWorkspaceImageMimeType, write: writeWorkspaceTextFile, createDirectory: createWorkspaceDirectory, move: moveWorkspaceFile, remove: deleteWorkspaceFile,
  readChanges: readGitChanges, readBranch: readCurrentBranch, readBranches: readProjectBranches, readHistory: readCommitHistory, readCommit: readCommitChanges,
  commit: commitWorkspaceChanges, push: pushWorkspaceChanges, pull: pullWorkspaceChanges, discard: discardWorkspaceChange
};
