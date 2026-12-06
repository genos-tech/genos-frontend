/**
 * Fidelity + routing tests for the light message-body renderer.
 *
 * The fidelity test is the important one: it renders the SAME content
 * through a real read-only BlockNoteView and through `LightMessageBody`,
 * then compares the normalised markup. That is what backs the claim
 * that swapping the renderer doesn't change how a message looks — the
 * light path deliberately mirrors BlockNote's class/attribute structure
 * so every existing stylesheet rule keeps applying, and this test is
 * what stops that mirror from silently drifting.
 */

import { codeBlockOptions } from "@blocknote/code-block";
import {
    BlockNoteSchema,
    createCodeBlockSpec,
    defaultBlockSpecs,
    defaultInlineContentSpecs,
    type PartialBlock,
} from "@blocknote/core";
import { BlockNoteView } from "@blocknote/mantine";
import { useCreateBlockNote } from "@blocknote/react";
import { CssVarsProvider } from "@mui/joy";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { withoutTrailingBlank } from "../components/editors/utils/messageBlocks";
import { canRenderLight } from "../components/messageBody/lightBodySupport";
import { LightMessageBody } from "../components/messageBody/LightMessageBody";
import { UrlLinkModalProvider } from "../hooks/common/UrlLinkModalContext";

// The body renders PR unfurls, which read the access token. Keep the
// rest of AuthContext real so the surrounding module graph is unchanged.
const authState = vi.hoisted(() => ({ accessToken: null as string | null }));
vi.mock("../context/authState", async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    useAuth: () => ({ accessToken: authState.accessToken }),
}));

// Stand in for the real card, which fetches from GitHub and renders
// nothing when the integration isn't connected. What's under test here
// is the wiring — that the body finds PR urls and asks for a card — not
// the card's own behaviour.
vi.mock("../features/integrations/components/LazyPrCard", () => ({
    LazyPrCard: ({ url }: { url: string }) => <div data-testid="pr-card">{url}</div>,
}));

// Media download / URL-resolution seams. `downloadFile` is asserted on
// (file/image-preview clicks call it); `resolveInsecureFileUrl` backs
// `useProtectedMediaSrc`, so returning the URL synchronously lets a
// protected `<img>` render in the test without a real fetch.
const downloadFile = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../utils/downloadUtils", async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    downloadFile,
    resolveInsecureFileUrl: (url: string) => Promise.resolve(url),
}));

// Toggle whether a URL is treated as protected `/media/`. Default false
// (public, resolves synchronously); the protected-URL test flips it on to
// assert the `<img>` waits for resolution.
const mediaAuthState = vi.hoisted(() => ({ protected: false }));
vi.mock("../utils/mediaAuth", async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    isProtectedMediaUrl: () => mediaAuthState.protected,
}));

const ctx = {
    myself: { userId: "u1" } as never,
    setMyself: () => {},
    socket: null,
    useCM: {} as never,
    useTEM: { teamMemberProfiles: {} } as never,
    useUISM: {} as never,
};

const BnReference = ({ content }: { content: PartialBlock[] }) => {
    const { audio: _audio, video: _video, ...remainingBlockSpecs } = defaultBlockSpecs;
    const schema = BlockNoteSchema.create({
        inlineContentSpecs: { ...defaultInlineContentSpecs },
        blockSpecs: { ...remainingBlockSpecs, codeBlock: createCodeBlockSpec(codeBlockOptions) },
    });
    const editor = useCreateBlockNote({ schema, initialContent: withoutTrailingBlank(content) });
    return (
        <BlockNoteView
            editable={false}
            editor={editor}
            filePanel={false}
            formattingToolbar={false}
            linkToolbar={false}
            sideMenu={false}
            slashMenu={false}
            tableHandles={false}
        />
    );
};

/** Strip everything that legitimately differs between the two paths:
 *  per-render block UUIDs, ProseMirror's editor-root classes/attrs, and
 *  whitespace. What's left is the structure that CSS actually targets. */
