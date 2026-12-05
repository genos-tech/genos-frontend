/** MIP-2778: an image upload shows that it is running, and a failed one says so. */
import type { ChangeEvent } from "react";
import { act, render, renderHook, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ImageUploading } from "../components/ui/feedback/ImageUploading";
import { useImageUpload } from "../components/ui/feedback/useImageUpload";
import { enFull as en } from "../i18n/locales/en/full";
import { isPending, resetPendingForTests } from "../services/pending/pendingStore";

const toastError = vi.hoisted(() => vi.fn());
vi.mock("../components/ui/feedback/toastStore", () => ({ toast: { error: toastError } }));

const change = () => {
    const target = { files: [new File(["x"], "a.png")], value: "a.png" };
    return { target } as unknown as ChangeEvent<HTMLInputElement>;
};

beforeEach(() => {
    vi.resetAllMocks();
    resetPendingForTests();
});

describe("useImageUpload", () => {
    it("is uploading until the upload ends, and ignores a second pick meanwhile", async () => {
        let finish!: () => void;
        const upload = vi.fn(() => new Promise<void>((r) => (finish = r)));
        const { result } = renderHook(() => useImageUpload(upload));
        const event = change();

        act(() => void result.current.onFileChange(event));
        expect(result.current.uploading).toBe(true);
        expect(isPending()).toBe(true);
        await act(() => result.current.onFileChange(change()));
        expect(upload).toHaveBeenCalledTimes(1);

        await act(async () => finish());
        expect(result.current.uploading).toBe(false);
        expect(isPending()).toBe(false);
        expect(event.target.value).toBe("");
        expect(toastError).not.toHaveBeenCalled();
    });

    it("toasts a failure instead of throwing, and can be tried again", async () => {
        vi.spyOn(console, "warn").mockImplementation(() => {});
        const upload = vi.fn().mockRejectedValue(new Error("500"));
        const { result } = renderHook(() => useImageUpload(upload));

        await act(() => result.current.onFileChange(change()));

        expect(toastError).toHaveBeenCalledWith(en.common.feedback.imageUploadFailed);
        expect(result.current.uploading).toBe(false);
    });
});

describe("ImageUploading", () => {
    it("puts a spinner over the image only while active", () => {
        const view = (active: boolean) => <ImageUploading active={active}>pic</ImageUploading>;
        const { rerender } = render(view(true));
        expect(screen.getByTestId("image-uploading")).toBeTruthy();
        rerender(view(false));
        expect(screen.queryByTestId("image-uploading")).toBeNull();
    });
});
