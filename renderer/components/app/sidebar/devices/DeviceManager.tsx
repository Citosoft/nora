import { useState } from "react";
import { MonitorSmartphone } from "lucide-react";
import type { SidebarModeStripProps } from "@/components/app/types/botNavigation.types";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DeviceDetails } from "./DeviceDetails";

/** Mode-strip button that opens the account's computers and the devices using this one. */
export function DeviceManager({ edge }: SidebarModeStripProps) {
  const [open, setOpen] = useState(false);
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild>
      <Button variant="ghost" size="icon" className="size-9 shrink-0 text-muted-foreground" aria-label="Open devices" tooltip="Devices">
        <MonitorSmartphone className="size-5" aria-hidden="true" />
      </Button>
    </PopoverTrigger>
    <PopoverContent side={edge === "left" ? "right" : "left"} align="end" className="w-[22rem] max-w-[calc(100vw-2rem)] p-0" aria-label="Devices">
      <DeviceDetails onClose={() => setOpen(false)} />
    </PopoverContent>
  </Popover>;
}
