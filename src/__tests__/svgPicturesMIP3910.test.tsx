/**
 * MIP-3910: an SVG is shown from a `data:` address, and a saved picture gets the
 * extension of its type.
 */
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAttachmentPreviews } from "../features/tasks/hooks/useAttachmentPreviews";
import { cameFrom, sourceOf } from "../features/webPart/webPart";
import type { AttachmentFileProps } from "../types/tasks";
import { downloadFile, downloadPicture } from "../utils/downloadUtils";
import {
    clearMediaCache,
    resolveProtectedMediaUrl,
    setMediaAccessToken,
} from "../utils/mediaAuth";

const API = "https://api.genosai.dev";
const MEDIA = `${API}/media/chats/11111111-2222-3333-4444-555555555555/inline`;
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>';

const answer = (body: string, type: string) =>
    vi.fn(async () => ({ ok: true, blob: async () => new Blob([body], { type }) }));

let saved: { href: string; download: string }[];
let blobs: Blob[];

beforeEach(() => {
    vi.stubEnv("VITE_MEDIA_ROOT_DJANGO", `${API}/media`);
    setMediaAccessToken("tok");
    clearMediaCache();
    saved = [];
    blobs = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
        blobs.push(blob as Blob);
        return "blob:made-up";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
        this: HTMLAnchorElement
    ) {
        saved.push({ href: this.href, download: this.download });
    });
});

afterEach(() => {
    setMediaAccessToken(null);
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

describe("the address a file is shown from", () => {
    it("is a data: address for an SVG", async () => {
        vi.stubGlobal("fetch", answer(SVG, "image/svg+xml"));
        const shown = await resolveProtectedMediaUrl(`${MEDIA}/a.svg`);
        expect(shown).toBe(`data:image/svg+xml;base64,${btoa(SVG)}`);
        expect(blobs).toEqual([]);
    });

    it("stays a blob: address for other pictures", async () => {
        vi.stubGlobal("fetch", answer("x", "image/png"));
        expect(await resolveProtectedMediaUrl(`${MEDIA}/a.png`)).toBe("blob:made-up");
    });

    it("is traced back to its real address in the phone app", () => {
        const shown = "data:image/svg+xml;base64,PHN2Zy8+";
        cameFrom(shown, `${MEDIA}/a.svg`);
        expect(sourceOf(shown)).toBe(`${MEDIA}/a.svg`);
    });
});

describe("an SVG attachment at hand", () => {
    const attachment = (more: object) =>
        [
            { attachment_id: 1, name: "a.svg", type: "image/svg+xml", ...more },
        ] as never as AttachmentFileProps[];

    it("is previewed from a data: address when it came as base64", () => {
        const list = attachment({ file_base64: btoa(SVG) });
        const { result } = renderHook(() => useAttachmentPreviews(list));
        expect(result.current.get(1)?.url).toBe(`data:image/svg+xml;base64,${btoa(SVG)}`);
    });

    it("is previewed from a data: address when it was just picked", async () => {
        const list = attachment({ file: new File([SVG], "a.svg", { type: "image/svg+xml" }) });
        const { result } = renderHook(() => useAttachmentPreviews(list));
        await waitFor(() =>
            expect(result.current.get(1)?.url).toBe(`data:image/svg+xml;base64,${btoa(SVG)}`)
        );
        expect(result.current.get(1)?.kind).toBe("image");
        expect(blobs).toEqual([]);
    });
});

describe("saving", () => {
    it.each([
        ["image/svg+xml", "svg"],
        ["image/jpeg", "jpg"],
        ["image/png", "png"],
        ["image/gif", "gif"],
        ["image/webp", "webp"],
    ])("names a %s picture .%s", async (type, extension) => {
        vi.stubGlobal("fetch", answer("x", type));
        await downloadPicture(`${MEDIA}/a`, "stem");
        expect(saved.map((s) => s.download)).toEqual([`stem.${extension}`]);
    });

    it("takes the extension of the address when the type does not say", async () => {
        vi.stubGlobal("fetch", answer("x", "application/octet-stream"));
        await downloadPicture(`${MEDIA}/photo.JPEG#size=4x4`, "stem");
        expect(saved[0].download).toBe("stem.jpg");
    });

    it("takes the extension of the address when the file cannot be fetched", async () => {
        vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
        vi.spyOn(console, "error").mockImplementation(() => {});
        await downloadPicture(`${MEDIA}/draw.svg?w=1`, "stem");
        expect(saved[0].download).toBe("stem.svg");
    });

    it("saves a picture shown from a data: address, without a request", async () => {
        const fetched = vi.fn();
        vi.stubGlobal("fetch", fetched);
        await downloadPicture(`data:image/svg+xml;base64,${btoa(SVG)}`, "stem");
        expect(fetched).not.toHaveBeenCalled();
        expect(saved[0].download).toBe("stem.svg");
        expect(blobs[0].type).toBe("image/svg+xml");
        expect(blobs[0].size).toBe(SVG.length);
    });

    it("saves a file shown from a data: address under its name", async () => {
        await downloadFile(`data:image/svg+xml;base64,${btoa(SVG)}`, "drawing.svg");
        expect(saved).toEqual([{ href: "blob:made-up", download: "drawing.svg" }]);
    });
});
