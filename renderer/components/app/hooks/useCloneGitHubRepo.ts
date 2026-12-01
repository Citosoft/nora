import { noraIntegrationClient } from "@/components/app/clients/noraIntegrationClient";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { noraWorkspaceClient } from "@/components/app/clients/noraWorkspaceClient";
import {
  readStoredCloneParentDirectory,
  readStoredGithubToken,
  writeStoredAccountLabel,
  writeStoredCloneParentDirectory,
  writeStoredGithubToken
} from "@/components/app/logic/appPersistence";
import type { UseCloneGitHubRepoResult } from "@/components/app/types/cloneGitHubRepo.types";
import type { CloneGitHubRepoDialogProps } from "@/components/app/types/projectDialog.types";
import type {
  CloneWorkspaceProgressPayload,
  ForgeOAuthDevicePrompt,
  GitHubRepoAuthSource,
  GitHubRepositorySummary
} from "@shared/appTypes";
import { normalizeCloneDirectoryName, parseGitRepositoryInput } from "@shared/gitRepositoryUrl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";

function joinDisplayPath(parentDir: string, folderName: string): string {
  const separator = parentDir.includes("\\") ? "\\" : "/";
  const trimmedParent = parentDir.replace(/[\\/]+$/, "");
  return `${trimmedParent}${separator}${folderName}`;
}

