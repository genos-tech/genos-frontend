/** A picture is made only of a type a browser draws; anything else is a file card (MIP-3888). */
import { BlockNoteEditor } from "@blocknote/core";
import { cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fileBlock } from "../components/editors/composer/useChatComposer";
import { createHeadlessNoteSchema } from "../components/editors/headlessNoteSchema";
import {
    LightMessageBody,
    type LightMessageBodyProps,
} from "../components/messageBody/LightMessageBody";
import { MessageAttachments } from "../features/channel/components/MessageAttachments";
import { useAttachmentPreviews } from "../features/tasks/hooks/useAttachmentPreviews";
import { attachmentFromUpload } from "../features/tasks/services/attachmentFromUpload";
import { isPictureType, isUndrawableImage, mayFailToDraw } from "../utils/drawableImage";
import { setMediaAccessToken } from "../utils/mediaAuth";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: null }) }));

const MEDIA = "https://api.example.test/media/chats/c1/inline/";
const file = (name: string, type: string) => new File([new Uint8Array(8)], name, { type });

const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => ({
    ok: true,
    headers: new Headers({ "Content-Length": String(76 * 1024 * 1024) }),
    blob: async () => new Blob([], { type: init?.method === "HEAD" ? "" : "image/png" }),
}));
/** Requests that would bring a file's bytes over. */
const downloads = () => fetchMock.mock.calls.filter(([, init]) => init?.method !== "HEAD");

beforeEach(() => {
    fetchMock.mockClear();
    vi.stubGlobal("fetch", fetchMock);
    setMediaAccessToken("token");
});
afterEach(() => {
    cleanup();
    setMediaAccessToken(null);
    vi.unstubAllGlobals();
});

describe("which types are pictures", () => {
    it.each(["jpeg", "png", "gif", "webp", "avif", "bmp", "svg+xml", "heic", "heif"])(
        "image/%s is",
        (sub) => expect(isPictureType(`image/${sub}`)).toBe(true)
    );
    it.each([
        "image/x-adobe-dng",
        "image/tiff",
        "image/vnd.adobe.photoshop",
        "application/pdf",
        "",
    ])("%s is not", (mime) => expect(isPictureType(mime)).toBe(false));

    it("reads a stored address or a name", () => {
        expect(isUndrawableImage(`${MEDIA}a.dng`)).toBe(true);
        expect(isUndrawableImage(`${MEDIA}a.TIF?x=1#size=10x10`)).toBe(true);
        expect(isUndrawableImage("blob:https://x/uuid", "IMG_1.tiff")).toBe(true);
        expect(isUndrawableImage(`${MEDIA}a.jpg`, "scan.tif")).toBe(false);
        expect(isUndrawableImage("https://media.giphy.test/media/x/giphy.gif")).toBe(false);
        expect(isUndrawableImage("https://picsum.photos/200", "")).toBe(false);
        expect(mayFailToDraw(`${MEDIA}a.heic`)).toBe(true);
        expect(mayFailToDraw(`${MEDIA}a.png`)).toBe(false);
    });

    it("the composer inserts a picture block only for a picture", () => {
        expect(fileBlock(file("a.jpg", "image/jpeg"), "u").type).toBe("image");
        expect(fileBlock(file("a.dng", "image/x-adobe-dng"), "u").type).toBe("file");
        expect(fileBlock(file("a.tif", "image/tiff"), "u").type).toBe("file");
    });

    it("the editor's own paste and drop take the same list", () => {
        const accept = createHeadlessNoteSchema().blockSpecs.image.implementation.meta
            ?.fileBlockAccept as string[];
        expect(accept).toContain("image/png");
        expect(accept).not.toContain("image/*");
        expect(accept).not.toContain("image/tiff");
        // Named here, an iPhone would hand over the HEIC original instead of a JPEG copy.
        expect(accept).not.toContain("image/heic");
        expect(accept).not.toContain("image/heif");
    });
});

