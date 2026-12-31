import { formatComposerTag } from "@shared/conversations/composerTags";
import { modelName, versionedModelName } from "@shared/providers/modelName";
import type { ComposerTag } from "@shared/types/conversation/composerTags.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { RemoteRuntime } from "@shared/types/remote-access/remoteRuntimes.types";
import { connectionProblem } from "@/components/app/logic/remote-runtimes/hosts";
import type { ComposerTagOption } from "@/components/app/types/composerTags.types";
import type { ModelCatalogState } from "@/components/app/types/modelPicker.types";

/** The devices and models a message can tag, devices first; models only from providers that are ready to use. */
export function composerTagOptions(runtimes: readonly RemoteRuntime[], catalogs: readonly { provider: NativeProvider; state: ModelCatalogState }[]): ComposerTagOption[] {
  const option = (tag: ComposerTag, detail: string): ComposerTagOption => ({ tag, detail, insertText: formatComposerTag(tag) });
  return [
    ...runtimes.map(({ runtimeId, name, environment, connection }) => option({ kind: "device", name, deviceId: runtimeId },
      connectionProblem(connection) ?? (environment === "server" ? "Server" : "Computer"))),
    ...catalogs.flatMap(({ provider, state }) => state.status !== "available" ? [] : state.catalog.models.map((model) =>
      option({ kind: "model", name: versionedModelName({ name: modelName(model.id, provider.kind, model.name), description: model.description }), providerKind: provider.kind, instanceId: provider.instanceId, modelId: model.id }, provider.label)))
  ];
}
