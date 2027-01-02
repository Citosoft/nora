import {
  invalidateLocalAgentDetectionCache,
  isLocalAgentDetectionInFlight,
  peekLocalAgentCatalogDetections,
  resolveLocalAgentCatalogDetections
} from "../agentDetectionCache";
import { APP_RUNTIME_SETTINGS } from "@shared/constants/appRuntimeSettings";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { countDiffLines } from "./changeDiffUtils";
import {
  detectLocalAgentCatalog,
  detectRemoteAgentCatalog,
  findGitExecutable
} from "./environmentDetection";
import { createForgeRemoteOps } from "./forgeRemote";
import {
  buildGitCommand,
  getGitProgressCommand,
  mapGitArgumentToMountedRemotePath,
  mapMountedRemoteTextToLocal,
  resolveMountedGitTarget
} from "./gitWorkspaceCommandUtils";
import { createWorkspaceGitBindings } from "./gitWorkspaceReads";
import {
  createRemoteGitHelpers,
  normalizeRemoteShellPath,
  normalizeWorkspaceRelativePath
} from "./remoteGit";
import { shellQuote } from "@shared/shellQuote";
import { slugify } from "./slug";
import { nowIso } from "./time";
import {
  computeWorkspaceProjectId,
  createGetProjectMetadata,
  getWorkspaceLocation,
  localProjectFolderExists
} from "./workspaceTarget";
import { createWorkspaceDiscoveryHelpers } from "./workspaceDiscovery";
import { detectWorkspaceFramework as detectWorkspaceFrameworkFromPackageJson } from "./workspaceFramework";
import { createWorkspaceOperations } from "./workspace";
import { buildProcessEnv } from "../processEnv";
import { findExecutableOnPath, findExistingPath } from "../processLookup";
import type { WorkspaceTarget } from "../types/internal.types";
import { WORKSPACE_INTERNAL_DIR_NAME } from "../workspaceStatePaths";

const execFileAsync = promisify(execFile);
const forgeRemoteOps = createForgeRemoteOps(countDiffLines);
const {
  fetchForgeOverviewForRepo,
  fetchForgeAttentionForRepo,
  fetchGitlabUserMergeRequests,
  fetchForgeBranchPullRequestStatusForRepo,
  fetchForgeWorkItemDetail,
  fetchForgeWorkflowRunDetailForRepo,
  fetchForgeWorkflowJobLogForRepo,
  performForgeWorkItemActionForRepo,
  addForgeWorkItemCommentForRepo,
  createForgePullRequestForRepo,
  createForgeIssueForRepo,
  verifyGitlabToken
} = forgeRemoteOps;

const detectLocalAgentCatalogFromEnvironment = (): Promise<import("@shared/appTypes").AgentDetectionInfo[]> =>
  detectLocalAgentCatalog(findExistingPath);

const resolveLocalAgentCatalogFromEnvironment = (
  options: { force?: boolean } = {}
): Promise<import("@shared/appTypes").AgentDetectionInfo[]> =>
  resolveLocalAgentCatalogDetections(detectLocalAgentCatalogFromEnvironment, options);

const findGitExecutableFromEnvironment = (): Promise<string | null> =>
  findGitExecutable(findExistingPath, findExecutableOnPath);
const remoteGitHelpers = createRemoteGitHelpers({
  execFileAsync,
  buildProcessEnv,
  buildGitCommand,
  mapGitArgumentToMountedRemotePath,
  mapMountedRemoteTextToLocal,
  resolveMountedGitTarget,
  getWorkspaceLocation,
  findGitExecutableFromEnvironment,
  detectRemoteAgentCatalog,
  remoteSshCommandTimeoutMs: APP_RUNTIME_SETTINGS.orchestrator.remoteSshCommandTimeoutMs,
  localGitCommandTimeoutMs: APP_RUNTIME_SETTINGS.orchestrator.localGitCommandTimeoutMs
});
const { runRemoteSshCommand, execGit, workspacePathExists, detectRemoteAgentCatalogForTarget } = remoteGitHelpers;

const computeWorkspaceProjectIdWithSlug = (target: WorkspaceTarget, rootPath: string): string =>
  computeWorkspaceProjectId(target, rootPath, slugify);

const {
  getWorkspaceForgeRepo,
  commitWorkspaceChanges,
  pullWorkspaceChanges,
  pushWorkspaceChanges,
  discardWorkspaceChange,
  readCurrentBranch,
  readGitChanges,
  readCommitHistory,
  readProjectBranches,
  readCommitEntry,
  readCommitChanges
} = createWorkspaceGitBindings(execGit);

