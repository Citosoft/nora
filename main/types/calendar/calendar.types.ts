import type { CalendarDay, CalendarEvent, CalendarRange } from "@shared/types/calendar/calendar.types";
import type { CalendarReply } from "@shared/ipc/types/calendarGateway.types";
import type { Connector } from "@shared/types/connectors/connectors.types";
import type { ConnectorToolAccess, ConnectorToolCallResult } from "@main/types/connectors/connectors.types";
import type { JsonValue } from "@main/jsonValue";
import type { ConversationInvocation } from "@main/types/execution/gateway.types";

/** Turns one kind of calendar connector into events; new calendar services add a provider, not a branch. */
export interface CalendarProvider {
  readonly id: string;
  /** Whether the connector is this provider's calendar service. */
  matches(connector: Connector): boolean;
  /** Events overlapping the range; throws a message-bearing Error when the service cannot be read. */
  events(connector: Connector, range: Pick<CalendarRange, "from" | "to">, call: CalendarToolCall): Promise<CalendarEvent[]>;
}
export type CalendarToolCall = (tool: string, args: Record<string, JsonValue>) => Promise<ConnectorToolCallResult>;

export interface CalendarService {
  day(range: CalendarRange): Promise<CalendarDay>;
}
export interface CalendarServiceDeps {
  connectors: ConnectorToolAccess;
  providers: readonly CalendarProvider[];
}
export interface CalendarIpcDeps {
  ipc: { handle(channel: string, handler: (event: ConversationInvocation, input: unknown) => Promise<CalendarReply>): void; removeHandler(channel: string): void };
  isAllowedSender(event: ConversationInvocation): boolean;
  calendar: CalendarService;
}
