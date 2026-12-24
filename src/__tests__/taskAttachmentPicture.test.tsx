/** The pictures attached to a task are private: they load with the session, not as a plain image. */
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ImageZoomModal } from "../components/messageBody/ImageZoomModal";
import { AttachmentPicture } from "../features/tasks/components/contents/base/sub/AttachmentPicture";
import { setMediaAccessToken } from "../utils/mediaAuth";

const API = "https://api.example.test";
const PICTURE = `${API}/media/task_attachments/7/shot.png`;
const fetched = vi.fn();

beforeEach(() => {
    vi.stubEnv("VITE_MEDIA_ROOT_DJANGO", `${API}/media`);
    fetched.mockReset().mockResolvedValue({ ok: true, blob: async () => new Blob(["x"]) });
    vi.stubGlobal("fetch", fetched);
    URL.createObjectURL = vi.fn(() => "blob:picture");
    URL.revokeObjectURL = vi.fn();
    setMediaAccessToken("access-1");
});
afterEach(() => {
    setMediaAccessToken(null);
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

const askedWithSession = () =>
    expect(fetched).toHaveBeenCalledWith(
        PICTURE,
        expect.objectContaining({ headers: { Authorization: "Bearer access-1" } })
    );

it("loads a saved picture with the session, and never as a plain image", async () => {
    const { container } = render(<AttachmentPicture url={PICTURE} />);
    expect(container.querySelector("img")).toBeNull();
    await waitFor(() =>
        expect(container.querySelector("img")?.getAttribute("src")).toBe("blob:picture")
    );
    askedWithSession();
});

it("shows one that is still uploading as it is", () => {
    const { container } = render(<AttachmentPicture url="blob:chosen" />);
    expect(container.querySelector("img")?.getAttribute("src")).toBe("blob:chosen");
    expect(fetched).not.toHaveBeenCalled();
});

it("does the same when it is opened large", async () => {
    render(<ImageZoomModal src={PICTURE} onClose={() => {}} />);
    expect((await screen.findByRole("img")).getAttribute("src")).toBe("blob:picture");
    askedWithSession();
});