function normalize(root: Element | null): string {
    if (!root) return "";
    const clone = root.cloneNode(true) as Element;
    clone.querySelectorAll("[data-id]").forEach((el) => el.removeAttribute("data-id"));
    // ProseMirror marks its own editable plumbing; the light path has none.
    clone.querySelectorAll("[data-editable]").forEach((el) => el.removeAttribute("data-editable"));
    // Attribute ORDER is an artifact of how each renderer sets props and
    // has no effect on styling, so sort it away rather than contort the
    // source to match ProseMirror's ordering.
    clone.querySelectorAll("*").forEach((el) => {
        const attrs = Array.from(el.attributes)
            .map((a) => ({ name: a.name, value: a.value }))
            .sort((a, b) => a.name.localeCompare(b.name));
        attrs.forEach((a) => el.removeAttribute(a.name));
        attrs.forEach((a) => el.setAttribute(a.name, a.value));
    });
    return clone.innerHTML.replace(/\s+/g, " ").replace(/> </g, "><").trim();
}

const bodyOf = (container: HTMLElement) => normalize(container.querySelector(".bn-block-group"));

const cases: Array<{ name: string; content: PartialBlock[] }> = [
    {
        name: "plain paragraph",
        content: [
            { type: "paragraph", content: [{ type: "text", text: "Hello world", styles: {} }] },
            { type: "paragraph", content: [] },
        ],
    },
    {
        name: "text styles",
        content: [
            {
                type: "paragraph",
                content: [
                    { type: "text", text: "b", styles: { bold: true } },
                    { type: "text", text: "i", styles: { italic: true } },
                    { type: "text", text: "u", styles: { underline: true } },
                    { type: "text", text: "s", styles: { strike: true } },
                    { type: "text", text: "c", styles: { code: true } },
                ],
            },
            { type: "paragraph", content: [] },
        ],
    },
    {
        name: "coloured text",
        content: [
            {
                type: "paragraph",
                content: [
                    { type: "text", text: "red", styles: { textColor: "red" } },
                    { type: "text", text: "bg", styles: { backgroundColor: "blue" } },
                ],
            },
            { type: "paragraph", content: [] },
        ],
    },
    {
        name: "headings",
        content: [
            {
                type: "heading",
                props: { level: 1 },
                content: [{ type: "text", text: "H1", styles: {} }],
            },
            {
                type: "heading",
                props: { level: 3 },
                content: [{ type: "text", text: "H3", styles: {} }],
            },
            { type: "paragraph", content: [] },
        ],
    },
    {
        // The `<blockquote>` element is the whole styling contract here:
        // `@blocknote/core`'s only quote rule is
        // `[data-content-type=quote] blockquote`, so emitting the usual
        // `<p>` left a quoted message painted like the paragraph above it.
        name: "quote",
        content: [
            { type: "paragraph", content: [{ type: "text", text: "before", styles: {} }] },
            { type: "quote", content: [{ type: "text", text: "quoted", styles: {} }] },
            { type: "paragraph", content: [] },
        ],
    },
    {
        name: "lists",
        content: [
            { type: "bulletListItem", content: [{ type: "text", text: "a", styles: {} }] },
            { type: "numberedListItem", content: [{ type: "text", text: "b", styles: {} }] },
            {
                type: "checkListItem",
                props: { checked: true },
                content: [{ type: "text", text: "c", styles: {} }],
            },
            { type: "paragraph", content: [] },
        ],
    },
    {
        name: "numbered list that continues",
        content: [
            { type: "numberedListItem", content: [{ type: "text", text: "one", styles: {} }] },
            { type: "numberedListItem", content: [{ type: "text", text: "two", styles: {} }] },
            { type: "numberedListItem", content: [{ type: "text", text: "three", styles: {} }] },
            { type: "paragraph", content: [] },
        ],
    },
    {
        name: "numbered list with a start",
        content: [
            {
                type: "numberedListItem",
                props: { start: 5 },
                content: [{ type: "text", text: "five", styles: {} }],
            },
            { type: "numberedListItem", content: [{ type: "text", text: "six", styles: {} }] },
            { type: "paragraph", content: [] },
        ],
    },
    {
        name: "numbered lists separated by a paragraph restart",
        content: [
            { type: "numberedListItem", content: [{ type: "text", text: "a", styles: {} }] },
            { type: "numberedListItem", content: [{ type: "text", text: "b", styles: {} }] },
            { type: "paragraph", content: [{ type: "text", text: "break", styles: {} }] },
            { type: "numberedListItem", content: [{ type: "text", text: "c", styles: {} }] },
            { type: "numberedListItem", content: [{ type: "text", text: "d", styles: {} }] },
            { type: "paragraph", content: [] },
        ],
    },
    {
        name: "numbered list nested in numbered list and a bullet between",
        content: [
            {
                type: "numberedListItem",
                content: [{ type: "text", text: "parent", styles: {} }],
                children: [
                    {
                        type: "numberedListItem",
                        content: [{ type: "text", text: "x", styles: {} }],
                    },
                    {
                        type: "numberedListItem",
                        content: [{ type: "text", text: "y", styles: {} }],
                    },
                    {
                        type: "bulletListItem",
                        content: [{ type: "text", text: "dot", styles: {} }],
                    },
                    {
                        type: "numberedListItem",
                        content: [{ type: "text", text: "z", styles: {} }],
                    },
                ],
            },
            { type: "numberedListItem", content: [{ type: "text", text: "next", styles: {} }] },
            { type: "paragraph", content: [] },
        ],
    },
    {
        name: "nested list",
        content: [
            {
                type: "bulletListItem",
                content: [{ type: "text", text: "parent", styles: {} }],
                children: [
                    {
                        type: "bulletListItem",
                        content: [{ type: "text", text: "child", styles: {} }],
                    },
                ],
            },
            { type: "paragraph", content: [] },
        ],
    },
    {
        name: "empty paragraph between text",
        content: [
            { type: "paragraph", content: [{ type: "text", text: "one", styles: {} }] },
            { type: "paragraph", content: [] },
            { type: "paragraph", content: [{ type: "text", text: "two", styles: {} }] },
            { type: "paragraph", content: [] },
        ],
    },
    {
        name: "text alignment",
        content: [
            {
                type: "paragraph",
                props: { textAlignment: "center" },
                content: [{ type: "text", text: "mid", styles: {} }],
            },
            { type: "paragraph", content: [] },
        ],
    },
];

