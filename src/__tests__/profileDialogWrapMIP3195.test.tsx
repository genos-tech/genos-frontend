/**
 * MIP-3195: on a phone a profile dialog title broke inside a Japanese word. jsdom has no
 * layout, so this only holds the rule in place; the look is checked by screenshot.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ModalFrame, ModalFrameSize } from "../components/ui/modal/ModalFrame";
import { I18nProvider } from "../i18n";

const titleStyle = (size: ModalFrameSize) => {
    render(
        <CssVarsProvider>
            <I18nProvider>
                <ModalFrame open size={size} title="プロフィール - name" onClose={() => {}} />
            </I18nProvider>
        </CssVarsProvider>
    );
    return getComputedStyle(screen.getByRole("heading"));
};

describe("ModalFrame title line breaks", () => {
    it("does not break inside a word in a profile dialog", () => {
        expect(titleStyle("profile").wordBreak).toBe("keep-all");
    });

    it("leaves other dialogs as they were", () => {
        expect(titleStyle("md").wordBreak).not.toBe("keep-all");
    });
});
