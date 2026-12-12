/** A message image holds its box before it loads (MIP-3198). */

import { CssVarsProvider } from "@mui/joy";
import { fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BnChatPreview } from "../components/editors/bnChatPreview";
import { LightMessageBody } from "../components/messageBody/LightMessageBody";
import { derivePreviewMediaKind } from "../features/chat/utils/common";
import {
    holdImageBoxes,
    imageBlockUrls,
    isSizePlaceholder,
    knownImageSize,
    readImageFileSize,
    rememberImageSize,
    sizePlaceholder,
    withImageSize,
} from "../utils/imageSize";

const resolved = vi.hoisted(() => ({ release: (_url: string) => {} }));
vi.mock("../utils/downloadUtils", async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    resolveInsecureFileUrl: () =>
        new Promise<string>((resolve) => {
            resolved.release = resolve;
        }),
}));
vi.mock("../context/authState", async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    useAuth: () => ({ accessToken: null }),
}));

const URL_ = "https://api.example.com/media/chats/c/inline/a.png";
const ctx = {
    myself: { userId: "u1" } as never,
    setMyself: () => {},
    socket: null,
    useCM: {} as never,
    useTEM: { teamMemberProfiles: {} } as never,
    useUISM: {} as never,
};
const image = (url: string) => ({ id: "img-1", type: "image", props: { url, name: "a.png" } });
const decoded = (placeholder: string) => decodeURIComponent(placeholder.split(",")[1]);

afterEach(() => vi.unstubAllGlobals());

describe("image size in the URL", () => {
    it("is written once and read back", () => {
        const url = withImageSize(URL_, { width: 800, height: 600 });
        expect(url).toBe(`${URL_}#size=800x600`);
        expect(knownImageSize(url)).toEqual({ width: 800, height: 600 });
        expect(withImageSize(url, { width: 1, height: 1 })).toBe(url);
    });

    it("is left out when there is none to write", () => {
        expect(withImageSize(URL_, undefined)).toBe(URL_);
        expect(withImageSize(URL_, { width: 0, height: 5 })).toBe(URL_);
        expect(knownImageSize(`${URL_}#size=0x5`)).toBeUndefined();
        expect(knownImageSize(URL_)).toBeUndefined();
    });

    it("comes from the file at upload, and a file that will not decode has none", async () => {
        const png = new File(["x"], "a.png", { type: "image/png" });
        vi.stubGlobal("createImageBitmap", async () => ({ width: 3, height: 4, close() {} }));
        expect(await readImageFileSize(png)).toEqual({ width: 3, height: 4 });
        expect(await readImageFileSize(new File(["x"], "a.pdf"))).toBeUndefined();
        vi.stubGlobal("createImageBitmap", async () => Promise.reject(new Error("bad")));
        expect(await readImageFileSize(png)).toBeUndefined();
    });

    it("does not hide that an uploaded gif is a gif", () => {
        expect(derivePreviewMediaKind([image("https://x.example/a.gif#size=2x2")])).toBe("gif");
    });
});

