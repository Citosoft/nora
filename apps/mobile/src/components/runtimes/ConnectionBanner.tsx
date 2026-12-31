import type { RuntimeSession, RuntimeSessionSnapshot } from "@shared/types/remote-access/client/runtimeSession.types";
import { connectionNotice } from "@/state/connectionNotice";
import { Banner } from "@/components/common/Banner";
import { Button } from "@/components/common/Button";
import { Inset } from "@/components/common/Inset";

/** The runtime's connection problem, if any, aligned with the screen's content; renders nothing while connected. */
export function ConnectionBanner({ session, snapshot, runtimeName }: { session: RuntimeSession; snapshot: RuntimeSessionSnapshot; runtimeName: string }) {
  const notice = connectionNotice(snapshot, runtimeName);
  if (!notice) return null;
  return (
    <Inset>
      <Banner tone={notice.tone} title={notice.title} message={notice.message}
        trailing={notice.action ? <Button label="Retry" compact busy={notice.busy} onPress={() => (notice.action === "retry" ? session.retry() : session.resume())} /> : undefined} />
    </Inset>
  );
}
