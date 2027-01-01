import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { HighlightedText } from "../features/spotlight/SpotlightResultItem";
import { setTeamEmojiList } from "../services/teamEmojiStore";

describe("a search result with a team emoji (MIP-3980)", () => {
    it("draws the picture, also when the searched word is inside its code", () => {
        setTeamEmojiList([{ name: "done2", url: "/media/done2.png" }] as never);
        const { container } = render(
            <HighlightedText query="done" text="done :done2: at 10:30" />
        );
        expect(container.querySelector("img")).not.toBeNull();
        expect(container.textContent).toBe("done  at 10:30");
    });
});