const {
  addTaskToWorkspaceTaskBoard,
  deleteWorkspaceFile,
  getWorkspaceImageMimeType,
  listWorkspaceNotes,
  listWorkspaceTaskPaths,
  listWorkspaceSpecs,
  listWorkspaceTasks,
  listWorkspaceFilePaths,
  listWorkspaceDirectories,
  createWorkspaceDirectory,
  moveWorkspaceFile,
  readWorkspaceBinaryFile,
  readWorkspaceSplitViewCollection,
  readWorkspaceTaskBoard,
  readWorkspaceTextFile,
  resolveExistingWorkspaceAbsolutePath,
  resolveLocalWorkspaceFilePath,
  removeWorkspaceTaskBoardPosition,
  renameWorkspaceTaskBoardPosition,
  searchWorkspaceFiles,
  statWorkspacePath,
  writeWorkspaceSplitViewCollection,
  writeWorkspaceTaskBoard,
  writeWorkspaceBinaryFile,
  writeWorkspaceTextFile
} = createWorkspaceOperations({
  getWorkspaceLocation,
  runRemoteSshCommand,
  normalizeWorkspaceRelativePath,
  normalizeRemoteShellPath,
  shellQuote,
  execGit,
  workspaceInternalDirName: WORKSPACE_INTERNAL_DIR_NAME,
  maxWorkspaceSearchResults: APP_RUNTIME_SETTINGS.orchestrator.maxWorkspaceSearchResults
});

const workspaceDiscoveryHelpers = createWorkspaceDiscoveryHelpers({
  workspacePathExists,
  readWorkspaceTextFile,
  getWorkspaceLocation,
  detectWorkspaceFramework: detectWorkspaceFrameworkFromPackageJson
});
const {
  detectWorkspaceInstructionFile,
  detectWorkspaceScripts,
  detectDefaultWorktreePrepareCommand,
  detectWorkspaceFramework
} = workspaceDiscoveryHelpers;
const getProjectMetadata = createGetProjectMetadata({
  execGit,
  getGitProgressCommand,
  nowIso,
  detectWorkspaceFramework,
  detectWorkspaceInstructionFile,
  computeWorkspaceProjectId: computeWorkspaceProjectIdWithSlug,
  getWorkspaceLocation,
  projectFolderExists: localProjectFolderExists
});

export {
  addForgeWorkItemCommentForRepo,
  addTaskToWorkspaceTaskBoard,
  commitWorkspaceChanges,
  createForgeIssueForRepo,
  createForgePullRequestForRepo,
  createWorkspaceDirectory,
  deleteWorkspaceFile,
  detectDefaultWorktreePrepareCommand,
  detectLocalAgentCatalogFromEnvironment,
  resolveLocalAgentCatalogFromEnvironment,
  invalidateLocalAgentDetectionCache,
  isLocalAgentDetectionInFlight,
  peekLocalAgentCatalogDetections,
  detectRemoteAgentCatalogForTarget,
  detectWorkspaceInstructionFile,
  detectWorkspaceScripts,
  execFileAsync,
  execGit,
  fetchForgeBranchPullRequestStatusForRepo,
  fetchForgeOverviewForRepo,
  fetchForgeAttentionForRepo,
  fetchForgeWorkItemDetail,
  fetchForgeWorkflowRunDetailForRepo,
  fetchForgeWorkflowJobLogForRepo,
  fetchGitlabUserMergeRequests,
  verifyGitlabToken,
  getProjectMetadata,
  getWorkspaceForgeRepo,
  getWorkspaceImageMimeType,
  listWorkspaceDirectories,
  listWorkspaceNotes,
  listWorkspaceSpecs,
  listWorkspaceTaskPaths,
  listWorkspaceTasks,
  listWorkspaceFilePaths,
  moveWorkspaceFile,
  performForgeWorkItemActionForRepo,
  pullWorkspaceChanges,
  pushWorkspaceChanges,
  discardWorkspaceChange,
  readCommitChanges,
  readCommitEntry,
  readCommitHistory,
  readCurrentBranch,
  readGitChanges,
  readProjectBranches,
  readWorkspaceBinaryFile,
  readWorkspaceSplitViewCollection,
  readWorkspaceTaskBoard,
  readWorkspaceTextFile,
  removeWorkspaceTaskBoardPosition,
  renameWorkspaceTaskBoardPosition,
  resolveExistingWorkspaceAbsolutePath,
  resolveLocalWorkspaceFilePath,
  runRemoteSshCommand,
  searchWorkspaceFiles,
  statWorkspacePath,
  writeWorkspaceBinaryFile,
  writeWorkspaceSplitViewCollection,
  writeWorkspaceTaskBoard,
  writeWorkspaceTextFile
};
