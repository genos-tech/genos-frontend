/** MIP-3505: a "Share it" that fails keeps the prompt open and says so. */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NonMemberMentionSnackbar } from "../components/layout/NonMemberMentionSnackbar";
import { updateNoteRole } from "../features/notes/common/services/updateNoteRole";
import { enFull as en } from "../i18n/locales/en/full";
import { notifyNonMemberMentions } from "../services/nonMemberMentionBus";

vi.mock("../context/authState", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../context/authState")>()),
    useAuth: () => ({ accessToken: "tok", setAccessToken: vi.fn() }),
}));
vi.mock("../features/notes/common/services/updateNoteRole", () => ({
    updateNoteRole: vi.fn(),
}));

const copy = en.common.nonMemberMention;
const FAILED = en.app.snackbar.actionFailed;
const myself = { userId: "u1", teamId: "t1" } as never;
const users = [
    { userId: "a", userName: "Ana" },
    { userId: "b", userName: "Bo" },
];

const mention = (scopeId: string) =>
    act(async () =>
        notifyNonMemberMentions({
            nonMemberMentions: {
                scopeKind: "personal_note",
                scopeId,
                scopeName: "Plan",
                users,
            },
        })
    );
const prompt = async () => {
    render(
        <CssVarsProvider>
            <NonMemberMentionSnackbar myself={myself} socket={null} />
        </CssVarsProvider>
    );
    await mention("5");
};
const share = async () => {
    fireEvent.click(screen.getByRole("button", { name: copy.share }));
    await act(async () => {});
};
const body = (names: string) =>
    screen.queryByText(copy.bodyShare.replace("{names}", names).replace("{scope}", "Plan"));
const sharedWith = () => vi.mocked(updateNoteRole).mock.calls.map((call) => call[3]);
const refuse = (...refused: string[]) =>
    vi.mocked(updateNoteRole).mockImplementation(async (_m, _type, _note, userId) => {
        if (refused.includes(userId)) throw new Error("refused");
        return {} as never;
    });

beforeEach(() => vi.clearAllMocks());

describe("Share it", () => {
    it("stays open and says so when the share fails", async () => {
        refuse("a", "b");
        await prompt();
        await share();

        expect(screen.getByText(FAILED)).toBeTruthy();
        expect(body("Ana, Bo")).toBeTruthy();
        expect(screen.getByRole("button", { name: copy.share })).not.toBeDisabled();
    });

    it("keeps only the people it was not shared with", async () => {
        refuse("b");
        await prompt();
        await share();

        expect(body("Bo")).toBeTruthy();
        vi.mocked(updateNoteRole).mockClear();
        refuse();
        await share();

        expect(sharedWith()).toEqual(["b"]);
        expect(screen.queryByRole("button", { name: copy.share })).toBeNull();
    });

    it("closes when the note is shared with everyone", async () => {
        refuse();
        await prompt();
        await share();

        expect(screen.queryByRole("button", { name: copy.share })).toBeNull();
        expect(screen.queryByText(FAILED)).toBeNull();
    });

    it("starts clean on the next mention", async () => {
        refuse("a", "b");
        await prompt();
        await share();
        await mention("6");

        expect(screen.queryByText(FAILED)).toBeNull();
    });
});
