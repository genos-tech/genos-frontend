import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EmojiPickerInner } from "../components/ui/emoji/EmojiPickerInner";

const seen = vi.hoisted(() => ({ props: [] as Array<{ i18n?: () => Promise<unknown> }> }));
const app = vi.hoisted(() => ({ locale: "en" }));

vi.mock("@emoji-mart/react", () => ({
    default: (props: { i18n?: () => Promise<unknown> }) => {
        seen.props.push(props);
        return null;
    },
}));
vi.mock("../i18n", () => ({
    useTranslation: () => ({
        locale: app.locale,
        t: { common: { editor: { teamEmojiGroup: "Team" } } },
    }),
}));

const pickerProps = (locale: string) => {
    app.locale = locale;
    render(<EmojiPickerInner theme="light" onEmojiSelect={() => {}} />);
    return seen.props[seen.props.length - 1];
};

describe("EmojiPickerInner wording (MIP-2874)", () => {
    beforeEach(() => {
        seen.props.length = 0;
    });
    afterEach(cleanup);

    it("leaves English to emoji-mart's built-in wording", () => {
        expect(pickerProps("en").i18n).toBeUndefined();
    });

    it.each([["ar"], ["es"], ["fr"], ["hi"], ["ja"], ["zh"]])(
        "passes emoji-mart's %s wording",
        async (locale) => {
            const wording = await pickerProps(locale).i18n!();
            const expected = (
                await import(`../../node_modules/@emoji-mart/data/i18n/${locale}.json`)
            ).default;
            expect(wording).toEqual(expected);
        }
    );
});
