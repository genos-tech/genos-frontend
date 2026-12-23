/**
 * The "request sent" notice of a group chat or project join request (MIP-3480).
 *
 * genos-sockets files it with an English body and `item_optionals.join_request_sent`
 * `{kind, name}`. The card says it in the reader's language, with the strings and the blocks the
 * web app used when it filed this notice itself. A notice without the marker shows its stored body.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { InboxBubble } from "../features/inbox/components/InboxBubble";
import { I18nContext } from "../i18n/i18nContext";
import { loadLocale } from "../i18n/localeLoaders";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";
import type { Locale, Messages } from "../i18n/types";
import type { InboxItemProps } from "../types/common";

vi.mock("../components/editors/bnChatPreview", () => ({
    BnChatPreview: () => <div data-testid="bn-preview" />,
}));

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
}));

const paragraph = (content: unknown[]) => ({
    type: "paragraph",
    props: { textColor: "default", textAlignment: "left", backgroundColor: "default" },
    content,
    children: [],
});

const words = (before: string, name: string, after: string) => [
    paragraph([
        { text: before, type: "text", styles: {} },
        { text: name, type: "text", styles: { bold: true, textColor: "pink" } },
        { text: after, type: "text", styles: {} },
    ]),
    paragraph([]),
];

const NAME = "Apollo";
/** The body genos-sockets stores, for both kinds. */
const stored = {
    gm: words("Has sent a request to join the GM: ", NAME, "."),
    project: words("Has sent a request to join the project: ", NAME, "."),
};

const item = (over: Partial<InboxItemProps>): InboxItemProps => ({
    itemId: 7,
    itemType: 0,
    itemBody: stored.gm,
    isRead: true,
    requestStatus: "pending",
    tsSent: "2026-12-23T09:00:00Z",
    senderId: null,
    sender: null,
    ...over,
});

const marked = (kind: "gm" | "project") =>
    item({
        itemBody: stored[kind],
        itemOptionals: { join_request_sent: { kind, name: NAME } },
    });

const catalogs = {} as Record<"en" | "ja", Messages>;
beforeAll(async () => {
    catalogs.en = await loadLocale("en");
    catalogs.ja = await loadLocale("ja");
});

const bubble = (inboxItem: InboxItemProps, locale: Locale) => (
    <I18nContext.Provider
        value={{ t: catalogs[locale as "en" | "ja"], locale, setLocale: () => {} }}
    >
        <CssVarsProvider>
            <InboxBubble
                inboxItem={inboxItem}
                myself={{ userId: "u1", teamId: "t1" } as never}
                setMyself={vi.fn()}
                socket={null}
                useCM={{ allChats: [] } as never}
                useTEM={{ teamMemberProfiles: {} } as never}
                useUISM={{} as never}
            />
        </CssVarsProvider>
    </I18nContext.Provider>
);

const body = (container: HTMLElement) =>
    container.querySelector(".gp-message-body") as HTMLElement;

/** What the web app stored when it filed the notice itself, per language and kind. */
const WEB_COPY = [
    ["en", "gm", "You sent a request to join ", "."],
    ["en", "project", "Has sent a request to join the project: ", "."],
    ["ja", "gm", "「", "」への参加をリクエストしました。"],
    ["ja", "project", "「", "」への参加をリクエストしました。"],
] as const;

describe("a marked notice reads as the web app's own notice did", () => {
    it.each(WEB_COPY)("%s, %s", (locale, kind, before, after) => {
        const own = render(bubble(item({ itemBody: words(before, NAME, after) }), locale));
        const expected = body(own.container).innerHTML;
        own.unmount();

        const { container } = render(bubble(marked(kind), locale));

        expect(body(container).innerHTML).toBe(expected);
        expect(body(container).textContent).toBe(`${before}${NAME}${after}`);
        const name = screen.getByText(NAME);
        expect(name.tagName).toBe("STRONG");
        expect(name.parentElement?.getAttribute("data-value")).toBe("pink");
        // No link and no button came with the marker.
        expect(screen.queryByRole("link")).toBeNull();
        expect(screen.queryByText(NAME, { selector: "button *" })).toBeNull();
    });

    it("follows a change of language", () => {
        const view = render(bubble(marked("gm"), "en"));
        view.rerender(bubble(marked("gm"), "ja"));

        expect(body(view.container).textContent).toBe(`「${NAME}」への参加をリクエストしました。`);
    });
});

describe("any other notice shows its stored body", () => {
    it.each([
        ["no optionals", null],
        ["routing ids only", { gm_id: "gm-uuid" }],
        ["another kind", { join_request_sent: { kind: "team", name: NAME } }],
        ["no name", { join_request_sent: { kind: "gm" } }],
        ["not an object", { join_request_sent: true }],
    ])("%s", (_, itemOptionals) => {
        const { container } = render(bubble(item({ itemOptionals }), "ja"));

        expect(body(container).textContent).toBe(`Has sent a request to join the GM: ${NAME}.`);
    });
});

describe("the request sent strings in all seven languages", () => {
    const CATALOGS = { ja, es, fr, zh, ar, hi } as const;
    it.each(Object.keys(CATALOGS) as Array<keyof typeof CATALOGS>)("%s has its own", (locale) => {
        const gm = CATALOGS[locale].chat?.modals?.joinGM;
        const project = CATALOGS[locale].tasks?.modals?.joinProject;
        expect(gm?.joinRequestPrefix).toBeTruthy();
        expect(gm?.joinRequestSuffix).toBeTruthy();
        expect(project?.requestMessagePrefix).toBeTruthy();
        expect(project?.requestMessageSuffix).toBeTruthy();
        expect(gm?.joinRequestPrefix).not.toBe(en.chat.modals.joinGM.joinRequestPrefix);
    });
});
