import type { CaptureOptions } from "posthog-js";

import { analytics, ANALYTICS_EVENTS } from "./analytics";
import { consentCoversProductEvents } from "./consentStorage";

/**
 * Which features get used (MIP-3333): one event after the server confirmed that a person did
 * one of six things. No properties of their own, so no title or text can ride along.
 *
 * On top of what `analytics.capture` already requires (consent, the Settings switch, an account
 * not marked internal), an event is sent only
 *   - when the accepted text names these events (`consentCoversProductEvents`),
 *   - for an account the server has said is not a demo one, and
 *   - outside a team the person is only a guest of.
 *
 * Call these where the request resolves, never on a click or on a socket broadcast.
 */

export type ProductEvent =
    | typeof ANALYTICS_EVENTS.TASK_CREATED
    | typeof ANALYTICS_EVENTS.NOTE_CREATED
    | typeof ANALYTICS_EVENTS.MESSAGE_SENT
    | typeof ANALYTICS_EVENTS.SPOTLIGHT_ASKED
    | typeof ANALYTICS_EVENTS.AGENT_QUESTION_ANSWERED
    | typeof ANALYTICS_EVENTS.AI_APP_CONNECTED;

// Unknown (null) until a profile answer says which: nothing is sent before that.
let demoAccount: boolean | null = null;
let guestTeam = false;

/** What the last profile answer said (`services/privateProfileStore`). */
export const setDemoAccount = (demo: boolean): void => {
    demoAccount = demo;
};

/** Whether the team on screen is another team's, which the person is a guest of. */
export const setGuestTeam = (guest: boolean): void => {
    guestTeam = guest;
};

export const trackProductEvent = (event: ProductEvent, options?: CaptureOptions): void => {
    if (demoAccount !== false || guestTeam || !consentCoversProductEvents()) return;
    analytics.capture(event, undefined, options);
};
