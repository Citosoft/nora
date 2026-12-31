import { useRemoteTools } from "@/components/app/hooks/useRemoteTools";
import type { RemoteToolSelection } from "@/components/app/types/remoteWorkbench.types";
import { type DragEvent, useState } from "react";
import { MoreHorizontal, Pin, PinOff } from "lucide-react";
import { isGitProject } from "@shared/projectVersionControl";
import { useExperience } from "@/components/app/hooks/useExperience";
import { navigationShortcutCommand } from "@/components/app/logic/workspace-navigation/shortcuts";
import { workspaceToolItems, wouldWorkspaceToolPinMoveChangeOrder } from "@/components/app/logic/workspace-navigation/tools";
import { KeybindingTooltip } from "@/components/app/shared/KeybindingTooltip";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useOptionalSidebarHoverPreview } from "@/components/app/hooks/useSidebarHoverPreview";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { useWorkspaceToolPins } from "@/components/app/hooks/useWorkspaceToolPins";
import type { SidebarModeStripProps, SidebarProjectToolsProps } from "@/components/app/types/botNavigation.types";
import type { WorkspaceToolId, WorkspaceToolPinDropTarget, WorkspaceToolPinPlacement } from "@/components/app/types/workspaceNavigation.types";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip } from "@/components/ui/tooltip";
import { SidebarIconButton } from "./SidebarIconButton";

const TOOL_PIN_DRAG_TYPE = "application/x-nora-workspace-tool-pin";

export function SidebarWorkspaceTools({ edge }: SidebarModeStripProps) {
  const project = useCanonicalAppSnapshot()?.project;
  const remote = useRemoteTools();
  if (remote) return <RemoteTools {...remote} />;
  return project ? <ProjectTools key={project.id} edge={edge} projectId={project.id} git={isGitProject(project)} /> : null;
}

/** The few tools that work on another computer, so there is nothing to pin or reorder. */
function RemoteTools({ tools, active, select }: RemoteToolSelection) {
  const hoverPreview = useOptionalSidebarHoverPreview();
  return <>{workspaceToolItems(tools).map(({ id, label, icon }) => (id === "files" || id === "terminals") &&
    <SidebarIconButton key={id} label={label} icon={icon} active={active === id} commandId={navigationShortcutCommand({ kind: "workspace-tool", tool: id })}
      onPointerEnter={(event) => { if (event.pointerType !== "touch") hoverPreview?.scheduleClose(); }}
      onSelect={() => { hoverPreview?.clearPreview(); select(id); }} />)}</>;
}

