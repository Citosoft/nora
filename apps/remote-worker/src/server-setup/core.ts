import { SERVER_SETUP_LIMITS } from "@shared/remote-access/serverSetup";
import type { AbandonedServer, SetupCore, SetupCoreDeps, SetupRecord } from "../types/serverSetup.types";

export function createSetupCore({ storage, clock }: SetupCoreDeps): SetupCore {
  const now = (): number => clock.now().getTime();
  const isExpired = ({ progress, expiresAt }: SetupRecord): boolean => progress.status === "installing" && now() >= expiresAt;
  const advance = (record: SetupRecord, progress: SetupRecord["progress"]): void => storage.write({ ...record, progress });
  /** A server already registered by this setup, which ending it leaves behind. */
  const abandonedBy = ({ ownerId, progress }: SetupRecord): AbandonedServer | null =>
    progress.status === "linking" ? { ownerId, installationId: progress.installationId } : null;
  const withCode = (codeHash: string): SetupRecord | null => {
    const record = storage.read();
    return record?.codeHash === codeHash && !isExpired(record) ? record : null;
  };
  const ownedBy = (ownerId: string): SetupRecord | null => {
    const record = storage.read();
    return record?.ownerId === ownerId ? record : null;
  };

  return {
    start(setup) {
      if (storage.read()) throw new Error("This setup has already started");
      const expiresAt = now() + SERVER_SETUP_LIMITS.codeLifetimeMs;
      storage.write({ ...setup, expiresAt, progress: { status: "installing", step: null } });
      return { expiresAt };
    },
    view(ownerId) {
      const record = ownedBy(ownerId);
      if (!record) return null;
      if (isExpired(record)) return { status: "expired" };
      return record.progress.status === "linking" ? { status: "linking" } : record.progress;
    },
    cancel(ownerId) {
      const record = ownedBy(ownerId);
      if (!record) return null;
      const { status } = record.progress;
      if (isExpired(record) || (status !== "installing" && status !== "linking")) return { abandoned: null };
      advance(record, { status: "cancelled" });
      return { abandoned: abandonedBy(record) };
    },
    claim(codeHash, { installationId, name }) {
      const record = withCode(codeHash);
      if (!record) return null;
      const { progress, ownerId, role } = record;
      // The same server may ask again, because the reply that carried its link may have been lost.
      if (progress.status === "linking") return progress.installationId === installationId && now() < progress.claimedAt + SERVER_SETUP_LIMITS.confirmMs ? { ownerId, role } : null;
      if (progress.status !== "installing") return null;
      advance(record, { status: "linking", installationId, name, claimedAt: now() });
      return { ownerId, role };
    },
    isClaimedBy(installationId) {
      const progress = storage.read()?.progress;
      return progress?.status === "linking" && progress.installationId === installationId;
    },
    report(codeHash, report) {
      const record = withCode(codeHash);
      if (!record) return null;
      const { progress } = record;
      if (report.kind === "linked") {
        if (progress.status === "linked") return { abandoned: null };
        if (progress.status !== "linking") return null;
        advance(record, { status: "linked", installationId: progress.installationId, name: progress.name });
        return { abandoned: null };
      }
      if (progress.status !== "installing" && progress.status !== "linking") return null;
      if (report.kind === "failed") {
        advance(record, { status: "failed", message: report.message });
        return { abandoned: abandonedBy(record) };
      }
      if (progress.status === "installing") advance(record, { status: "installing", step: report.step });
      return { abandoned: null };
    },
    check() {
      const record = storage.read();
      if (!record) return { kind: "forget" };
      if (record.progress.status === "linking") {
        const { claimedAt, installationId } = record.progress;
        const confirmBy = claimedAt + SERVER_SETUP_LIMITS.confirmMs;
        return now() < confirmBy ? { kind: "wait", until: confirmBy } : { kind: "unconfirmed", ownerId: record.ownerId, installationId, claimedAt };
      }
      const forgetAt = record.expiresAt + SERVER_SETUP_LIMITS.retentionMs;
      return now() < forgetAt ? { kind: "wait", until: forgetAt } : { kind: "forget" };
    },
    settle(installationId, failure) {
      const record = storage.read();
      if (record?.progress.status !== "linking" || record.progress.installationId !== installationId) return;
      advance(record, failure === null ? { status: "linked", installationId, name: record.progress.name } : { status: "failed", message: failure });
    }
  };
}