describe("LightMessageBody fidelity vs BlockNote", () => {
    for (const c of cases) {
        it(`matches BlockNote markup: ${c.name}`, () => {
            const reference = render(<BnReference content={c.content} />);
            const expected = bodyOf(reference.container);
            reference.unmount();

            const light = render(<LightMessageBody content={c.content} {...ctx} />);
            const actual = bodyOf(light.container);

            expect(actual).toBe(expected);
        });
    }

    // MIP-1039: only a BLANK trailing block is the stored "end of message"
    // line. A message typed since BlockNote 0.57 can end with a real line, and
    // dropping the last block unconditionally hid it.
    it("drops a blank trailing block, like BnChatPreview does", () => {
        const content = [
            { type: "paragraph", content: [{ type: "text", text: "kept", styles: {} }] },
            { type: "paragraph", content: [] },
        ];
        const { container } = render(<LightMessageBody content={content} {...ctx} />);
        expect(container.textContent).toContain("kept");
        expect(container.querySelectorAll(".bn-block-outer")).toHaveLength(1);
    });

    it("keeps a last line that has text (a body with no trailing blank)", () => {
        const content = [
            { type: "paragraph", content: [{ type: "text", text: "first", styles: {} }] },
            { type: "paragraph", content: [{ type: "text", text: "second", styles: {} }] },
        ];
        const { container } = render(<LightMessageBody content={content} {...ctx} />);
        expect(container.textContent).toContain("first");
        expect(container.textContent).toContain("second");
    });
});

