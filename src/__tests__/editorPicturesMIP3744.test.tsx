/**
 * A picture in an open note or task description is fetched with the session's own token
 * (MIP-3744), and everything that leaves the page still names the file's real address.
 */

import { BlockNoteEditor } from "@blocknote/core";
import { en } from "@blocknote/core/locales";
import { BlockNoteContext, ComponentsContext } from "@blocknote/react";
import { fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GenosFileDownloadButton } from "../components/editors/genos/GenosFileDownloadButton";
import { createHeadlessNoteSchema } from "../components/editors/headlessNoteSchema";
import { ImageZoomModal } from "../components/messageBody/ImageZoomModal";
import { useCollaborativeBlockNote } from "../hooks/common/useCollaborativeBlockNote";
import * as downloads from "../utils/downloadUtils";
import { clearMediaCache, setMediaAccessToken } from "../utils/mediaAuth";

const fakes = vi.hoisted(() => {
    // Read at module load: without the first no live editor is made.
    vi.stubEnv("VITE_COLLAB_URL", "ws://collab.test");
    vi.stubEnv("VITE_MEDIA_ROOT_DJANGO", "https://api.test/media");
    return { passed: [] as { resolveFileUrl: (url: string) => Promise<string> }[] };
});

vi.mock("@hocuspocus/provider", async () => {
    const { Awareness } = await import("y-protocols/awareness");
    return {
        HocuspocusProvider: class {
            document: unknown;
            awareness: unknown;
            authorizedScope = "read-write";
            configuration: Record<string, unknown>;
            connect = vi.fn(() => Promise.resolve());
            destroy = vi.fn();
            on = vi.fn();
            off = vi.fn();
            constructor(configuration: { document: never }) {
                this.document = configuration.document;
                this.awareness = new Awareness(configuration.document);
                this.configuration = {
                    ...configuration,
                    websocketProvider: { disconnect: vi.fn(), destroy: vi.fn() },
                };
            }
        },
    };
});
vi.mock("@blocknote/react", async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    useCreateBlockNote: (options: Record<string, unknown>) => {
        fakes.passed.push(options as (typeof fakes.passed)[number]);
        return undefined;
    },
}));
vi.mock("../db/utils/yjsPersistence", () => ({
    createYjsPersistence: () => ({}),
    destroyYjsPersistence: () => Promise.resolve(),
}));

const PICTURE = "https://api.test/media/notes/1/photo.PNG";

let fetched: { url: string; auth: string | undefined }[] = [];
let made = 0;

const fileUrlResolver = (): ((url: string) => Promise<string>) => {
    renderHook(() =>
        useCollaborativeBlockNote({
            documentName: "task-body:1",
            user: { name: "Editor", color: "#112233" },
            userId: "u-editor",
            myself: { userId: "u-editor" } as never,
            accessToken: "access-token",
            schema: createHeadlessNoteSchema() as never,
            dictionary: en as never,
            initialBody: [],
        })
    );
    return fakes.passed.at(-1)!.resolveFileUrl;
};

beforeEach(() => {
    fakes.passed.length = 0;
    fetched = [];
    vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string, init?: { headers?: Record<string, string> }) => {
            fetched.push({ url: String(url), auth: init?.headers?.Authorization });
            return new Response("picture", { status: 200 });
        })
    );
    URL.createObjectURL = vi.fn(() => `blob:http://localhost/${(made += 1)}`);
    URL.revokeObjectURL = vi.fn();
    setMediaAccessToken("token-1");
});
afterEach(() => {
    setMediaAccessToken(null);
    clearMediaCache();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("a picture in a live editor in a browser", () => {
    it("is fetched with the session's token", async () => {
        const shown = await fileUrlResolver()(PICTURE);

        expect(shown).toMatch(/^blob:/);
        expect(fetched).toEqual([{ url: PICTURE, auth: "Bearer token-1" }]);
    });

    it.each(["clip.mp4", "report.pdf", "drawing.svg"])(
        "leaves %s at its address",
        async (name) => {
            const url = `https://api.test/media/notes/1/${name}`;

            expect(await fileUrlResolver()(url)).toBe(url);
            expect(fetched).toEqual([]);
        }
    );

    it("zooms and downloads by the real address, also after the token is renewed", async () => {
        const shown = await fileUrlResolver()(PICTURE);
        setMediaAccessToken("token-2");
        const download = vi.spyOn(downloads, "downloadFile").mockResolvedValue();

        render(<ImageZoomModal src={shown} onClose={() => {}} />);

        const img = await screen.findByRole("img");
        expect(img.getAttribute("src")).toMatch(/^blob:/);
        expect(img.getAttribute("src")).not.toBe(shown);
        expect(fetched.at(-1)).toEqual({ url: PICTURE, auth: "Bearer token-2" });
        fireEvent.click(screen.getByRole("button", { name: /download/i }));
        await waitFor(() => expect(download).toHaveBeenCalled());
        expect(download.mock.calls[0][0]).toBe(PICTURE);
    });
});

describe("a picture larger than the whole cache", () => {
    it("is still shown", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => ({
                ok: true,
                blob: async () => ({ size: 60 * 1024 * 1024 }),
            }))
        );

        const shown = await fileUrlResolver()(PICTURE);

        expect(shown).toMatch(/^blob:/);
        expect(URL.revokeObjectURL).not.toHaveBeenCalledWith(shown);
    });
});

describe("the toolbar's download button", () => {
    const pressOn = (url: string) => {
        const editor = BlockNoteEditor.create();
        editor.mount(document.body.appendChild(document.createElement("div")));
        editor.replaceBlocks(editor.document, [
            { id: "pic", type: "image", props: { url, name: "holiday.png" } },
            { id: "after", type: "paragraph" },
        ]);
        editor.setTextCursorPosition("pic");
        const Button = ({ label, onClick }: { label?: string; onClick?: () => void }) => (
            <button type="button" onClick={onClick}>
                {label}
            </button>
        );
        render(
            <BlockNoteContext.Provider value={{ editor } as never}>
                <ComponentsContext.Provider value={{ FormattingToolbar: { Button } } as never}>
                    <GenosFileDownloadButton />
                </ComponentsContext.Provider>
            </BlockNoteContext.Provider>
        );
        fireEvent.click(screen.getByRole("button"));
    };

    it("saves our own file from its real address, under its name", () => {
        const download = vi.spyOn(downloads, "downloadFile").mockResolvedValue();

        pressOn(PICTURE);

        expect(download).toHaveBeenCalledWith(PICTURE, "holiday.png");
    });

    it("opens another site's file as before", async () => {
        const open = vi.spyOn(window, "open").mockReturnValue(null);
        const download = vi.spyOn(downloads, "downloadFile").mockResolvedValue();

        pressOn("https://media.example.com/cat.gif");

        await waitFor(() =>
            expect(open).toHaveBeenCalledWith("https://media.example.com/cat.gif")
        );
        expect(download).not.toHaveBeenCalled();
    });
});
