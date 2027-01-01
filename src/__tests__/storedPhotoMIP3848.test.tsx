/** A HEIC photo is stored as a JPEG, and the editors name it so (MIP-3848). */
import { BlockNoteSchema } from "@blocknote/core";
import { en } from "@blocknote/core/locales";
import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useGenosEditor } from "../components/editors/genos/useGenosEditor";
import { createHeadlessNoteSchema } from "../components/editors/headlessNoteSchema";
import { jpegNameOf } from "../utils/storedPhoto";

const JPEG = "https://api.example.com/media/chats/1/inline/ab12.jpg";

describe("jpegNameOf", () => {
    it("gives a HEIC that the server stored as a JPEG a JPEG's name", () => {
        expect(jpegNameOf("IMG_1.HEIC", JPEG)).toBe("IMG_1.jpg");
        expect(jpegNameOf("a.b.heif", `${JPEG}#size=2x2`)).toBe("a.b.jpg");
    });

    it("leaves every other file its name", () => {
        expect(jpegNameOf("IMG_1.HEIC", "https://api.example.com/media/x.heic")).toBeNull();
        expect(jpegNameOf("IMG_1.jpg", JPEG)).toBeNull();
        expect(jpegNameOf("heic.txt", JPEG)).toBeNull();
    });
});

describe("an editor's own uploads", () => {
    const uploaded = (file: File, url: string) => {
        const { result } = renderHook(() =>
            useGenosEditor({
                surface: "composer",
                schema: BlockNoteSchema.create() as never,
                dictionary: en,
                uploadFile: async () => url,
            })
        );
        return result.current.uploadFile!(file);
    };

    it("show a stored JPEG as a picture with its name", async () => {
        // Some browsers give a HEIC no type, and BlockNote then makes a file block.
        await expect(uploaded(new File(["x"], "IMG_1.HEIC"), JPEG)).resolves.toEqual({
            type: "image",
            props: { url: JPEG, name: "IMG_1.jpg" },
        });
    });

    it("take any other answer as it is", async () => {
        await expect(uploaded(new File(["x"], "a.png"), "https://x/y.png")).resolves.toBe(
            "https://x/y.png"
        );
    });
});

describe("a pasted HEIC", () => {
    // The editors do not take HEIC as a picture by its type, so the block starts as a file.
    it.each(["image/heic", ""])("of type '%s' ends as the stored picture", async (type) => {
        const { result } = renderHook(() =>
            useGenosEditor({
                surface: "composer",
                schema: createHeadlessNoteSchema() as never,
                dictionary: en,
                uploadFile: async () => JPEG,
            })
        );
        const editor = result.current;
        const root = document.body.appendChild(document.createElement("div"));
        editor.mount(root);
        const file = new File(["x"], "IMG_1.HEIC", { type });
        const paste = new Event("paste", { bubbles: true, cancelable: true });
        Object.defineProperty(paste, "clipboardData", {
            value: {
                types: ["Files"],
                files: [file],
                items: [{ kind: "file", type, getAsFile: () => file }],
                getData: () => "",
            },
        });
        editor.domElement!.dispatchEvent(paste);

        await waitFor(() =>
            expect(
                editor.document.map((b) => {
                    const props = b.props as { url?: string; name?: string };
                    return [b.type, props.url, props.name];
                })
            ).toContainEqual(["image", JPEG, "IMG_1.jpg"])
        );
        editor.unmount();
        root.remove();
    });
});
