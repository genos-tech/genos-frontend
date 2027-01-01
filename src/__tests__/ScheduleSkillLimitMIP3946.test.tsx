/**
 * A save refused by a plan's count is worded from the refusal itself (MIP-3946): its own number,
 * and its own sentence when the count is of schedules that run a skill.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render as rtlRender, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SchedulesSection } from "../components/layout/schedules/SchedulesSection";
import { HashMentionDataProvider, type HashMentionData } from "../context/HashMentionDataContext";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";

vi.setConfig({ testTimeout: 30000 });

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
    useOptionalAccessToken: () => "tok",
}));

const get = vi.fn();
const post = vi.fn();
vi.mock("../services/api", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../services/api")>()),
    authApi: () => ({ get, post }),
}));

const mention = (): HashMentionData => ({
    tasks: [],
    notes: [],
    chats: [],
    allChats: [],
    projects: [],
    todoGroups: [],
    myself: { teamId: "t1" } as never,
    refresh: () => {},
});

const LIST = {
    timeZone: "Asia/Tokyo",
    limit: 20,
    jobs: [{ job: "what_you_did", title: "What you did", description: "A recap.", params: {} }],
    schedules: [],
    suggestions: [],
};

const refusal = (data: object) => ({
    response: {
        status: 429,
        data: { error: "Refused.", code: "plan_limit", limit_reached: true, ...data },
    },
});

beforeEach(() => {
    get.mockReset().mockResolvedValue({ data: LIST });
    post.mockReset();
});

const save = async () => {
    rtlRender(
        <CssVarsProvider>
            <HashMentionDataProvider value={mention()}>
                <SchedulesSection teamId="t1" />
            </HashMentionDataProvider>
        </CssVarsProvider>
    );
    const user = userEvent.setup();
    await user.click(
        await screen.findByRole("button", { name: /New schedule|Create your first schedule/ })
    );
    await user.type(screen.getByLabelText("Name"), "Morning");
    await user.click(screen.getByRole("button", { name: "Create schedule" }));
};

describe("a save refused by a plan's count", () => {
    it("names the skill schedules and their number", async () => {
        post.mockRejectedValue(refusal({ category: "skill_schedules", limit: 3, used: 3 }));
        await save();
        expect(
            await screen.findByText(
                "You have reached the limit of 3 schedules that run a skill. Delete one to add another."
            )
        ).toBeTruthy();
    });

    it("keeps the sentence for all schedules, with the refusal's number", async () => {
        post.mockRejectedValue(refusal({ category: "schedules", limit: 10, used: 10 }));
        await save();
        expect(
            await screen.findByText(
                "You have reached the limit of 10 schedules. Delete one to add another."
            )
        ).toBeTruthy();
    });

    it("uses the list's number when the refusal carries none", async () => {
        post.mockRejectedValue(refusal({}));
        await save();
        expect(
            await screen.findByText(
                "You have reached the limit of 20 schedules. Delete one to add another."
            )
        ).toBeTruthy();
    });
});

describe("the sentence about schedules that run a skill", () => {
    it.each(Object.entries({ en, ja, zh, es, fr, hi, ar }))(
        "is written in %s",
        (lang, catalog) => {
            // A locale may omit a key and silently show English: read each raw catalog.
            const sentence = catalog.settings?.schedules?.skillLimitReached ?? "";
            expect(sentence).toContain("{limit}");
            expect(sentence).not.toBe(catalog.settings?.schedules?.limitReached);
            if (lang !== "en") {
                expect(sentence).not.toBe(en.settings.schedules.skillLimitReached);
            }
        }
    );
});
