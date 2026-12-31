import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  alternativeHandoverProviders,
  isWaitForResetUsageLimitFailure,
  shouldAutoPromptUsageLimitHandover
} from "@/components/app/logic/usageLimitHandover";
import type { UseUsageLimitHandoverInput, UseUsageLimitHandoverResult } from "@/components/app/types/usageLimitHandover.types";

/** Run ids whose usage-limit handover prompt was already dismissed or completed in this session. */
const dismissedRunIds = new Set<string>();

export function useUsageLimitHandover({
  conversationId,
  viewLoaded,
  visible,
  canChangeProvider,
  hasActiveRun,
  latestRun,
  currentProvider,
  providers,
  agentCatalog
}: UseUsageLimitHandoverInput): UseUsageLimitHandoverResult {
  const [open, setOpen] = useState(false);
  const observedLiveRef = useRef(false);

  useEffect(() => {
    observedLiveRef.current = false;
    setOpen(false);
  }, [conversationId]);

  const activeUsageLimitRun = !hasActiveRun && latestRun?.state === "failed" && isWaitForResetUsageLimitFailure(latestRun.failure)
    ? latestRun
    : null;

  useEffect(() => {
    if (!viewLoaded) return;
    if (hasActiveRun || !activeUsageLimitRun) {
      observedLiveRef.current = true;
    }
  }, [viewLoaded, hasActiveRun, activeUsageLimitRun]);

  const alternatives = useMemo(
    () => alternativeHandoverProviders(providers, currentProvider, agentCatalog),
    [providers, currentProvider, agentCatalog]
  );

  const canOfferHandover = Boolean(activeUsageLimitRun && currentProvider && canChangeProvider && alternatives.length > 0);
  const activeRunId = activeUsageLimitRun?.id ?? null;

  useEffect(() => {
    if (!activeRunId || !currentProvider || alternatives.length === 0) {
      setOpen(false);
      return;
    }
    if (
      shouldAutoPromptUsageLimitHandover({
        visible,
        canChangeProvider,
        hasAlternativeProviders: alternatives.length > 0,
        run: activeUsageLimitRun,
        dismissed: dismissedRunIds.has(activeRunId),
        observedLive: observedLiveRef.current
      })
    ) {
      setOpen(true);
    }
  }, [activeRunId, activeUsageLimitRun, alternatives.length, canChangeProvider, currentProvider, visible]);

  const openDialog = useCallback(() => {
    if (!canOfferHandover) return;
    setOpen(true);
  }, [canOfferHandover]);

  const dismissDialog = useCallback(() => {
    if (activeRunId) dismissedRunIds.add(activeRunId);
    setOpen(false);
  }, [activeRunId]);

  const markHandled = useCallback(() => {
    if (activeRunId) dismissedRunIds.add(activeRunId);
    setOpen(false);
  }, [activeRunId]);

  return {
    open,
    failure: activeUsageLimitRun?.failure ?? null,
    alternatives,
    canOfferHandover,
    openDialog,
    dismissDialog,
    markHandled
  };
}
