import { useContext } from "react";
import type { CurrentRuntimeApi } from "@/types/tabs.types";
import { CurrentRuntimeContext } from "@/context/currentRuntimeContext";

export function useCurrentRuntime(): CurrentRuntimeApi {
  const value = useContext(CurrentRuntimeContext);
  if (!value) throw new Error("useCurrentRuntime needs a CurrentRuntimeProvider above it.");
  return value;
}
