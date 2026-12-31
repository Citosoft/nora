import type { z } from "zod";
import type { agentAccountsRequestSchema, agentAccountsResponseSchema, signInPromptSchema, signInStateSchema } from "@shared/remote-access/agentAccounts";

export type AgentAccountsRequest = z.infer<typeof agentAccountsRequestSchema>;
export type AgentAccountsResponse = z.infer<typeof agentAccountsResponseSchema>;
export type SignInPrompt = z.infer<typeof signInPromptSchema>;
export type SignInState = z.infer<typeof signInStateSchema>;