describe("inline content stays valid inside <p>", () => {
    // jsdom does NOT enforce HTML nesting rules, so a `<div>`/`<p>` inside
    // the block's `<p class="bn-inline-content">` renders happily in tests
    // and only shows up as a React console error in a real browser —
    // which is exactly how it shipped once. Assert on the structure
    // instead of trusting the renderer.
    const BLOCK_LEVEL = "p, div, h1, h2, h3, ul, ol, li, section, article, blockquote";

    const expectNoBlockLevelInside = (container: HTMLElement) => {
        const offenders: string[] = [];
        container.querySelectorAll("p.bn-inline-content").forEach((p) => {
            p.querySelectorAll(BLOCK_LEVEL).forEach((el) => {
                offenders.push(`${el.tagName.toLowerCase()}.${el.className || "(no class)"}`);
            });
        });
        expect(offenders).toEqual([]);
    };

    it("renders a user mention with only inline elements", () => {
        const content = [
            {
                type: "paragraph",
                content: [
                    { type: "text", text: "hi ", styles: {} },
                    { type: "mention", props: { userId: "u2", userName: "Ada" } },
                ],
            },
            { type: "paragraph", content: [] },
        ];
        const { container } = render(<LightMessageBody content={content} {...ctx} />);
        expect(container.textContent).toContain("@Ada");
        expectNoBlockLevelInside(container);
    });

    it("renders a group mention with only inline elements", () => {
        const content = [
            {
                type: "paragraph",
                content: [
                    {
                        type: "mentionGroup",
                        props: { groupId: "3", groupName: "devs", memberCount: "4" },
                    },
                ],
            },
            { type: "paragraph", content: [] },
        ];
        const { container } = render(<LightMessageBody content={content} {...ctx} />);
        expect(container.textContent).toContain("@devs");
        expectNoBlockLevelInside(container);
    });

    // The enlarged-emoji rendering is a CSS class on the body's own
    // wrapper (see emojiOnlyBody.test.ts for what counts as emoji-only);
    // these pin the wiring — that the class lands on an element, and only
    // for the right messages.
    it("marks an emoji-only message for enlarged rendering", () => {
        const content = [
            { type: "paragraph", content: [{ type: "text", text: "🎉 🎉", styles: {} }] },
            { type: "paragraph", content: [] },
        ];
        const { container } = render(<LightMessageBody content={content} {...ctx} />);
        expect(container.querySelector(".bn-emoji-only-body")).not.toBeNull();
    });

    it("leaves a message with text alongside the emoji at normal size", () => {
        const content = [
            { type: "paragraph", content: [{ type: "text", text: "nice 🎉", styles: {} }] },
            { type: "paragraph", content: [] },
        ];
        const { container } = render(<LightMessageBody content={content} {...ctx} />);
        expect(container.querySelector(".bn-emoji-only-body")).toBeNull();
    });

    it("renders a custom emoji with only inline elements", () => {
        const content = [
            {
                type: "paragraph",
                content: [
                    {
                        type: "customEmoji",
                        props: { name: "party", url: "https://example.com/p.png" },
                    },
                ],
            },
            { type: "paragraph", content: [] },
        ];
        const { container } = render(<LightMessageBody content={content} {...ctx} />);
        expectNoBlockLevelInside(container);
    });

    it("renders a link with only inline elements", () => {
        const content = [
            {
                type: "paragraph",
                content: [
                    {
                        type: "link",
                        href: "https://example.com",
                        content: [{ type: "text", text: "site", styles: { bold: true } }],
                    },
                ],
            },
            { type: "paragraph", content: [] },
        ];
        const { container } = render(<LightMessageBody content={content} {...ctx} />);
        expectNoBlockLevelInside(container);
    });
});

