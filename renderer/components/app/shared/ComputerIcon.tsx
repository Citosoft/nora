import { Monitor, Server } from "lucide-react";
import type { ComputerIconProps } from "@/components/app/types/remoteRuntimes.types";

/** Tells a desktop from a server beside a computer's name. */
export function ComputerIcon({ environment, className }: ComputerIconProps) {
  const Icon = environment === "desktop" ? Monitor : Server;
  return <Icon className={className} aria-hidden="true" />;
}
