/** A message picture nobody resized shows at its own size (MIP-3199). */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CssVarsProvider } from "@mui/joy";
import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MessageBody } from "../components/messageBody/MessageBody";
import { knownImageSize, rememberDrawnImage } from "../utils/imageSize";

vi.mock("../context/authState", async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    useAuth: () => ({ accessToken: null }),
}));

const ctx = {
    myself: { userId: "u1" } as never,
    setMyself: () => {},
    socket: null,
    useCM: {} as never,
    useTEM: { teamMemberProfiles: {} } as never,
    useUISM: {} as never,
};
const image = (props: Record<string, unknown> = {}) => ({
    id: "img-1",
    type: "image" as const,
    props: { url: "https://x.example/a.png#size=48x48", caption: "A long caption", ...props },
});

// The layout itself needs a browser; these pin what the App.css rules select.
const OWN_SIZE =
    '.gp-message-body [data-content-type="image"] ' +
    '.bn-file-block-content-wrapper[style*="fit-content"] img.bn-visual-media';

describe.each([
    ["the light renderer", false],
    ["the full editor", true],
])("%s", (_, forceFullEditor) => {
    const draw = (props?: Record<string, unknown>) =>
        render(
            <CssVarsProvider>
                <MessageBody
                    content={[image(props) as never]}
                    forceFullEditor={forceFullEditor}
                    isSent={false}
                    {...ctx}
                />
            </CssVarsProvider>
        ).container;

    it("marks a picture nobody resized to be drawn at its own size", () => {
        expect(draw().querySelector(OWN_SIZE)).not.toBeNull();
    });

    it("leaves a resized picture at the chosen width", () => {
        const container = draw({ previewWidth: 200 });
        expect(container.querySelector("img.bn-visual-media")).not.toBeNull();
        expect(container.querySelector(OWN_SIZE)).toBeNull();
    });
});

it("has the style rule for that selector", () => {
    const css = readFileSync(resolve(__dirname, "../App.css"), "utf8").replace(/\s+/g, " ");
    expect(css).toContain(`${OWN_SIZE} { width: auto; }`);
});

describe("what a loaded picture is remembered as", () => {
    beforeEach(() => localStorage.clear());

    const loaded = (width: string, drawn: number, natural: number) => {
        const box = document.createElement("div");
        box.className = "bn-file-block-content-wrapper";
        box.style.width = width;
        const img = box.appendChild(document.createElement("img"));
        Object.defineProperties(img, {
            naturalWidth: { value: natural },
            naturalHeight: { value: natural },
            clientWidth: { value: drawn },
            clientHeight: { value: drawn },
        });
        return img;
    };

    it.each([
        ["its own size, shrunk to fit", "fit-content", 284, 600, 600],
        ["the drawn size of an SVG with none of its own", "fit-content", 400, 150, 400],
        ["its own size in a box somebody resized", "200px", 200, 48, 48],
    ])("is %s", (name, width, drawn, natural, kept) => {
        const url = `https://x.example/${name.length}.svg`;
        rememberDrawnImage(url, loaded(width, drawn, natural));
        expect(knownImageSize(url)).toEqual({ width: kept, height: kept });
    });
});
