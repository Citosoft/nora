import type { Software, SoftwareRequest } from "@shared/types/software-updates/software.types";

export interface SoftwareBridge {
  /** Reads or updates what a computer runs, this one for a null `runtimeId`; rejects with a message for the user. */
  request(runtimeId: string | null, request: SoftwareRequest): Promise<Software>;
}