export function useCloneGitHubRepo({
  open,
  onOpenChange,
  onWorkspaceCloned
}: Pick<CloneGitHubRepoDialogProps, "open" | "onOpenChange" | "onWorkspaceCloned">): UseCloneGitHubRepoResult {
  const [repositoryInput, setRepositoryInputState] = useState("");
  const [parentDirectory, setParentDirectoryState] = useState("");
  const [directoryName, setDirectoryNameState] = useState("");
  const [branch, setBranch] = useState("");
  const [selectedRepositoryFullName, setSelectedRepositoryFullName] = useState<string | null>(null);
  const [repositories, setRepositories] = useState<GitHubRepositorySummary[]>([]);
  const [authSource, setAuthSource] = useState<GitHubRepoAuthSource>("none");
  const [accountLabel, setAccountLabel] = useState<string | null>(null);
  const [isLoadingRepositories, setIsLoadingRepositories] = useState(false);
  const [repositoriesError, setRepositoriesError] = useState<string | null>(null);
  const [isGitHubOAuthConfigured, setIsGitHubOAuthConfigured] = useState(false);
  const [isConnectingGitHub, setIsConnectingGitHub] = useState(false);
  const [oauthDevicePrompt, setOauthDevicePrompt] = useState<ForgeOAuthDevicePrompt | null>(null);
  const [isCloning, setIsCloning] = useState(false);
  const [cloneProgress, setCloneProgress] = useState<CloneWorkspaceProgressPayload | null>(null);
  const [cloneError, setCloneError] = useState<string | null>(null);
  const directoryNameEditedManuallyRef = useRef(false);

  const parsedRepository = useMemo(() => parseGitRepositoryInput(repositoryInput), [repositoryInput]);

  const setParentDirectory = useCallback((value: string) => {
    setParentDirectoryState(value);
    if (value.trim()) {
      writeStoredCloneParentDirectory(value);
    }
  }, []);

  const setRepositoryInput = useCallback((value: string) => {
    setRepositoryInputState(value);
    setSelectedRepositoryFullName(null);
    setCloneError(null);
    const parsed = parseGitRepositoryInput(value);
    if (parsed && !directoryNameEditedManuallyRef.current) {
      setDirectoryNameState(parsed.repoName);
    } else if (!value.trim() && !directoryNameEditedManuallyRef.current) {
      setDirectoryNameState("");
    }
  }, []);

  const setDirectoryName = useCallback((value: string) => {
    directoryNameEditedManuallyRef.current = value.trim().length > 0;
    setDirectoryNameState(value);
    setCloneError(null);
  }, []);

  const selectRepository = useCallback((repo: GitHubRepositorySummary) => {
    setRepositoryInputState(repo.cloneUrl);
    setSelectedRepositoryFullName(repo.fullName);
    setCloneError(null);
    if (!directoryNameEditedManuallyRef.current) {
      setDirectoryNameState(repo.name);
    }
  }, []);

  const refreshRepositories = useCallback(async () => {
    setIsLoadingRepositories(true);
    setRepositoriesError(null);
    try {
      const result = await noraWorkspaceClient.listGitHubRepositories({
        githubToken: readStoredGithubToken() || null
      });
      setRepositories(result.repositories);
      setAuthSource(result.authSource);
      setAccountLabel(result.accountLabel);
      setRepositoriesError(result.errorMessage);
    } catch (error: unknown) {
      setRepositoriesError(readIpcErrorMessage(error, "Unable to load GitHub repositories."));
    } finally {
      setIsLoadingRepositories(false);
    }
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }
    let active = true;
    const storedDir = readStoredCloneParentDirectory();
    if (storedDir) {
      setParentDirectoryState(storedDir);
    } else {
      void noraWorkspaceClient.getDefaultCloneParentDirectory().then((dir) => {
        if (active && dir) {
          setParentDirectoryState(dir);
        }
      }).catch(() => undefined);
    }
    void refreshRepositories();
    void noraIntegrationClient.getForgeOAuthProviders().then((providers) => {
      if (!active) {
        return;
      }
      const githubProvider = providers.find((provider) => provider.provider === "github");
      setIsGitHubOAuthConfigured(Boolean(githubProvider?.clientIdConfigured));
    }).catch(() => {
      if (active) {
        setIsGitHubOAuthConfigured(false);
      }
    });
    return () => {
      active = false;
    };
  }, [open, refreshRepositories]);

  useEffect(() => {
    if (!open || !isConnectingGitHub) {
      setOauthDevicePrompt(null);
      return;
    }
    return noraSystemClient.onForgeOAuthDevicePrompt((prompt) => {
      if (prompt.provider === "github") {
        setOauthDevicePrompt(prompt);
      }
    });
  }, [open, isConnectingGitHub]);

  const connectGitHub = useCallback(async () => {
    if (isConnectingGitHub || isCloning) {
      return;
    }
    setIsConnectingGitHub(true);
    setRepositoriesError(null);
    setOauthDevicePrompt(null);
    try {
      const result = await noraIntegrationClient.startForgeOAuth("github");
      writeStoredGithubToken(result.accessToken);
      writeStoredAccountLabel("github", result.accountLabel);
      setOauthDevicePrompt(null);
      await refreshRepositories();
    } catch (error: unknown) {
      setRepositoriesError(readIpcErrorMessage(error, "Failed to connect GitHub."));
    } finally {
      setIsConnectingGitHub(false);
      setOauthDevicePrompt(null);
    }
  }, [isCloning, isConnectingGitHub, refreshRepositories]);

  const copyOAuthDeviceCode = useCallback(async (code: string) => {
    await noraSystemClient.copyText(code);
  }, []);

  const openOAuthVerificationUrl = useCallback((url: string) => {
    void noraSystemClient.openExternalUrl(url);
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }
    return noraWorkspaceClient.onCloneWorkspaceProgress((payload) => {
      setCloneProgress(payload);
    });
  }, [open]);

  const filteredRepositories = useMemo(() => {
    const query = repositoryInput.trim().toLowerCase();
    if (!query || selectedRepositoryFullName) {
      return repositories;
    }
    return repositories.filter((repo) =>
      repo.fullName.toLowerCase().includes(query) ||
      (repo.description?.toLowerCase().includes(query) ?? false) ||
      (repo.language?.toLowerCase().includes(query) ?? false)
    );
  }, [repositories, repositoryInput, selectedRepositoryFullName]);

  const normalizedFolderName = useMemo(
    () => normalizeCloneDirectoryName(directoryName || parsedRepository?.repoName || ""),
    [directoryName, parsedRepository?.repoName]
  );

  const targetPathPreview = useMemo(() => {
    const trimmedParent = parentDirectory.trim();
    if (!trimmedParent || !normalizedFolderName) {
      return null;
    }
    return joinDisplayPath(trimmedParent, normalizedFolderName);
  }, [parentDirectory, normalizedFolderName]);

  const canClone = Boolean(parsedRepository && parentDirectory.trim() && normalizedFolderName && !isCloning);

  const browseParentDirectory = useCallback(async () => {
    const result = await noraWorkspaceClient.chooseCloneParentDirectory(parentDirectory.trim() || undefined);
    if (result.directory) {
      setParentDirectory(result.directory);
      setCloneError(null);
    }
  }, [parentDirectory, setParentDirectory]);

  const handleClone = useCallback(async () => {
    if (!parsedRepository || !parentDirectory.trim() || !normalizedFolderName || isCloning) {
      return;
    }
    setIsCloning(true);
    setCloneError(null);
    setCloneProgress({ stage: "cloning", detail: `Cloning ${parsedRepository.displayName}…` });
    try {
      const result = await noraWorkspaceClient.cloneGitHubWorkspace({
        repository: repositoryInput.trim(),
        parentDirectory: parentDirectory.trim(),
        directoryName: normalizedFolderName,
        branch: branch.trim() || undefined,
        githubToken: readStoredGithubToken() || null
      });
      writeStoredCloneParentDirectory(parentDirectory.trim());
      onWorkspaceCloned?.(result.state);
      onOpenChange(false);
    } catch (error: unknown) {
      setCloneError(readIpcErrorMessage(error, "Failed to clone repository."));
    } finally {
      setIsCloning(false);
      setCloneProgress(null);
    }
  }, [
    branch,
    isCloning,
    normalizedFolderName,
    onOpenChange,
    onWorkspaceCloned,
    parentDirectory,
    parsedRepository,
    repositoryInput
  ]);

  const handleCancelClone = useCallback(async () => {
    if (isCloning) {
      await noraWorkspaceClient.cancelCloneGitHubWorkspace().catch(() => undefined);
      return;
    }
    onOpenChange(false);
  }, [isCloning, onOpenChange]);

  return {
    repositoryInput,
    setRepositoryInput,
    parsedRepository,
    parentDirectory,
    setParentDirectory,
    directoryName,
    setDirectoryName,
    branch,
    setBranch,
    targetPathPreview,
    repositories,
    filteredRepositories,
    selectedRepositoryFullName,
    authSource,
    accountLabel,
    isLoadingRepositories,
    repositoriesError,
    isGitHubOAuthConfigured,
    isConnectingGitHub,
    oauthDevicePrompt,
    isCloning,
    cloneProgress,
    cloneError,
    canClone,
    selectRepository,
    refreshRepositories,
    connectGitHub,
    copyOAuthDeviceCode,
    openOAuthVerificationUrl,
    browseParentDirectory,
    handleClone,
    handleCancelClone
  };
}
