import { useContext } from "react";
import { effectiveExperience } from "@shared/personalization/experience";
import { NativeRuntimeContext } from "@/components/app/context/nativeRuntimeContext";
import type { Experience } from "@shared/types/personalization/roles.types";

/** The signed-in shell's experience (Work or Developer); outside the runtime provider it reads as Developer. */
export function useExperience(): Experience {
  const ports = useContext(NativeRuntimeContext);
  return ports ? effectiveExperience(ports.boot.personalization) : "developer";
}
