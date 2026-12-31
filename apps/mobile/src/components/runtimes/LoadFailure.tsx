import type { RuntimeSessionSnapshot } from "@shared/types/remote-access/client/runtimeSession.types";
import { connectionHealth } from "@/state/connectionHealth";
import { Banner } from "@/components/common/Banner";
import { Button } from "@/components/common/Button";
import { Inset } from "@/components/common/Inset";

interface LoadFailureProps {
  snapshot: RuntimeSessionSnapshot;
  title: string;
  message: string;
  onRetry?: () => void;
}

/** Content that failed to load on a connected computer. While the connection is down its own notice says so, and one message is enough. */
export function LoadFailure({ snapshot, title, message, onRetry }: LoadFailureProps) {
  if (connectionHealth(snapshot) === "offline") return null;
  return <Inset><Banner tone="danger" title={title} message={message} trailing={onRetry ? <Button label="Retry" compact onPress={onRetry} /> : undefined} /></Inset>;
}
