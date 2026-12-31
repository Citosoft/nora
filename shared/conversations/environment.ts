/**
 * What every install calls its own execution environment. It is stored in the execution database and hashed into checkout
 * IDs, so it never changes; a client of another computer translates it at its boundary instead.
 */
export const LOCAL_ENVIRONMENT_ID = "local";
