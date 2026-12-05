// MIP-2889: nothing around emoji-mart may show at its rounded corners.
import { CssVarsProvider } from "@mui/joy/styles";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { FAB_AVOID_ATTR } from "../components/layout/spotlightFabPosition";
import { EmojiPicker } from "../components/ui/emoji/EmojiPicker";
import { EMOJI_PICKER_RADIUS } from "../components/ui/emoji/emojiPickerRadius";

vi.mock("../components/ui/emoji/EmojiPickerInner", () => ({ default: () => <div /> }));

describe("EmojiPicker's frame", () => {
    it.each([false, true])("has the picker's corners and no background (fixed: %s)", (fixed) => {
        const view = render(
            <CssVarsProvider>
                <EmojiPicker
                    setSelectedEmoji={() => {}}
                    setShowEmojiPicker={() => {}}
                    showEmojiPicker={true}
                    useFixedPosition={fixed}
                />
            </CssVarsProvider>
        );
        const frame = document.querySelector<HTMLElement>(`[${FAB_AVOID_ATTR}]`)!;
        expect(frame.style.borderRadius).toBe(EMOJI_PICKER_RADIUS);
        expect(frame.className).not.toMatch(/\bbg-|\brounded/);
        view.unmount();
    });
});
