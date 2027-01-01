/** The phone app's copy of a note, drawn over its page while that loads (MIP-4015). */
import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { putStoredNote, takeStoredNoteAway } from "../features/webPart/storedNote";
import { withoutProtectedFiles } from "../features/webPart/storedNoteBlocks";
import { StoredNote } from "../features/webPart/StoredNoteView";
import { tellWhenDrawn } from "../features/webPart/tellWhenDrawn";
import { stopTellingEdits, tellWhenEdited } from "../features/webPart/tellWhenEdited";
import { FROM_APP_EVENT, startVisit } from "../features/webPart/webPart";
import { I18nProvider } from "../i18n";
import { ColorThemeProvider } from "../theme/ColorThemeProvider";

// The note page is loaded with the copy for its styles only, and a test has no styles. It is most of
// the app: loaded for real, its first load ran inside one case's 5 s and failed under load (MIP-4119).
const notePage = vi.hoisted(() => ({ loaded: false }));
vi.mock("../features/notes/NoteHome", () => {
    notePage.loaded = true;
    return { NoteHome: () => null };
});

const said: { type: string; visit?: number }[] = [];
const types = () => said.map((message) => message.type);
const say = (message: object) =>
    window.dispatchEvent(new MessageEvent(FROM_APP_EVENT, { data: JSON.stringify(message) }));
const text = (value: string) => [{ type: "text", text: value, styles: {} }];
const body = [
    { type: "paragraph", content: text("Buy milk") },
    {
        type: "paragraph",
        content: [{ type: "mention", props: { userId: "u1", userName: "Ana" } }],
    },
];
const copy = { title: "Shopping", body };
const inCopy = () => document.querySelector("[data-stored-note]");
/** How long a wait for something drawn may take: a limit for a hang, not a time it should take. */
const DRAWN_MS = 30_000;

beforeEach(() => {
    said.length = 0;
    document.body.innerHTML = "";
    sessionStorage.clear();
    localStorage.clear();
    window.ReactNativeWebView = { postMessage: (message) => said.push(JSON.parse(message)) };
});
afterEach(() => {
    act(() => takeStoredNoteAway());
    delete window.ReactNativeWebView;
});

describe("asking the app for its copy", () => {
    it("asks nothing outside a view that the app keeps", () => {
        putStoredNote();
        expect(said).toEqual([]);
    });

    it(
        "draws what the app answers for this page, and takes it away with the page",
        { timeout: 60_000 },
        async () => {
            startVisit(3);
            putStoredNote();
            expect(said).toEqual([{ type: "copy-wanted", visit: 3 }]);
            await act(async () => say({ type: "copy", visit: 3, ...copy }));
            // The copy is drawn once the code it is drawn with has come, however long that takes.
            await act(() => vi.dynamicImportSettled());
            // The mention chip is a view of its own, drawn a moment after the text around it. A busy
            // machine takes longer than `waitFor`'s one second to draw an editor (MIP-4065).
            await waitFor(
                () => {
                    expect(inCopy()?.textContent).toContain("Buy milk");
                    expect(inCopy()?.textContent).toContain("@Ana");
                },
                { timeout: DRAWN_MS }
            );
            expect(notePage.loaded).toBe(true);
            await act(async () => takeStoredNoteAway());
            expect(inCopy()).toBeNull();
        }
    );

    it("does not put the copy over a note that is already drawn", async () => {
        startVisit(5);
        putStoredNote();
        document.body.innerHTML = '<div class="bn-editor">Buy milk and eggs</div>';
        await act(async () => say({ type: "copy", visit: 5, ...copy }));
        // Looked at after the code has come, which is when the copy would have been put.
        await act(() => vi.dynamicImportSettled());
        expect(inCopy()).toBeNull();
    });

    it("draws nothing for a late answer to the page before, or an empty one", async () => {
        startVisit(4);
        putStoredNote();
        await act(async () => {
            say({ type: "copy", visit: 3, ...copy });
            say({ type: "copy", visit: 4, title: "Empty", body: [] });
        });
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(inCopy()).toBeNull();
    });
});

const Shown = ({ onDone }: { onDone: () => void }) => (
    <div data-stored-note="">
        <ColorThemeProvider>
            <I18nProvider>
                <StoredNote copy={copy} onDone={onDone} />
            </I18nProvider>
        </ColorThemeProvider>
    </div>
);

