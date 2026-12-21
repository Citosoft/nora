import type { ConnectorAuth, ConnectorAuthInput } from "@shared/types/connectors/connectors.types";
import type { ConnectorSecrets, ConnectorStore, StoredConnector, StoredConnectorAuth } from "@main/types/connectors/connectors.types";

/** Split passwords and keys from the metadata that can be written in the clear. */
export function storedAuth(input: ConnectorAuthInput): { auth: StoredConnectorAuth; secrets: ConnectorSecrets } {
  switch (input.kind) {
    case "imap": {
      const { password, ...auth } = input;
      return { auth, secrets: { imapPassword: password } };
    }
    case "header": return { auth: { kind: "header", name: input.name }, secrets: { headerValue: input.value } };
    case "oauth": {
      const { clientSecret, ...auth } = input;
      return { auth, secrets: clientSecret ? { clientSecret } : {} };
    }
    case "apple":
    case "microsoft": return { auth: input, secrets: {} };
  }
}

export function visibleAuth({ id, auth }: StoredConnector, store: ConnectorStore): ConnectorAuth {
  switch (auth.kind) {
    case "header": return { kind: "header", name: auth.name };
    case "microsoft": return { kind: "oauth", customClient: false, signedIn: !!store.secrets(id).microsoftCache };
    case "oauth": return { kind: "oauth", customClient: !!auth.clientId, signedIn: !!store.secrets(id).tokens };
    case "apple":
    case "imap": return { kind: "local" };
  }
}