describe("a bubble's image", () => {
    it("stands as a blank picture of its size until the real one is there", async () => {
        const url = `${URL_}#size=800x600`;
        const { container } = render(<LightMessageBody content={[image(url)]} {...ctx} />);
        const img = container.querySelector("img.bn-visual-media") as HTMLImageElement;
        expect(isSizePlaceholder(img.getAttribute("src")!)).toBe(true);
        expect(decoded(img.getAttribute("src")!)).toContain('width="800" height="600"');
        expect(img.getAttribute("alt")).toBe("a.png");
        // No fixed-height reservation on top of the real box.
        const wrapper = img.parentElement!;
        expect(wrapper.getAttribute("data-media-loaded")).toBe("true");
        resolved.release("blob:one");
        // Not swapped before the blank picture is in: its box would be lost.
        await Promise.resolve();
        expect(isSizePlaceholder(img.getAttribute("src")!)).toBe(true);
        // The blank does not wait to be on screen; the real picture still does.
        expect(img.getAttribute("loading")).toBe("eager");
        fireEvent.load(img);
        expect(img.getAttribute("loading")).toBe("lazy");
        await waitFor(() => expect(img.getAttribute("src")).toBe("blob:one"));
    });

    it("starts again for a new URL of the same size", async () => {
        const first = `${URL_}#size=8x6`;
        const view = render(<LightMessageBody content={[image(first)]} {...ctx} />);
        fireEvent.load(view.container.querySelector("img")!);
        view.rerender(
            <LightMessageBody content={[image(first.replace("a.png", "b.png"))]} {...ctx} />
        );
        fireEvent.load(view.container.querySelector("img")!);
        resolved.release("blob:two");
        await waitFor(() =>
            expect(view.container.querySelector("img")!.getAttribute("src")).toBe("blob:two")
        );
    });

    it("keeps the fixed reservation for a picture that will not load", () => {
        const url = "https://x.example/gone.png#size=8x6";
        const { container } = render(<LightMessageBody content={[image(url)]} {...ctx} />);
        const img = container.querySelector("img")!;
        fireEvent.load(img);
        fireEvent.error(img);
        expect(img.parentElement!.getAttribute("data-media-loaded")).toBe("false");
    });

    it("holds the box of a public image too, whose URL is there at once", () => {
        const url = "https://media.giphy.com/a/giphy.gif#size=480x270";
        const { container } = render(<LightMessageBody content={[image(url)]} {...ctx} />);
        const img = container.querySelector("img.bn-visual-media")!;
        expect(isSizePlaceholder(img.getAttribute("src")!)).toBe(true);
        fireEvent.load(img);
        expect(img.getAttribute("src")).toBe(url);
    });

    it("without a size keeps the fixed reservation, then remembers what it measured", async () => {
        const url = `${URL_}?old`;
        const first = render(<LightMessageBody content={[image(url)]} {...ctx} />);
        expect(first.container.querySelector("img")).toBeNull();
        expect(
            first.container
                .querySelector(".bn-visual-media-wrapper")
                ?.getAttribute("data-media-loaded")
        ).toBe("false");

        resolved.release("blob:old");
        await waitFor(() => expect(first.container.querySelector("img")).not.toBeNull());
        const img = first.container.querySelector("img")!;
        Object.defineProperties(img, {
            naturalWidth: { value: 640 },
            naturalHeight: { value: 480 },
        });
        fireEvent.load(img);
        first.unmount();

        const second = render(<LightMessageBody content={[image(url)]} {...ctx} />);
        const again = second.container.querySelector("img")!;
        expect(decoded(again.getAttribute("src")!)).toContain('width="640" height="480"');
    });
});

describe("the full editor's images", () => {
    it("get the same blank picture, only where it has not set a source", () => {
        const sized = `${URL_}#size=10x20`;
        const root = document.createElement("div");
        root.innerHTML = `
            <div data-id="a"><img class="bn-visual-media" alt="a.png"></div>
            <div data-id="b"><img class="bn-visual-media" src="blob:there"></div>
            <div data-id="c"><img class="bn-visual-media" alt="c.png"></div>`;
        const urls = imageBlockUrls([
            { id: "p", type: "paragraph", children: [{ ...image(sized), id: "a" }] },
            { ...image(sized), id: "b" },
            { ...image(URL_), id: "c" },
        ]);
        holdImageBoxes(root, urls);
        const [a, b, c] = root.querySelectorAll("img");
        expect(isSizePlaceholder(a.getAttribute("src")!)).toBe(true);
        expect(a.getAttribute("alt")).toBe("a.png");
        expect(b.getAttribute("src")).toBe("blob:there");
        expect(c.getAttribute("src")).toBeNull();
    });

    it("has them from the first render of a read-only message", () => {
        const { container } = render(
            <CssVarsProvider>
                <BnChatPreview
                    content={[image(`${URL_}#size=10x20`) as never]}
                    isSent={false}
                    {...ctx}
                />
            </CssVarsProvider>
        );
        const img = container.querySelector("img.bn-visual-media")!;
        expect(isSizePlaceholder(img.getAttribute("src") ?? "")).toBe(true);
    });

    it("keeps a bounded memory, without the URLs", () => {
        for (let i = 0; i < 520; i += 1) rememberImageSize(`https://x.example/${i}.png`, 1, 1);
        expect(knownImageSize("https://x.example/0.png")).toBeUndefined();
        expect(knownImageSize("https://x.example/519.png")).toEqual({ width: 1, height: 1 });
        expect(localStorage.getItem("genos.imageSizes")).not.toContain("x.example");
        expect(sizePlaceholder({ width: 2, height: 3 })).toMatch(/^data:image\/svg\+xml,/);
    });
});