describe("the copy on the page", () => {
    it(
        "tells the app it is there, cannot be typed in, and goes when the note has its text",
        { timeout: 90_000 },
        async () => {
            const done = vi.fn();
            render(<Shown onDone={done} />);
            await waitFor(() => expect(types()).toContain("copy-shown"), { timeout: DRAWN_MS });
            expect(screen.getByDisplayValue("Shopping").closest("[inert]")).not.toBeNull();
            expect(document.querySelector('.bn-editor[contenteditable="true"]')).toBeNull();
            expect(done).not.toHaveBeenCalled();

            const page = document.createElement("div");
            page.className = "bn-editor";
            page.textContent = "Buy milk and eggs";
            document.body.append(page);
            await waitFor(() => expect(done).toHaveBeenCalled(), { timeout: DRAWN_MS });
        }
    );

    it("shows a video that needs a sign-in as its file card", () => {
        const [video] = withoutProtectedFiles([
            { type: "video", props: { url: "/media/note_attachments/v.mp4", name: "v.mp4" } },
        ]) as { type: string; props: { name: string } }[];
        expect(video!.type).toBe("file");
        expect(video!.props.name).toBe("v.mp4");
    });

    it("keeps the place of a picture that needs a sign-in", () => {
        const picture = (url: string) => ({ type: "image", props: { url } });
        const [mine, theirs, nested] = withoutProtectedFiles([
            picture("https://api.example/media/note_attachments/a.png"),
            picture("https://media.example.com/b.gif"),
            { type: "bulletListItem", children: [picture("/media/note_attachments/c.png")] },
        ]) as { props?: { url: string }; children?: { props: { url: string } }[] }[];
        expect(mine!.props!.url).toMatch(/^data:image\/svg/);
        expect(theirs!.props!.url).toBe("https://media.example.com/b.gif");
        expect(nested!.children![0]!.props.url).toMatch(/^data:image\/svg/);
    });
});

describe("what the page says of the note itself", () => {
    const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

    it("does not take the copy for the note", async () => {
        document.body.innerHTML = '<div data-stored-note><div class="bn-editor">Old</div></div>';
        const stop = tellWhenDrawn();
        await settled();
        expect(said).toEqual([]);
        const page = document.createElement("div");
        page.className = "bn-editor";
        page.textContent = "New";
        document.body.append(page);
        await settled();
        expect(types()).toEqual(["drawn"]);
        stop();
    });

    it("says that it could not be fetched", async () => {
        const stop = tellWhenDrawn();
        document.body.innerHTML = '<div data-load-failed="true"></div>';
        await settled();
        expect(types()).toEqual(["load-failed"]);
        stop();
    });

    it("counts a loaded note with nothing in it as shown", async () => {
        const stop = tellWhenDrawn();
        document.body.innerHTML =
            '<div data-note-body-loaded="true"><div class="bn-editor" contenteditable="false"></div></div>';
        await settled();
        expect(types()).toEqual(["drawn"]);
        stop();
    });

    it("counts a note that is gone or not shared as shown", async () => {
        const stop = tellWhenDrawn();
        document.body.innerHTML = '<div data-note-refused="true"></div>';
        await settled();
        expect(types()).toEqual(["drawn"]);
        stop();
    });
});

describe("telling the app that the person wrote (MIP-4016)", () => {
    const type = () => document.body.dispatchEvent(new Event("input", { bubbles: true }));

    afterEach(stopTellingEdits);

    it("says it once a page, at the first change", () => {
        startVisit(7);
        tellWhenEdited();
        type();
        type();
        expect(types().filter((one) => one === "edited")).toHaveLength(1);

        startVisit(8);
        tellWhenEdited();
        document.body.dispatchEvent(new Event("paste", { bubbles: true }));
        expect(types().filter((one) => one === "edited")).toHaveLength(2);
    });

    it("counts a tap on a button or menu item, which may change the note, and no other tap", () => {
        startVisit(10);
        tellWhenEdited();
        document.body.innerHTML = '<p>Words</p><div role="menuitem"><span>Delete</span></div>';
        document.querySelector("p")!.click();
        expect(types()).not.toContain("edited");
        document.querySelector("span")!.click();
        expect(types()).toContain("edited");
    });

    it("says nothing after the page was left", () => {
        startVisit(9);
        tellWhenEdited();
        stopTellingEdits();
        type();
        expect(types()).not.toContain("edited");
    });
});
