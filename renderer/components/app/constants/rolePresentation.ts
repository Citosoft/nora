import { Braces, BriefcaseBusiness, Compass, ListTodo, PenLine, Search, Shapes, UserRound } from "lucide-react";
import type { RoleId } from "@shared/types/personalization/roles.types";
import type { RolePresentation } from "@/components/app/types/personalization.types";

export const rolePresentation: Record<RoleId, RolePresentation> = {
  developer: { icon: Braces, shortLabel: "Developer", description: "Build, debug, and ship ideas" },
  designer: { icon: Shapes, shortLabel: "Designer", description: "Craft thoughtful experiences" },
  product: { icon: ListTodo, shortLabel: "Product", description: "Turn big plans into progress" },
  writing: { icon: PenLine, shortLabel: "Writing", description: "Find the words that connect" },
  research: { icon: Search, shortLabel: "Research", description: "Explore ideas and find insights" },
  operations: { icon: BriefcaseBusiness, shortLabel: "Operations", description: "Keep things running smoothly" },
  general: { icon: Compass, shortLabel: "General", description: "A little bit of everything" },
  custom: { icon: UserRound, shortLabel: "Something else", description: "Make space for your kind of work" }
};
