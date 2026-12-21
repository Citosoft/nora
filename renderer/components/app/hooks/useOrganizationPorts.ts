import { useContext } from "react";
import { OrganizationsContext } from "@/components/app/context/organizationsContext";
import type { OrganizationPortsValue } from "@/components/app/types/organizations.types";

export function useOrganizationPorts(): OrganizationPortsValue {
  const value = useContext(OrganizationsContext);
  if (!value) throw new Error("useOrganizationPorts must be used inside OrganizationsProvider");
  return value;
}

export function useOptionalOrganizationPorts(): OrganizationPortsValue | null {
  return useContext(OrganizationsContext);
}
