// MIP-2817: the phone's "Open Genos" button keeps clear of the emoji picker.
import { CssVarsProvider } from "@mui/joy/styles";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { FAB_AVOID_ATTR } from "../components/layout/spotlightFabPosition";
import { EmojiPicker } from "../components/ui/emoji/EmojiPicker";

vi.mock("../components/ui/emoji/EmojiPickerInner", () => ({ default: () => <div /> }));

describe("EmojiPicker", () => {
    it.each([false, true])("is marked for the button to avoid (fixed: %s)", (fixed) => {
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
        expect(document.querySelectorAll(`[${FAB_AVOID_ATTR}]`)).toHaveLength(1);
        view.unmount();
    });
});
