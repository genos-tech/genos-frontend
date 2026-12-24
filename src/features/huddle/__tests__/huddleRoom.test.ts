import { DisconnectReason } from "livekit-client";
import { describe, expect, it } from "vitest";

import { closeReasonOf } from "../huddleRoom";

describe("closeReasonOf", () => {
    // Every code of the installed livekit-client, so an upgrade that adds one is looked at.
    const meaning: Record<keyof typeof DisconnectReason, string> = {
        DUPLICATE_IDENTITY: "moved",
        PARTICIPANT_REMOVED: "removed",
        ROOM_DELETED: "ended",
        ROOM_CLOSED: "ended",
        UNKNOWN_REASON: "lost",
        CLIENT_INITIATED: "lost",
        SERVER_SHUTDOWN: "lost",
        STATE_MISMATCH: "lost",
        JOIN_FAILURE: "lost",
        MIGRATION: "lost",
        SIGNAL_CLOSE: "lost",
        CONNECTION_TIMEOUT: "lost",
        MEDIA_FAILURE: "lost",
        // Telephones and agents: never sent to a huddle.
        USER_UNAVAILABLE: "lost",
        USER_REJECTED: "lost",
        SIP_TRUNK_FAILURE: "lost",
        AGENT_ERROR: "lost",
    };

    it("covers every code there is", () => {
        const codes = Object.keys(DisconnectReason).filter((key) => Number.isNaN(Number(key)));
        expect(Object.keys(meaning).sort()).toEqual(codes.sort());
    });

    it.each(Object.entries(meaning))("%s: %s", (code, expected) => {
        expect(closeReasonOf(DisconnectReason[code as keyof typeof DisconnectReason])).toBe(
            expected
        );
    });

    it("no code at all is a lost connection", () => {
        expect(closeReasonOf(undefined)).toBe("lost");
    });
});