describe("link and PR-unfurl behaviour carries over from BnChatPreview", () => {
    // Both of these are things the BlockNote path did that the light path
    // must keep doing — a message with a link, or with a PR URL sitting in
    // plain text, still qualifies for the light path, so losing them would
    // be a silent regression for a whole class of ordinary messages.
    afterEach(() => {
        authState.accessToken = null;
    });

    const linkContent = [
        {
            type: "paragraph",
            content: [
                {
                    type: "link",
                    href: "https://example.com/page",
                    content: [{ type: "text", text: "click me", styles: {} }],
                },
            ],
        },
        { type: "paragraph", content: [] },
    ];

    it("routes anchor clicks through the URL-link modal instead of navigating", async () => {
        const openModalByHref = vi.fn(() => "opened" as const);
        const user = userEvent.setup();

        render(
            <UrlLinkModalProvider value={{ openModalByHref }}>
                <LightMessageBody content={linkContent} {...ctx} />
            </UrlLinkModalProvider>
        );

        await user.click(screen.getByText("click me"));
        expect(openModalByHref).toHaveBeenCalledWith("https://example.com/page");
    });

    it("still renders the anchor when no modal provider is mounted", () => {
        const { container } = render(<LightMessageBody content={linkContent} {...ctx} />);
        const anchor = container.querySelector("a");
        expect(anchor?.getAttribute("href")).toBe("https://example.com/page");
    });

    it("unfurls a GitHub PR url found in plain text", () => {
        authState.accessToken = "token";
        const content = [
            {
                type: "paragraph",
                content: [
                    {
                        type: "text",
                        text: "see https://github.com/acme/repo/pull/42 please",
                        styles: {},
                    },
                ],
            },
            { type: "paragraph", content: [] },
        ];
        // The message itself must still qualify for the light path —
        // otherwise this would silently be testing the fallback.
        expect(canRenderLight(content)).toBe(true);

        render(
            <CssVarsProvider>
                <LightMessageBody content={content} {...ctx} />
            </CssVarsProvider>
        );
        expect(screen.getByTestId("pr-card").textContent).toBe(
            "https://github.com/acme/repo/pull/42"
        );
    });

    it("renders no unfurl when there is no PR url", () => {
        authState.accessToken = "token";
        render(
            <CssVarsProvider>
                <LightMessageBody content={linkContent} {...ctx} />
            </CssVarsProvider>
        );
        expect(screen.queryByTestId("pr-card")).toBeNull();
    });

    it("renders no unfurl when signed out", () => {
        authState.accessToken = null;
        const content = [
            {
                type: "paragraph",
                content: [
                    {
                        type: "text",
                        text: "https://github.com/acme/repo/pull/42",
                        styles: {},
                    },
                ],
            },
            { type: "paragraph", content: [] },
        ];
        render(
            <CssVarsProvider>
                <LightMessageBody content={content} {...ctx} />
            </CssVarsProvider>
        );
        expect(screen.queryByTestId("pr-card")).toBeNull();
    });
});

