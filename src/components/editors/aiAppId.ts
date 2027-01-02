// The fixed id of the "AI app" mention (MIP-4336): no person has it, so an app that predates it
// draws a plain "@AI app" chip, and the server counts it as nobody.
export const AI_APP_MENTION_ID = "00000000-0000-4000-a000-0000000000a1";
/** What the chip stores, whatever the writer's language: every reader without it sees this. */
export const AI_APP_STORED_NAME = "AI app";
