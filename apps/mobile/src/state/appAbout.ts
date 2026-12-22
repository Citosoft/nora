import type { AppAboutInfo, AppInfoSection, NativeAppAbout } from "@/types/appAbout.types";

const display = (value: string | null): string => value || "Not available";
const date = (value: Date | null): string => value && Number.isFinite(value.getTime()) ? value.toLocaleString() : "Not available";

export function appVersionLabel(info: AppAboutInfo): string {
  const version = info.version ? `Version ${info.version}` : "Version not available";
  return info.kind === "native" && info.build ? `${version} (${info.build})` : version;
}

export function describeUpdateStatus(info: NativeAppAbout): string {
  if (!info.updatesEnabled) return info.source === "development" ? "Disabled in development" : "Updates disabled";
  if (info.pending) return "Downloaded — restart to apply";
  if (info.downloading) return "Downloading update…";
  if (info.checking) return "Checking for updates…";
  if (info.checkFailed) return "Couldn’t check — try again";
  if (info.downloadFailed) return "Download failed — try again";
  if (info.available) return "Update available";
  return info.lastCheckedAt ? "Up to date" : "Not checked this session";
}

export function appAboutSections(info: AppAboutInfo): AppInfoSection[] {
  if (info.kind === "web") return [{ title: "Version", rows: [{ label: "App version", value: display(info.version) },
    { label: "App type", value: "Web app" }] }];
  const sources: Record<NativeAppAbout["source"], string> = { development: "Development build", embedded: "Bundled with app", ota: "Downloaded OTA update", recovery: "Bundled recovery version" };
  const sections: AppInfoSection[] = [
    { title: "Installed app", rows: [{ label: "App version", value: display(info.version) }, { label: "Build number", value: display(info.build) },
      { label: "Bundle ID", value: display(info.applicationId) }] },
    { title: "Running update", rows: [{ label: "Running from", value: sources[info.source] }, { label: "Update ID", value: display(info.updateId) },
      { label: "Published", value: date(info.publishedAt) }, { label: "Channel", value: display(info.channel) }, { label: "Runtime version", value: display(info.runtimeVersion) }],
      ...(info.source === "recovery" ? { footer: "Nora fell back to its bundled version because an update could not start." } : {}) },
    { title: "Update checks", rows: [{ label: "OTA updates", value: info.updatesEnabled ? "Enabled" : "Disabled" },
      { label: "Status", value: describeUpdateStatus(info) }, { label: "Last checked", value: date(info.lastCheckedAt) }] }
  ];
  if (info.nextUpdateId) sections.push({ title: info.pending ? "Downloaded update" : "Available update", rows: [{ label: "Update ID", value: info.nextUpdateId }],
    ...(info.pending ? { footer: "Starts the next time Nora restarts." } : {}) });
  return sections;
}