describe("media blocks render as BlockNote-shaped plain DOM", () => {
    const wrap = (block: Record<string, unknown>) => [block, { type: "paragraph", content: [] }];

    afterEach(() => {
        downloadFile.mockClear();
        mediaAuthState.protected = false;
    });

    it("renders an image with the BlockNote wrapper structure", () => {
        const content = wrap({
            type: "image",
            props: { url: "https://cdn.example.com/pic.png", name: "pic.png" },
        });
        const { container } = render(<LightMessageBody content={content} {...ctx} />);

        const blockContent = container.querySelector(
            '.bn-block-content[data-content-type="image"]'
        );
        expect(blockContent).not.toBeNull();
        // BlockNote stamps a bare `data-file-block` on every media block.
        expect(blockContent?.hasAttribute("data-file-block")).toBe(true);

        const img = container.querySelector(
            ".bn-file-block-content-wrapper > .bn-visual-media-wrapper > img.bn-visual-media"
        ) as HTMLImageElement | null;
        expect(img).not.toBeNull();
        expect(img?.getAttribute("src")).toBe("https://cdn.example.com/pic.png");
        expect(img?.getAttribute("alt")).toBe("pic.png");
        expect(img?.getAttribute("draggable")).toBe("false");
    });

    it("opens the zoom modal when an image is clicked", async () => {
        const user = userEvent.setup();
        const content = wrap({
            type: "image",
            props: { url: "https://cdn.example.com/pic.png", name: "pic.png" },
        });
        render(
            <CssVarsProvider>
                <LightMessageBody content={content} {...ctx} />
            </CssVarsProvider>
        );

        // No dialog until the image is clicked.
        expect(screen.queryByRole("dialog")).toBeNull();
        const img = document.querySelector("img.bn-visual-media") as HTMLImageElement;
        await user.click(img);
        expect(screen.getByRole("dialog")).not.toBeNull();
    });

    it("reserves vertical space until the image decodes", () => {
        const content = wrap({
            type: "image",
            props: { url: "https://cdn.example.com/pic.png", name: "pic.png" },
        });
        const { container } = render(<LightMessageBody content={content} {...ctx} />);

        const wrapper = container.querySelector(".bn-visual-media-wrapper");
        // The reservation CSS keys off `data-media-loaded="false"`; the
        // attribute flips to "true" only after the image fires `load`.
        expect(wrapper?.getAttribute("data-media-loaded")).toBe("false");

        const img = container.querySelector("img.bn-visual-media") as HTMLImageElement;
        fireEvent.load(img);
        expect(wrapper?.getAttribute("data-media-loaded")).toBe("true");
    });

    it("renders an image caption inside the content wrapper", () => {
        const content = wrap({
            type: "image",
            props: { url: "https://cdn.example.com/pic.png", name: "pic.png", caption: "a cat" },
        });
        const { container } = render(<LightMessageBody content={content} {...ctx} />);
        // BlockNote appends the caption to `.bn-file-block-content-wrapper`
        // (not as a sibling) — the `[data-file-block] .bn-file-caption` rule
        // depends on that nesting.
        const caption = container.querySelector(
            ".bn-file-block-content-wrapper > p.bn-file-caption"
        );
        expect(caption?.textContent).toBe("a cat");
    });

    it("renders an image with preview disabled as a file chip", () => {
        const content = wrap({
            type: "image",
            props: {
                url: "https://cdn.example.com/pic.png",
                name: "pic.png",
                showPreview: false,
            },
        });
        const { container } = render(<LightMessageBody content={content} {...ctx} />);
        expect(container.querySelector("img.bn-visual-media")).toBeNull();
        expect(
            container.querySelector(".bn-file-name-with-icon p.bn-file-name")?.textContent
        ).toBe("pic.png");
    });

    it("does not render a protected image until its URL resolves", async () => {
        mediaAuthState.protected = true;
        const content = wrap({
            type: "image",
            props: { url: "http://localhost:8890/media/chat/secret.png", name: "secret.png" },
        });
        const { container } = render(<LightMessageBody content={content} {...ctx} />);

        // The mocked `resolveInsecureFileUrl` resolves on a microtask, so the
        // very first render has no `<img>` (this is what stops the browser
        // firing a 401'ing request); it appears once resolution completes.
        expect(container.querySelector("img.bn-visual-media")).toBeNull();
        await waitFor(() => {
            expect(container.querySelector("img.bn-visual-media")).not.toBeNull();
        });
    });

    it("renders a file block with icon + name and downloads on click", async () => {
        const user = userEvent.setup();
        const content = wrap({
            type: "file",
            props: { url: "https://cdn.example.com/report.pdf", name: "report.pdf" },
        });
        const { container } = render(<LightMessageBody content={content} {...ctx} />);

        const blockContent = container.querySelector(
            '.bn-block-content[data-content-type="file"]'
        );
        expect(blockContent?.hasAttribute("data-file-block")).toBe(true);
        expect(
            container.querySelector(".bn-file-name-with-icon .bn-file-icon svg")
        ).not.toBeNull();
        expect(container.querySelector("p.bn-file-name")?.textContent).toBe("report.pdf");

        await user.click(container.querySelector(".bn-file-name-with-icon") as HTMLElement);
        expect(downloadFile).toHaveBeenCalledWith(
            "https://cdn.example.com/report.pdf",
            "report.pdf"
        );
    });
});

