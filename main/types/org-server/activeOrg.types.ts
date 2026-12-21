/** The organisation that governs this Nora session: its policies, approvals and usage records all go to it. */
export interface ActiveOrgRef {
  readonly server: string;
  readonly orgId: string;
  readonly orgName: string;
}
