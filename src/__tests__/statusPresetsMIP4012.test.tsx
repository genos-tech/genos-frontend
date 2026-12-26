/** The ready-made statuses are in the language of the app (MIP-4012). */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { UserProfileStatus } from "../features/admin/components/modals/sub/UserProfileStatus";
import { updateUserProfile } from "../features/admin/services/updateUserProfile";
import { I18nContext } from "../i18n/i18nContext";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";
import type { Messages } from "../i18n/types";
import type { UserProps } from "../types/admin";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "test-token" }) }));
vi.mock("../features/admin/services/updateUserProfile", () => ({ updateUserProfile: vi.fn() }));
vi.mock("../db/repositories/user", () => ({
    UserRepository: vi.fn(() => ({ saveUser: vi.fn().mockResolvedValue(true) })),
}));

const myself: UserProps = {
    teamId: "team-1",
    teamName: "Team One",
    userId: "user-1",
    userName: "Alice",
    userEmail: "alice@example.com",
    tsLastSeen: "",
    tsJoined: "",
    customStatus: "",
    avatarImgPath: "",
    isOfflineForced: "false",
    role: "",
};

const keys = Object.keys(en.admin.status.presets) as (keyof typeof en.admin.status.presets)[];
const ALL = { en, ar, es, fr, hi, ja, zh };

describe("the ready-made statuses", () => {
    it.each(Object.entries(ALL))("are all there, and different, in %s", (language, messages) => {
        const presets = messages.admin?.status?.presets;
        const words = keys.map((key) => presets?.[key] ?? "");
        expect(words.every((word) => word.trim())).toBe(true);
        expect(new Set(words).size).toBe(12);
        // The server keeps 50 characters, the emoji and a space included.
        expect(Math.max(...words.map((word) => word.length))).toBeLessThanOrEqual(47);
        if (language !== "en") {
            expect(keys.filter((key) => presets?.[key] === en.admin.status.presets[key])).toEqual(
                []
            );
        }
    });

    it("are offered in the language of the app, and saved as they are read", async () => {
        vi.mocked(updateUserProfile).mockResolvedValue({ id: "user-1", username: "Alice" });
        const user = userEvent.setup();
        render(
            <I18nContext.Provider
                value={{ t: ja as unknown as Messages, locale: "ja", setLocale: vi.fn() }}
            >
                <CssVarsProvider>
                    <UserProfileStatus
                        myself={myself}
                        selectedEmoji={null}
                        setMyself={vi.fn()}
                        setSelectedEmoji={vi.fn()}
                        setShowEmojiPicker={vi.fn()}
                        isYou
                    />
                </CssVarsProvider>
            </I18nContext.Provider>
        );
        await user.click(screen.getByRole("button", { name: "ステータスを更新" }));
        await user.click(screen.getByRole("button", { name: "ステータスのプリセット" }));
        expect(screen.getAllByRole("menuitem").map((row) => row.textContent)).toEqual([
            "🧠 集中しています",
            "💨 席を外しています",
            "☕ コーヒー休憩中",
            "🥪 昼食中",
            "🌴 休暇中",
            "🚋 移動中（通勤）",
            "🤒 体調不良でお休み",
            "✈️ 出張・旅行中",
            "🏢 出社しています",
            "🏡 在宅勤務",
            "⛔ 不在です",
            "🚫 取り込み中",
        ]);
        await user.click(screen.getByRole("menuitem", { name: "☕ コーヒー休憩中" }));
        await user.click(screen.getByRole("button", { name: "設定" }));
        await waitFor(() =>
            expect(updateUserProfile).toHaveBeenCalledWith(
                expect.objectContaining({ customStatus: "☕ コーヒー休憩中" })
            )
        );
    });
});