describe("hash mentions render as inline styled text", () => {
    // Every hash chip lives inside the block's `<p class="bn-inline-content">`
    // and must be inline-valid there, same as the `@` mention chips.
    const BLOCK_LEVEL = "p, div, h1, h2, h3, ul, ol, li, section, article, blockquote";
    const expectNoBlockLevelInside = (container: HTMLElement) => {
        const offenders: string[] = [];
        container.querySelectorAll("p.bn-inline-content").forEach((p) => {
            p.querySelectorAll(BLOCK_LEVEL).forEach((el) => {
                offenders.push(`${el.tagName.toLowerCase()}.${el.className || "(no class)"}`);
            });
        });
        expect(offenders).toEqual([]);
    };

    const para = (inline: Record<string, unknown>) => [
        { type: "paragraph", content: [inline] },
        { type: "paragraph", content: [] },
    ];

    const clickHashAndExpectHref = async (
        inline: Record<string, unknown>,
        expectedText: string,
        expectedHref: string
    ) => {
        const openModalByHref = vi.fn(() => "opened" as const);
        const user = userEvent.setup();
        const { container } = render(
            <UrlLinkModalProvider value={{ openModalByHref }}>
                <LightMessageBody content={para(inline)} {...ctx} />
            </UrlLinkModalProvider>
        );
        expect(container.textContent).toContain(expectedText);
        expectNoBlockLevelInside(container);
        await user.click(screen.getByText(expectedText));
        expect(openModalByHref).toHaveBeenCalledWith(expectedHref);
    };

    it("renders a #task chip, inline-valid, that opens the task href", async () => {
        await clickHashAndExpectHref(
            {
                type: "hashTask",
                props: { projectId: "7", taskId: "12", displayId: "PRJ-12", title: "Ship it" },
            },
            "#PRJ-12 · Ship it",
            "/workspace/tasks/project/7/task/12"
        );
    });

    it("wraps the #task chip in a bare <span> tooltip anchor", () => {
        const content = para({
            type: "hashTask",
            props: { projectId: "7", taskId: "12", displayId: "PRJ-12", title: "Ship it" },
        });
        const { container } = render(<LightMessageBody content={content} {...ctx} />);
        // Joy's Tooltip clones its child, so the chip is anchored on a plain
        // <span> (never on the styled Box directly). The hovercard itself
        // mounts lazily on hover, so it never renders here.
        const span = container.querySelector("p.bn-inline-content > span");
        expect(span).not.toBeNull();
        expect(span?.textContent).toBe("#PRJ-12 · Ship it");
    });

    it("a compact #task chip shows its id alone (MIP-739)", () => {
        const content = para({
            type: "hashTask",
            props: {
                projectId: "7",
                taskId: "12",
                displayId: "PRJ-12",
                title: "Ship it",
                labelMode: "id",
            },
        });
        const { container } = render(<LightMessageBody content={content} {...ctx} />);
        expect(container.querySelector("p.bn-inline-content > span")?.textContent).toBe("#PRJ-12");
    });

    it("renders a #note chip that opens the note href", async () => {
        await clickHashAndExpectHref(
            { type: "hashNote", props: { noteKind: "my", noteId: "9", title: "Ideas" } },
            "#Ideas",
            "/workspace/notes/my/9"
        );
    });

    it("renders a #chat chip that opens the gm-chat href", async () => {
        await clickHashAndExpectHref(
            { type: "hashChat", props: { chatId: "3", chatName: "General" } },
            "#General",
            "/workspace/chat/gm/3"
        );
    });

    it("renders a #project chip that opens the project href", async () => {
        await clickHashAndExpectHref(
            { type: "hashProject", props: { projectId: "5", projectName: "Apollo" } },
            "#Apollo",
            "/workspace/tasks/project/5"
        );
    });
});

