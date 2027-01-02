import { projectsResponseSchema } from "@shared/remote-access/runtimeApi";
import type { RemoteProject } from "@shared/types/remote-access/runtimeApi.types";
import type { SignInState } from "@shared/types/remote-access/agentAccounts.types";
import type { CloneState } from "@shared/types/remote-access/workspaces.types";
import type { RuntimeClient } from "@shared/types/remote-access/client/runtimeClient.types";
import type { ProviderSoftware } from "@shared/types/software-updates/software.types";
import { demoProjects } from "./seed";

const HOME = "/home/demo";
const SIGN_IN_ID = "00000000-0000-4000-8000-0000000000a1";
const CLONE_ID = "00000000-0000-4000-8000-0000000000c1";
const FOLDERS = ["design-notes", "playground", "website"];

/** Agents and projects that change only in memory. Each job finishes when it is next asked about, so nothing waits on a timer. */
export function demoComputerSetup(now: () => string): Pick<RuntimeClient, "projects" | "software" | "agentAccounts" | "workspaces"> {
  let projects: RemoteProject[] = demoProjects;
  let providers: ProviderSoftware[] = [
    { id: "claude", label: "Claude", installed: true, version: "2.3.0", latest: "2.3.0", update: { status: "current" } },
    { id: "codex", label: "Codex", installed: false, version: null, latest: "0.90.0", update: { status: "not-installed" } }
  ];
  const signedIn = new Set<string>(["claude"]);
  let signingIn: { kind: string; state: SignInState } | null = null;
  let cloning: { name: string; state: CloneState } | null = null;
  const setProvider = (id: string, change: Partial<ProviderSoftware>): void => { providers = providers.map((provider) => provider.id === id ? { ...provider, ...change } : provider); };
  const addProject = (name: string, kind: RemoteProject["kind"]): string => {
    const id = `demo-${name}`;
    if (!projects.some((project) => project.id === id)) projects = [...projects, { id, name, kind }];
    return id;
  };
  const nameOf = (location: string): string => location.replace(/\/+$/, "").split(/[/:]/).at(-1)?.replace(/\.git$/, "") || "project";

  return {
    projects: async () => projectsResponseSchema.parse({ projects }).projects,
    software: async (request) => {
      if (request.kind === "install-provider") setProvider(request.providerId, { update: { status: "updating" } });
      else for (const { id, update, latest } of providers) if (update.status === "updating") setProvider(id, { installed: true, version: latest, update: { status: "current" } });
      return { checkedAt: now(), providers, app: null };
    },
    agentAccounts: async (request) => {
      switch (request.kind) {
        case "read": return { kind: "account", loginMethods: [], canSignIn: true,
          account: signedIn.has(request.providerKind) ? { state: "signed-in", method: "Demo account", label: null } : { state: "signed-out" } };
        case "start": signingIn = { kind: request.providerKind, state: { status: "starting" } }; break;
        case "status": if (signingIn) { signedIn.add(signingIn.kind); signingIn.state = { status: "done" }; } break;
        case "code":
        case "cancel": break;
      }
      return { kind: "sign-in", signInId: SIGN_IN_ID, state: signingIn?.state ?? { status: "failed", message: "This sign-in has ended." } };
    },
    workspaces: async (request) => {
      switch (request.kind) {
        case "browse": {
          const currentPath = request.path === "~" ? HOME : request.path;
          const names = currentPath === HOME ? FOLDERS : [];
          return { kind: "folders", listing: { currentPath, parentPath: currentPath === HOME ? null : HOME, homeDirectory: HOME, isGitRepository: currentPath.endsWith("website"),
            entries: names.map((name) => ({ name, path: `${HOME}/${name}`, isGitRepository: name === "website", isHidden: false })) } };
        }
        case "add": return { kind: "added", workspaceId: addProject(nameOf(request.path), "folder") };
        case "clone": cloning = { name: nameOf(request.repository), state: { status: "running", detail: "Receiving objects…" } }; break;
        case "clone-status": if (cloning) cloning.state = { status: "done", workspaceId: addProject(cloning.name, "repository") }; break;
        case "cancel-clone": if (cloning) cloning.state = { status: "failed", message: "The clone was cancelled." }; break;
      }
      return { kind: "clone", cloneId: CLONE_ID, state: cloning?.state ?? { status: "failed", message: "This clone has ended." } };
    }
  };
}