describe("a stored picture block the browser cannot draw", () => {
    const block = (url: string, name: string) => ({
        type: "image",
        props: { url, name, showPreview: true, caption: "" },
        children: [],
    });

    const message = (url: string, name: string) => (
        <LightMessageBody
            {...({ content: [block(url, name)] } as never as LightMessageBodyProps)}
        />
    );

    it("is a file card in a message, with its size, and is not fetched", async () => {
        const { container } = render(message(`${MEDIA}a.dng`, "IMG_1.dng"));
        expect(container.querySelector("img")).toBeNull();
        expect(screen.getByText("IMG_1.dng")).toBeTruthy();
        await screen.findByText("76 MB");
        expect(screen.getByRole("button", { name: /download/i })).toBeTruthy();
        expect(downloads()).toEqual([]);
    });

    it("is a file card in an editor, and is not fetched", async () => {
        const resolveFileUrl = vi.fn(async (url: string) => url);
        const editor = BlockNoteEditor.create({
            schema: createHeadlessNoteSchema(),
            resolveFileUrl,
            initialContent: [
                { type: "image", props: { url: `${MEDIA}a.dng`, name: "IMG_1.dng" } },
                { type: "image", props: { url: `${MEDIA}b.png`, name: "b.png" } },
            ],
        });
        const host = document.body.appendChild(document.createElement("div"));
        editor.mount(host);
        try {
            await waitFor(() => expect(host.querySelectorAll("img")).toHaveLength(1));
            expect(host.querySelector(".bn-file-name")?.textContent).toBe("IMG_1.dng");
            await waitFor(() => expect(host.textContent).toContain("76 MB"));
            expect(resolveFileUrl.mock.calls.map(([url]) => url)).toEqual([`${MEDIA}b.png`]);
            expect(downloads()).toEqual([]);
        } finally {
            editor.unmount();
            host.remove();
        }
    });

    it("turns a HEIC that will not draw into the card", async () => {
        const { container } = render(message("https://x.test/a.heic", "a.heic"));
        const img = container.querySelector("img")!;
        fireEvent.error(img);
        await waitFor(() => expect(container.querySelector("img")).toBeNull());
        expect(screen.getByText("a.heic")).toBeTruthy();
    });
});

describe("attachments", () => {
    const attachment = (name: string, mime: string) => ({
        id: name,
        fileUrl: `${MEDIA}${name}`,
        fileName: name,
        mime,
        sizeBytes: 2048,
    });

    it("a chat attachment the browser cannot draw is a chip with no preview and no fetch", () => {
        render(
            <MessageAttachments
                attachments={[attachment("a.dng", "image/x-adobe-dng")] as never}
                messageId="m"
            />
        );
        expect(screen.queryByTestId("message-attachment-preview-a.dng")).toBeNull();
        expect(screen.getByTestId("message-attachment-link-a.dng").textContent).toContain("2 KB");
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("a task attachment is previewed as a picture only when it is one", () => {
        const rows = [
            {
                attachment_id: 1,
                file: "t/a.dng",
                file_url: "/media/t/a.dng",
                name: "a.dng",
                type: "image/x-adobe-dng",
            },
            {
                attachment_id: 2,
                file: "t/b.png",
                file_url: "/media/t/b.png",
                name: "b.png",
                type: "image/png",
            },
        ];
        const { result } = renderHook(() => useAttachmentPreviews(rows as never));
        expect(result.current.get(1)?.kind).toBe("file");
        expect(result.current.get(2)?.kind).toBe("image");
    });

    it("reads the upload's answer, with an address or with the bytes", () => {
        const byAddress = attachmentFromUpload({
            attachment_id: 3,
            attached_file: "https://api.example.test/media/t/a.png",
            file: "t/a.png",
            file_url: "/media/t/a.png",
            name: "a.png",
            attached_type: "image/png",
        } as never);
        expect(byAddress).toMatchObject({ file: "t/a.png", file_url: "/media/t/a.png" });
        const byBytes = attachmentFromUpload({
            attachment_id: 4,
            attached_file: "/media/t/b.png",
            file_base64: "aGk=",
            name: "b.png",
            attached_type: "image/png",
        } as never);
        expect(byBytes).toMatchObject({ file: "/media/t/b.png", file_base64: "aGk=" });
    });
});
