import { describe, expect, it } from "vitest";

import { v3MessageToLegacyChatPayload } from "../features/chat/adapters/v3MessageToNotification";
import { mediaMessageWords } from "../services/notifications/messageWords";
import type { UserProps } from "../types/admin";
import type { Message } from "../types/channel";

const block = (type: string, url: string, name = "") => ({ type, props: { url, name } });
const line = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
const blank = { type: "paragraph", content: [] };

const words = (body: unknown, bodyText = "", attachments: { mime: string }[] = []) =>
    mediaMessageWords({ body, bodyText, attachments });

describe("what a card says for a message without text (MIP-4204)", () => {
    it("names the one thing that came, and a file by its name", () => {
        expect(words([block("image", "/a/cat.png"), blank])).toBe("Photo");
        expect(words([block("image", "/a/g.GIF?x=1")])).toBe("GIF");
        expect(words([block("video", "/a/v.mp4")])).toBe("Video");
        expect(words([block("file", "/a/my%20plan.pdf")])).toBe("File: my plan.pdf");
    });

    it("says how many of each", () => {
        expect(
            words([block("image", "/1.png"), block("image", "/2.png"), block("video", "/v.mp4")])
        ).toBe("2 photos, Video");
    });

    it("shows the text of a message that has both, not the file's label", () => {
        expect(words([block("image", "/1.png", "1.png"), line("look")], "Image: 1.png")).toBe(
            "look"
        );
    });

    it("reads files that were uploaded after an empty message", () => {
        expect(words([blank], "", [{ mime: "image/jpeg" }])).toBe("Photo");
        expect(words([blank])).toBe("Attachment");
    });

    it("leaves a message that brought nothing as it was", () => {
        expect(words([line("hi")], "hi")).toBeUndefined();
        expect(words([block("image", "")], "")).toBeUndefined();
    });

    it("is what the chat card gets", () => {
        const message = {
            body: [block("image", "/a/cat.png")],
            bodyText: "",
            channelId: "c1",
            channelKind: 2,
            sender: { userId: "u2", userName: "Ben" },
        } as unknown as Message;
        const payload = v3MessageToLegacyChatPayload(message, { userId: "u1" } as UserProps);
        expect(payload.contentText).toBe("Photo");
    });
});