function ProjectTools({ edge, projectId, git }: SidebarProjectToolsProps) {
  const navigation = useWorkspaceNavigation();
  const hoverPreview = useOptionalSidebarHoverPreview();
  const { available, pins, togglePin, reorderPin } = useWorkspaceToolPins(projectId, git);
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState<WorkspaceToolId | null>(null);
  const [dropTarget, setDropTarget] = useState<WorkspaceToolPinDropTarget | null>(null);
  const experience = useExperience();
  const tools = workspaceToolItems(available, experience);
  const pinnedTools = workspaceToolItems(pins, experience);
  const canReorder = pinnedTools.length > 1;
  const active = navigation.route?.projectId === projectId ? navigation.route.tool : null;
  const select = (tool: WorkspaceToolId): void => { setOpen(false); hoverPreview?.clearPreview(); navigation.openTool(projectId, tool); };
  const hiddenActive = active !== null && !pins.includes(active);
  const clearDrag = (): void => { setDragging(null); setDropTarget(null); };
  const resolveDropTarget = (event: DragEvent<HTMLDivElement>, target: WorkspaceToolId): WorkspaceToolPinDropTarget | null => {
    if (!dragging) return null;
    const bounds = event.currentTarget.getBoundingClientRect();
    const placement: WorkspaceToolPinPlacement = event.clientY < bounds.top + bounds.height / 2 ? "before" : "after";
    return wouldWorkspaceToolPinMoveChangeOrder(pins, dragging, target, placement) ? { target, placement } : null;
  };
  const commitDrop = (event: DragEvent<HTMLDivElement>, target: WorkspaceToolPinDropTarget | null): void => {
    if (!event.dataTransfer.types.includes(TOOL_PIN_DRAG_TYPE)) return;
    event.preventDefault();
    event.stopPropagation();
    const source = dragging;
    if (source && target && event.dataTransfer.getData(TOOL_PIN_DRAG_TYPE) === source) {
      reorderPin(source, target.target, target.placement);
    }
    clearDrag();
  };
  return <>
    {pinnedTools.length > 0 && <div role="list" aria-label="Pinned workspace tools" className="flex flex-col items-center gap-1"
      onDragOver={(event) => {
        if (!dragging || !event.dataTransfer.types.includes(TOOL_PIN_DRAG_TYPE)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
      }}
      onDragLeave={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
          setDropTarget(null);
        }
      }}
      onDrop={(event) => commitDrop(event, dropTarget)}>
      {pinnedTools.map((tool, index) => {
        const isDragging = dragging === tool.id;
        const showBefore = dropTarget?.target === tool.id && dropTarget.placement === "before";
        const showAfter = dropTarget?.target === tool.id && dropTarget.placement === "after";
        return <div key={tool.id} role="listitem" className={`relative transition-opacity ${isDragging ? "opacity-40" : ""}`}
          onDragStart={(event) => {
            if (!canReorder) { event.preventDefault(); return; }
            event.stopPropagation();
            setOpen(false);
            hoverPreview?.clearPreview();
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData(TOOL_PIN_DRAG_TYPE, tool.id);
            setDragging(tool.id);
            setDropTarget(null);
          }}
          onDragEnd={clearDrag}
          onDragOver={(event) => {
            if (!dragging || !event.dataTransfer.types.includes(TOOL_PIN_DRAG_TYPE)) return;
            event.preventDefault();
            event.stopPropagation();
            event.dataTransfer.dropEffect = "move";
            const next = resolveDropTarget(event, tool.id);
            setDropTarget((current) => current?.target === next?.target && current?.placement === next?.placement ? current : next);
          }}
          onDrop={(event) => commitDrop(event, resolveDropTarget(event, tool.id))}
          onKeyDown={(event) => {
            if (!canReorder || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
            const neighbor = event.key === "ArrowUp" ? pinnedTools[index - 1] : event.key === "ArrowDown" ? pinnedTools[index + 1] : null;
            if (!neighbor) return;
            event.preventDefault();
            const button = event.currentTarget.querySelector("button");
            reorderPin(tool.id, neighbor.id, event.key === "ArrowUp" ? "before" : "after");
            if (button instanceof HTMLButtonElement) window.requestAnimationFrame(() => button.focus());
          }}>
          {showBefore && <div aria-hidden="true" className="pointer-events-none absolute inset-x-1 -top-[3px] z-10 h-0.5 rounded-full bg-primary" />}
          <SidebarIconButton label={tool.label} icon={tool.icon} active={active === tool.id}
            previewing={hoverPreview?.preview?.kind === "workspace-tool" && hoverPreview.preview.projectId === projectId && hoverPreview.preview.tool === tool.id}
            draggable={canReorder}
            commandId={navigationShortcutCommand({ kind: "workspace-tool", tool: tool.id })}
            onPointerEnter={(event) => {
              if (event.pointerType === "touch" || dragging !== null || open) return;
              hoverPreview?.hoverTarget({ kind: "workspace-tool", projectId, tool: tool.id });
            }}
            onSelect={() => select(tool.id)} />
          {showAfter && <div aria-hidden="true" className="pointer-events-none absolute inset-x-1 -bottom-[3px] z-10 h-0.5 rounded-full bg-primary" />}
        </div>;
      })}
    </div>}
    <Popover open={open} onOpenChange={(nextOpen) => { if (nextOpen) hoverPreview?.clearPreview(); setOpen(nextOpen); }}>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label="More workspace tools" tooltip="More workspace tools"
          onPointerEnter={(event) => { if (event.pointerType !== "touch") hoverPreview?.scheduleClose(); }}
          className={`size-9 shrink-0 ${hiddenActive ? "bg-secondary text-foreground" : "text-muted-foreground"}`}>
          <MoreHorizontal className="size-5" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent side={edge === "left" ? "right" : "left"} align="start" className="max-h-[70vh] w-64 overflow-y-auto p-2" aria-label="Workspace tools">
        <p className="px-2 py-1.5 text-xs font-medium text-muted-foreground">Workspace tools</p>
        {tools.map(({ id, label, icon: Icon }) => {
          const pinned = pins.includes(id);
          const PinIcon = pinned ? PinOff : Pin;
          const pinLabel = `${pinned ? "Unpin" : "Pin"} ${label}`;
          return <div key={id} className={`flex w-full items-center gap-1 rounded-md ${active === id ? "bg-secondary" : "hover:bg-muted"}`}>
            <Tooltip triggerClassName="flex min-w-0 flex-1"
              content={<KeybindingTooltip label={label} commandId={navigationShortcutCommand({ kind: "workspace-tool", tool: id })} />}>
              <Button type="button" variant="ghost" className="h-9 w-full min-w-0 justify-start px-2 text-sm font-normal"
                aria-label={`Open ${label}`} aria-pressed={active === id} onClick={() => select(id)}>
                <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </Button>
            </Tooltip>
            <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0" aria-label={pinLabel} aria-pressed={pinned} tooltip={pinLabel} onClick={() => togglePin(id)}>
              <PinIcon className={`size-3.5 ${pinned ? "text-foreground" : "text-muted-foreground"}`} aria-hidden="true" />
            </Button>
          </div>;
        })}
        <p className="px-2 pb-1 pt-2 text-xs text-muted-foreground">Pin tools to keep them in this workspace’s sidebar, and drag pinned icons to reorder them. Until you do, your work role picks them.</p>
      </PopoverContent>
    </Popover>
  </>;
}
