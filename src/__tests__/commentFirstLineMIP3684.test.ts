import { describe, expect, it } from "vitest";

import { commentFirstLine } from "../components/editors/sub/commentMentions";

// MIP-3684: the line the feed and the unread list show reads as the comment does.

const paragraph = (...content: unknown[]) => [{ type: "paragraph", content, children: [] }];
const text = (value: string) => ({ type: "text", text: value, styles: {} });
const link = (href: string, ...content: unknown[]) => ({ type: "link", href, content });
const group = (groupName: string) => ({
    type: "mentionGroup",
    props: { groupName, groupId: "12", memberCount: "3" },
});

describe("commentFirstLine", () => {
    it("holds a link's text", () => {
        const body = paragraph(
            text("see "),
            link("https://example.com/a", text("https://example.com/a"))
        );
        expect(commentFirstLine(body)).toBe("see https://example.com/a");
    });

    it("holds the whole text of a link styled in parts", () => {
        const body = paragraph(link("https://example.com", text("the "), text("spec")));
        expect(commentFirstLine(body)).toBe("the spec");
    });

    it("holds a group mention's name", () => {
        const body = paragraph(group("design"), text(" please look"));
        expect(commentFirstLine(body)).toBe("@design please look");
    });

    it("takes the first block when it is only a link", () => {
        const body = [
            ...paragraph(link("https://example.com", text("https://example.com"))),
            ...paragraph(text("second line")),
        ];
        expect(commentFirstLine(body)).toBe("https://example.com");
    });

    it("holds a custom emoji as its shortcode", () => {
        const body = paragraph(text("ship it "), {
            type: "customEmoji",
            props: { name: "party", url: "https://example.com/party.png" },
        });
        expect(commentFirstLine(body)).toBe("ship it :party:");
    });

    it("skips a node with nothing readable", () => {
        const body = paragraph(text("a"), group(""), link("https://example.com"), null, 7);
        expect(commentFirstLine(body)).toBe("a");
    });
});
