/** What one computer's card tells the dashboard, so the title can sum up every computer. */
export type ComputerReport =
  | { status: "checking" }
  | { status: "offline" }
  | { status: "online"; needsYou: number; running: number };

export type ComputerReports = Readonly<Record<string, ComputerReport>>;
