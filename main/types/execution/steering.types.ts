export type SteeringResult = { status: "accepted" } | { status: "rejected" | "unconfirmed"; message: string };

/** How a follow-up submission behaves while a turn is active: native in-turn steering, interrupt-and-run force steering, or queue. */
export type FollowUpSteering = "native" | "force" | "none";
