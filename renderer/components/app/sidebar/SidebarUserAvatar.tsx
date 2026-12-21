import { Building2, UserRound } from "lucide-react";
import { useUserDisplayName } from "@/components/app/hooks/useUserDisplayName";
import { useAccount } from "@/components/app/hooks/useAccount";
import { useOptionalOrganizationPorts } from "@/components/app/hooks/useOrganizationPorts";
import { accountClient } from "@/components/app/clients/accountClient";
import { roleLabel } from "@/components/app/logic/organizations/orgSelection";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { isAccountAdmin } from "@shared/account/roles";
import type { AccountAction } from "@shared/types/account/account.types";
import type { SidebarUserAvatarProps } from "@/components/app/types/accountAvatar.types";
import { AccountAvatarImage } from "@/components/app/shared/AccountAvatarImage";
import { SettingsSyncControls } from "./SettingsSyncControls";
import { SignInRelayHint } from "./SignInRelayHint";

export function SidebarUserAvatar({ side = "top", align = "center" }: SidebarUserAvatarProps = {}) {
  const localName = useUserDisplayName();
  const account = useAccount();
  const isAdmin = isAccountAdmin(account);
  const organizations = useOptionalOrganizationPorts();
  const activeOrg = organizations?.selected?.org ?? null;
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const name = account.status === "signed-in" ? account.user.name : localName;
  const initial = Array.from(name)[0]?.toLocaleUpperCase();
  const act = (action: AccountAction) => {
    setError(null); setOpen(false);
    void accountClient.open(action).catch(() => { setError("Account services could not open. Try again."); setOpen(true); });
  };
  const tooltip = account.status === "signed-out"
    ? <SignInRelayHint />
    : name || "Your account";
  return <Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild>
    <Button variant="ghost" size="icon" aria-label={account.status === "signed-in" ? `Account: ${name}` : account.status === "signed-out" ? "Sign in for remote control with Nora Relay and settings sync" : "Your account"}
      onClick={(event) => { if (account.status === "signed-out") { event.preventDefault(); act("manage"); } }}
      tooltip={tooltip} className="size-8 rounded-full">
      <span className="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary text-[9px] font-semibold text-secondary-foreground">
        <AccountAvatarImage fallback={initial || <UserRound className="size-3.5" aria-hidden="true" />} />
      </span>
    </Button>
  </PopoverTrigger><PopoverContent side={side} align={align} className="w-64 space-y-3">
    {account.status === "signed-in" && (
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-sm font-medium">{name}</p>
        {isAdmin ? <Badge variant="outline" className="shrink-0 text-[10px]">Admin</Badge> : null}
      </div>
    )}
    {account.status === "unconfigured" ? <p className="text-xs text-muted-foreground">Account sign-in is unavailable.</p>
      : <Button size="sm" className="w-full justify-start" variant="ghost" onClick={() => act("manage")}>
        {account.status === "signed-in" ? "Manage account" : "Sign in"}</Button>}
    {account.status === "signed-in" && organizations ? (
      <Button size="sm" className="w-full justify-start gap-2" variant="ghost" onClick={() => { setOpen(false); organizations.openSettings(); }}>
        <Building2 className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="truncate">{activeOrg ? activeOrg.name : "Organisations"}</span>
        {activeOrg ? (
          <Badge variant="secondary" className="ml-auto shrink-0 text-[10px]">{roleLabel(activeOrg.role)}</Badge>
        ) : organizations.orgs.length > 0 ? (
          <span className="ml-auto text-xs text-muted-foreground">{organizations.orgs.length}</span>
        ) : null}
      </Button>
    ) : null}
    {account.status === "signed-in" && <Button size="sm" className="w-full justify-start text-muted-foreground" variant="ghost" onClick={() => act("sign-out")}>Sign out</Button>}
    {account.status === "signed-in" && <SettingsSyncControls />}
    {(error || account.status === "error") && <p role="alert" className="text-xs text-destructive">{error || (account.status === "error" ? account.message : "")}</p>}
  </PopoverContent></Popover>;
}