describe("canRenderLight routing", () => {
    const wrap = (blocks: Record<string, unknown>[]) => [
        ...blocks,
        { type: "paragraph", content: [] },
    ];

    it("accepts plain and styled text", () => {
        expect(
            canRenderLight(
                wrap([
                    {
                        type: "paragraph",
                        content: [{ type: "text", text: "x", styles: { bold: true } }],
                    },
                ])
            )
        ).toBe(true);
    });

    it("sends math and diagram blocks and inline math to the full editor (MIP-1019)", () => {
        // The light path has no renderer for them (KaTeX, Mermaid), so a body with
        // one must keep going through BlockNote, which does.
        const run = [{ type: "text", text: "x", styles: {} }];
        for (const block of [
            { type: "mathBlock", props: {}, content: run },
            { type: "diagram", props: {}, content: run },
            { type: "paragraph", content: [{ type: "math", props: {}, content: "E=mc^2" }] },
        ]) {
            expect(canRenderLight(wrap([block])), block.type).toBe(false);
        }
    });

    it("accepts mention / mentionGroup / customEmoji", () => {
        for (const type of ["mention", "mentionGroup", "customEmoji"]) {
            expect(
                canRenderLight(wrap([{ type: "paragraph", content: [{ type, props: {} }] }]))
            ).toBe(true);
        }
    });

    it("accepts image and file blocks", () => {
        for (const type of ["image", "file"]) {
            expect(canRenderLight(wrap([{ type, props: {} }]))).toBe(true);
        }
    });

    it("rejects video, audio, code and tables", () => {
        // `video`/`audio` are stripped from the schema so never reach a
        // saved body; `codeBlock` (Shiki-highlighted) and `table` stay on
        // the editor path deliberately.
        for (const type of ["video", "audio", "codeBlock", "table"]) {
            expect(canRenderLight(wrap([{ type, props: {} }]))).toBe(false);
        }
    });

    it("accepts all four hash-mention types", () => {
        for (const type of ["hashTask", "hashNote", "hashChat", "hashProject"]) {
            expect(
                canRenderLight(wrap([{ type: "paragraph", content: [{ type, props: {} }] }]))
            ).toBe(true);
        }
    });

    it("falls back when media is mixed with an unsupported block", () => {
        // A body mixing a (supported) image with a (still editor-only) code
        // block must route to the editor whole — the light path can't paint
        // the code block, so painting only the image would drop content.
        expect(
            canRenderLight(
                wrap([
                    { type: "image", props: {} },
                    { type: "codeBlock", props: {} },
                ])
            )
        ).toBe(false);
    });

    it("rejects an unknown style key so nothing renders unstyled", () => {
        expect(
            canRenderLight(
                wrap([
                    {
                        type: "paragraph",
                        content: [{ type: "text", text: "x", styles: { somethingNew: true } }],
                    },
                ])
            )
        ).toBe(false);
    });

    it("ignores a style key that is present but falsy", () => {
        expect(
            canRenderLight(
                wrap([
                    {
                        type: "paragraph",
                        content: [{ type: "text", text: "x", styles: { somethingNew: false } }],
                    },
                ])
            )
        ).toBe(true);
    });

    it("rejects nested unsupported children", () => {
        expect(
            canRenderLight(
                wrap([
                    {
                        type: "bulletListItem",
                        content: [],
                        children: [{ type: "codeBlock", props: {} }],
                    },
                ])
            )
        ).toBe(false);
    });

    it("rejects a non-array body", () => {
        expect(canRenderLight(undefined)).toBe(false);
        expect(canRenderLight({} as never)).toBe(false);
    });
});
