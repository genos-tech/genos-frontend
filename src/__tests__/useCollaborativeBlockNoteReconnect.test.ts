/**
 * MIP-921. While the api swaps deployments, the collab server cannot ask it
 * whether a user may open a document, and refuses with the reason
 * `access-check-unavailable`. The provider takes any refusal as final, so the
 * editor used to sit disconnected, showing its offline copy, until the person
 * reopened the document. `useCollaborativeBlockNote` now reconnects, with a
 * back-off, and holds back the offline copy meanwhile.
 *
 * The provider is faked, and driven the way the real one behaves: a refusal
 * is `onAuthenticationFailed({ reason })`, and closing the refused socket
 * ends in `onDisconnect`. What a REAL provider does with the same calls is
 * `useCollaborativeBlockNoteReconnectReal.test.ts`.
 */

import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as Y from "yjs";

import {
    ACCESS_CHECK_UNAVAILABLE,
    jittered,
    RECONNECT_ATTEMPT_TIMEOUT_MS,
    RECONNECT_DELAYS_MS,
    SLOW_RETRY_DELAY_MS,
} from "../hooks/common/collabReconnect";
import {
    FIRST_ANSWER_TIMEOUT_MS,
    useCollaborativeBlockNote,
} from "../hooks/common/useCollaborativeBlockNote";

type Configuration = {
    document: Y.Doc;
    websocketProvider: {
        disconnect: ReturnType<typeof vi.fn>;
        destroy: ReturnType<typeof vi.fn>;
    };
    onAuthenticated: () => void;
    onAuthenticationFailed: (data: { reason: string }) => void;
    onDisconnect: (data: { event: { code: number } }) => void;
    onSynced: (data: { state: boolean }) => void;
};
type FakeProvider = {
    configuration: Configuration;
    authorizedScope: string | undefined;
    connect: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
};

const fakes = vi.hoisted(() => {
    // Read at module load by the hook; without it no provider is created.
    vi.stubEnv("VITE_COLLAB_URL", "ws://collab.test");
    return {
        providers: [] as FakeProvider[],
        // What the editor shows. `replaceBlocks` is how the hook seeds its
        // offline copy into the Yjs doc.
        editor: { document: [] as unknown[], replaceBlocks: vi.fn() },
        // The options the editor was last built with.
        editorOptions: { current: null as Record<string, unknown> | null },
    };
});
const { providers, editor, editorOptions } = fakes;

vi.mock("@hocuspocus/provider", () => ({
    HocuspocusProvider: class {
        configuration: Configuration;
        authorizedScope: string | undefined = undefined;
        connect = vi.fn(() => Promise.resolve());
        destroy = vi.fn();
        constructor(configuration: Omit<Configuration, "websocketProvider">) {
            // Closing a socket ends in the provider's `disconnect` event.
            const disconnect = vi.fn(() =>
                queueMicrotask(() => this.configuration.onDisconnect({ event: { code: 1005 } }))
            );
            this.configuration = {
                ...configuration,
                websocketProvider: { disconnect, destroy: vi.fn() },
            };
            providers.push(this as unknown as FakeProvider);
        }
    },
}));
vi.mock("@blocknote/react", async (importOriginal) => ({
    // The editors' own specs (math, diagram) are built from the real module.
    ...(await importOriginal<Record<string, unknown>>()),
    useCreateBlockNote: (opts: Record<string, unknown>) => {
        editorOptions.current = opts;
        return editor;
    },
}));
vi.mock("../db/utils/yjsPersistence", () => ({
    createYjsPersistence: () => ({}),
    destroyYjsPersistence: () => Promise.resolve(),
}));

const REST_COPY = [{ type: "paragraph", content: "the copy the REST api sent" }];

const options = {
    user: { name: "Editor", color: "#000" },
    userId: "u-editor",
    myself: { userId: "u-editor" } as never,
    accessToken: "access-token",
    schema: {} as never,
    dictionary: {},
    initialBody: REST_COPY,
};

const mount = (props: Partial<Parameters<typeof useCollaborativeBlockNote>[0]> = {}) =>
    renderHook(
        (extra: Partial<Parameters<typeof useCollaborativeBlockNote>[0]>) =>
            useCollaborativeBlockNote({ ...options, documentName: "task-body:1", ...extra }),
        { initialProps: props }
    );

/** What the provider does when the server says no. */
const refuse = (provider: FakeProvider, reason: string) =>
    act(() => provider.configuration.onAuthenticationFailed({ reason }));

/** Runs the timers, and the microtasks (the fake socket's close event) they leave. */
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

/** The retry got through: authenticated, then the server's document arrives. */
const reconnectSucceeds = (provider: FakeProvider, scope = "read-write") =>
    act(() => {
        provider.authorizedScope = scope;
        provider.configuration.onAuthenticated();
        // The server's copy of the body, written by whoever opened the
        // document first, under another client id. The editor mirrors the
        // fragment, which `seedDocument` reads it through.
        const fragment = provider.configuration.document.getXmlFragment("document-store");
        const text = new Y.XmlText();
        text.insert(0, "the body from the server");
        fragment.insert(0, [text]);
        editor.document = [
            { type: "paragraph", content: [{ type: "text", text: "the body from the server" }] },
        ];
        provider.configuration.onSynced({ state: true });
    });

/**
 * The editor is built from the saved copy, read-only, not bound to the live document (MIP-2855,
 * MIP-2827): the copy is on screen, and nothing of it is in the Y.Doc.
 */
const showsSavedCopy = () =>
    JSON.stringify(editorOptions.current?.initialContent) === JSON.stringify(REST_COPY);

/** The server's document arrives empty: nobody has opened it yet. */
const syncEmpty = (provider: FakeProvider, scope = "read-write") =>
    act(() => {
        provider.authorizedScope = scope;
        provider.configuration.onAuthenticated();
        provider.configuration.onSynced({ state: true });
    });

// The waits are jittered (MIP-2734): 0.5 makes the factor exactly 1, so the tests below can say
// "after 1, 2, 4, 8 and 16 seconds". The jitter itself is pinned in its own describe.
let randomSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
    providers.length = 0;
    editor.document = [];
    editor.replaceBlocks.mockClear();
    vi.useFakeTimers();
    randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.5);
});

afterEach(() => {
    randomSpy.mockRestore();
    vi.useRealTimers();
});

describe("the waits are jittered so open editors do not retry in lockstep", () => {
    it("scales a wait by a factor in [0.5, 1.5)", () => {
        expect(jittered(1000, () => 0)).toBe(500);
        expect(jittered(1000, () => 0.5)).toBe(1000);
        expect(jittered(1000, () => 0.999)).toBe(1499);
        expect(jittered(16000, () => 0)).toBe(8000);
    });

    it("waits the jittered time before the first reconnect, not the bare delay", async () => {
        randomSpy.mockReturnValue(0); // factor 0.5: 500 ms instead of 1000
        mount();
        const provider = providers.at(-1)!;
        refuse(provider, ACCESS_CHECK_UNAVAILABLE);
        await wait(499);
        expect(provider.connect).toHaveBeenCalledTimes(0);
        await wait(1);
        expect(provider.connect).toHaveBeenCalledTimes(1);
    });

    it("two editors refused at the same instant do not reconnect at the same instant", async () => {
        mount();
        mount();
        const [first, second] = providers.slice(-2);
        randomSpy.mockReturnValueOnce(0.1);
        refuse(first, ACCESS_CHECK_UNAVAILABLE);
        randomSpy.mockReturnValueOnce(0.9);
        refuse(second, ACCESS_CHECK_UNAVAILABLE);
        await wait(700);
        expect(first.connect).toHaveBeenCalledTimes(1);
        expect(second.connect).toHaveBeenCalledTimes(0);
        await wait(700);
        expect(second.connect).toHaveBeenCalledTimes(1);
    });
});

describe("reconnecting after the collab server could not check access", () => {
    it("closes the refused socket at once and reconnects after 1, 2, 4, 8 and 16 seconds", async () => {
        mount();
        const provider = providers.at(-1)!;
        const socket = provider.configuration.websocketProvider;
        expect(RECONNECT_DELAYS_MS).toEqual([1000, 2000, 4000, 8000, 16000]);

        for (const [i, delay] of RECONNECT_DELAYS_MS.entries()) {
            refuse(provider, ACCESS_CHECK_UNAVAILABLE);
            // Dropped now, not left open for the server's idle timeout to
            // close it with a 4401 that the provider never retries.
            expect(socket.disconnect).toHaveBeenCalledTimes(i + 1);
            await wait(delay - 1);
            expect(provider.connect, `before attempt ${i + 1}`).toHaveBeenCalledTimes(i);
            await wait(1);
            expect(provider.connect, `attempt ${i + 1}`).toHaveBeenCalledTimes(i + 1);
        }
    });

    it("stops after the last attempt; the saved copy shows read-only throughout, never in the Y.Doc", async () => {
        const { result } = mount();
        const provider = providers.at(-1)!;

        for (const delay of RECONNECT_DELAYS_MS) {
            refuse(provider, ACCESS_CHECK_UNAVAILABLE);
            await wait(delay);
            expect(showsSavedCopy()).toBe(true);
            expect(result.current.bodyLoaded).toBe(false);
        }
        expect(provider.connect).toHaveBeenCalledTimes(RECONNECT_DELAYS_MS.length);
        expect(editor.replaceBlocks).not.toHaveBeenCalled();

        // The sixth refusal is final. The copy used to be written into the Y.Doc here, and the
        // browser's cache kept it, to sync in beside the server's body on the next open (MIP-2827).
        refuse(provider, ACCESS_CHECK_UNAVAILABLE);
        await wait(0);
        expect(result.current.connectionStatus).toBe("disconnected");
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
        expect(provider.configuration.document.getXmlFragment("document-store").length).toBe(0);
        expect(showsSavedCopy()).toBe(true);

        await wait(120_000);
        expect(provider.connect).toHaveBeenCalledTimes(RECONNECT_DELAYS_MS.length);
        expect(result.current.connectionStatus).toBe("disconnected");
    });

    it("does nothing special for any other reason", async () => {
        const { result } = mount();
        const provider = providers.at(-1)!;

        refuse(provider, "permission-denied");
        await wait(0);
        expect(result.current.connectionStatus).toBe("disconnected");
        expect(result.current.offlineStopped).toBe("refused");
        // The saved copy, immediately, read-only and outside the Y.Doc.
        expect(showsSavedCopy()).toBe(true);
        expect(result.current.bodyLoaded).toBe(false);
        expect(editor.replaceBlocks).not.toHaveBeenCalled();

        await wait(120_000);
        expect(provider.connect).not.toHaveBeenCalled();
        expect(provider.configuration.websocketProvider.disconnect).not.toHaveBeenCalled();
    });

    it("never seeds the offline copy while it is retrying, so the server's body can't arrive beside it", async () => {
        const { result } = mount();
        const provider = providers.at(-1)!;

        refuse(provider, ACCESS_CHECK_UNAVAILABLE);
        // The socket we closed reports its close, which seeds when not synced.
        await wait(0);
        await wait(1000);
        expect(provider.connect).toHaveBeenCalledTimes(1);
        expect(result.current.connectionStatus).toBe("disconnected");
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
        expect(showsSavedCopy()).toBe(true);

        // The retry gets through: it starts over on a fresh provider and Y.Doc, whose sync
        // brings the server's document.
        reconnectSucceeds(provider);
        expect(providers).toHaveLength(2);
        const fresh = providers.at(-1)!;
        reconnectSucceeds(fresh);
        await wait(1000);
        expect(result.current.connectionStatus).toBe("connected");
        expect(result.current.collabScope).toBe("read-write");
        expect(showsSavedCopy()).toBe(false);
        expect(editor.replaceBlocks, "the REST copy was never written").not.toHaveBeenCalled();
        expect(fresh.configuration.document.getXmlFragment("document-store").length).toBe(1);
    });

    it("still seeds the REST copy when the retry reaches a document that is empty on the server", async () => {
        // The first open of a document: nobody has seeded the server yet, so
        // this is exactly the seed an ordinary open does. It must not be
        // swallowed by the hold-back that the retries needed.
        mount();
        const provider = providers.at(-1)!;

        refuse(provider, ACCESS_CHECK_UNAVAILABLE);
        await wait(1000);
        expect(editor.replaceBlocks).not.toHaveBeenCalled();

        syncEmpty(provider);
        // Started over: the fresh document's own sync is the one that seeds.
        syncEmpty(providers.at(-1)!);
        await wait(0);
        expect(editor.replaceBlocks).toHaveBeenCalledTimes(1);
        expect(editor.replaceBlocks).toHaveBeenCalledWith(editor.document, REST_COPY);
    });

    it("a drop after the sync reads as disconnected, though the provider un-syncs on close", () => {
        const { result } = mount();
        const provider = providers.at(-1)!;
        act(() => provider.configuration.onSynced({ state: true }));
        expect(result.current.connectionStatus).toBe("connected");

        // The order of the real provider: `disconnect`, then `synced` with `state: false`.
        act(() => {
            provider.configuration.onDisconnect({ event: { code: 1006 } });
            provider.configuration.onSynced({ state: false });
        });

        expect(result.current.connectionStatus).toBe("disconnected");
    });

    it("a drop between re-authentication and the sync doesn't seed either", async () => {
        mount();
        const provider = providers.at(-1)!;

        refuse(provider, ACCESS_CHECK_UNAVAILABLE);
        await wait(1000);
        act(() => provider.configuration.onAuthenticated());
        // The socket goes before the document syncs, and the provider
        // reconnects it by itself: a seed now would land beside the
        // server's body when that syncs.
        act(() => provider.configuration.onDisconnect({ event: { code: 1006 } }));
        await wait(0);
        expect(editor.replaceBlocks).not.toHaveBeenCalled();

        reconnectSucceeds(provider);
        await wait(0);
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
    });

    it("a reconnect nobody answers counts as a failed attempt, and the attempts run out", async () => {
        // Collab restarting, or the device offline: the provider retries the
        // socket for ever and reports nothing, so without a deadline the
        // editor would wait, empty, for ever.
        const { result } = mount();
        const provider = providers.at(-1)!;
        const socket = provider.configuration.websocketProvider;

        refuse(provider, ACCESS_CHECK_UNAVAILABLE);
        await wait(0);
        // From here on there is no open socket to close, so closing reports
        // nothing: giving up must not depend on the provider's close event.
        socket.disconnect.mockImplementation(() => undefined);
        for (const [i, delay] of RECONNECT_DELAYS_MS.entries()) {
            await wait(delay);
            expect(provider.connect, `attempt ${i + 1}`).toHaveBeenCalledTimes(i + 1);
            expect(editor.replaceBlocks).not.toHaveBeenCalled();
            await wait(RECONNECT_ATTEMPT_TIMEOUT_MS - 1);
            expect(socket.disconnect, `still waiting on attempt ${i + 1}`).toHaveBeenCalledTimes(
                i + 1
            );
            await wait(1);
            // Unanswered: the socket is closed, so the provider's own
            // reconnecting can't bring it back behind our back.
            expect(socket.disconnect, `gave up on attempt ${i + 1}`).toHaveBeenCalledTimes(i + 2);
        }
        // (A timer started from inside a timer runs a millisecond later.)
        await wait(1);
        expect(result.current.connectionStatus).toBe("disconnected");
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
        expect(showsSavedCopy()).toBe(true);

        await wait(10 * 60_000);
        expect(provider.connect).toHaveBeenCalledTimes(RECONNECT_DELAYS_MS.length);
        expect(socket.disconnect).toHaveBeenCalledTimes(RECONNECT_DELAYS_MS.length + 1);
    });

    it("a sync takes the deadline away", async () => {
        const { result } = mount();
        const provider = providers.at(-1)!;
        const socket = provider.configuration.websocketProvider;

        refuse(provider, ACCESS_CHECK_UNAVAILABLE);
        await wait(1000);
        await wait(5000);
        reconnectSucceeds(provider);
        reconnectSucceeds(providers.at(-1)!);
        const closes = socket.disconnect.mock.calls.length;

        await wait(10 * 60_000);
        expect(socket.disconnect).toHaveBeenCalledTimes(closes);
        expect(provider.connect).toHaveBeenCalledTimes(1);
        expect(providers).toHaveLength(2);
        expect(result.current.connectionStatus).toBe("connected");
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
    });

    it("unmounting takes the deadline away too", async () => {
        const { unmount } = mount();
        const provider = providers.at(-1)!;
        const socket = provider.configuration.websocketProvider;

        refuse(provider, ACCESS_CHECK_UNAVAILABLE);
        await wait(1000);
        unmount();
        const closes = socket.disconnect.mock.calls.length;

        await wait(10 * 60_000);
        expect(socket.disconnect).toHaveBeenCalledTimes(closes);
        expect(provider.connect).toHaveBeenCalledTimes(1);
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
    });

    it("a sync ends the retries", async () => {
        mount();
        const provider = providers.at(-1)!;

        refuse(provider, ACCESS_CHECK_UNAVAILABLE);
        await wait(1000);
        act(() => provider.configuration.onSynced({ state: true }));
        act(() => providers.at(-1)!.configuration.onSynced({ state: true }));
        await wait(0);
        expect(provider.destroy).toHaveBeenCalled();
        expect(editor.replaceBlocks).toHaveBeenCalledTimes(1);
    });

    it("shows a REST copy that arrives while it is retrying, and never writes it in", async () => {
        const { result, rerender } = mount({ initialBody: undefined });
        const provider = providers.at(-1)!;

        refuse(provider, ACCESS_CHECK_UNAVAILABLE);
        await wait(0);
        rerender({ initialBody: REST_COPY });
        await wait(500);
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
        expect(showsSavedCopy()).toBe(true);

        // Nor once the retries are used up.
        for (const delay of RECONNECT_DELAYS_MS) {
            await wait(delay);
            refuse(provider, ACCESS_CHECK_UNAVAILABLE);
        }
        await wait(0);
        expect(result.current.connectionStatus).toBe("disconnected");
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
        expect(showsSavedCopy()).toBe(true);
    });

    it("a refusal for another reason during the retries ends them, with the saved copy", async () => {
        const { result } = mount();
        const provider = providers.at(-1)!;

        refuse(provider, ACCESS_CHECK_UNAVAILABLE);
        await wait(1000);
        expect(provider.connect).toHaveBeenCalledTimes(1);

        // Access was revoked in the meantime.
        refuse(provider, "permission-denied");
        await wait(0);
        expect(result.current.connectionStatus).toBe("disconnected");
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
        expect(showsSavedCopy()).toBe(true);

        await wait(120_000);
        expect(provider.connect).toHaveBeenCalledTimes(1);
    });

    it("a connection that gets through ends the retries, and the next incident starts afresh", async () => {
        const { result } = mount();
        const provider = providers.at(-1)!;

        refuse(provider, ACCESS_CHECK_UNAVAILABLE);
        await wait(1000);
        refuse(provider, ACCESS_CHECK_UNAVAILABLE);
        await wait(2000);
        expect(provider.connect).toHaveBeenCalledTimes(2);

        reconnectSucceeds(provider);
        // Started over on a fresh provider, which syncs.
        const fresh = providers.at(-1)!;
        expect(fresh).not.toBe(provider);
        reconnectSucceeds(fresh);
        await wait(120_000);
        expect(provider.connect).toHaveBeenCalledTimes(2);
        expect(fresh.connect).not.toHaveBeenCalled();
        expect(result.current.connectionStatus).toBe("connected");

        // The socket drops later and the re-authentication is refused again:
        // back to a 1 s wait, not the 4 s the last incident had reached.
        refuse(fresh, ACCESS_CHECK_UNAVAILABLE);
        await wait(999);
        expect(fresh.connect).not.toHaveBeenCalled();
        await wait(1);
        expect(fresh.connect).toHaveBeenCalledTimes(1);
    });

    it("unmounting cancels a pending reconnect", async () => {
        const { unmount } = mount();
        const provider = providers.at(-1)!;

        refuse(provider, ACCESS_CHECK_UNAVAILABLE);
        await wait(500);
        unmount();
        expect(provider.destroy).toHaveBeenCalledTimes(1);
        // Its socket too, or it stays open until the server's idle timeout (MIP-2897).
        expect(provider.configuration.websocketProvider.destroy).toHaveBeenCalledTimes(1);

        await wait(120_000);
        expect(provider.connect).not.toHaveBeenCalled();
    });

    it("another document cancels the old one's reconnect and starts with a clean slate", async () => {
        const { rerender, result } = mount();
        const first = providers.at(-1)!;

        refuse(first, ACCESS_CHECK_UNAVAILABLE);
        await wait(500);
        rerender({ documentName: "task-body:2" });
        const second = providers.at(-1)!;
        expect(second).not.toBe(first);
        expect(first.configuration.websocketProvider.destroy).toHaveBeenCalledTimes(1);
        expect(second.configuration.websocketProvider.destroy).not.toHaveBeenCalled();
        // Its server answers, so it is not shown from the saved copy (MIP-2855).
        act(() => (second.configuration as unknown as { onConnect: () => void }).onConnect());

        await wait(120_000);
        expect(first.connect).not.toHaveBeenCalled();
        expect(second.connect).not.toHaveBeenCalled();

        // The first document's pending retry must not hold back the second's
        // saved copy.
        refuse(second, "permission-denied");
        await wait(0);
        expect(result.current.connectionStatus).toBe("disconnected");
        expect(showsSavedCopy()).toBe(true);
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
    });
});

describe("after the fast attempts run out, it keeps trying slowly (MIP-2799)", () => {
    /** Mounts, and has every fast attempt refused. */
    const giveUp = async (
        props: Partial<Parameters<typeof useCollaborativeBlockNote>[0]> = {}
    ) => {
        const hook = mount(props);
        const provider = providers[0];
        refuse(provider, ACCESS_CHECK_UNAVAILABLE);
        for (const delay of RECONNECT_DELAYS_MS) {
            await wait(delay);
            refuse(provider, ACCESS_CHECK_UNAVAILABLE);
        }
        await wait(0);
        return { ...hook, provider };
    };

    it("asks again on a throwaway connection, not the editor's own", async () => {
        const { result, provider, unmount } = await giveUp();
        await wait(SLOW_RETRY_DELAY_MS);
        expect(providers).toHaveLength(2);
        expect(providers[1].configuration.document).not.toBe(provider.configuration.document);
        expect(provider.connect).toHaveBeenCalledTimes(RECONNECT_DELAYS_MS.length);

        refuse(providers[1], ACCESS_CHECK_UNAVAILABLE);
        await wait(0);
        expect(providers[1].destroy).toHaveBeenCalled();
        expect(providers[1].configuration.websocketProvider.destroy).toHaveBeenCalled();
        await wait(SLOW_RETRY_DELAY_MS);
        expect(providers).toHaveLength(3);
        // Still trying, so still "reconnecting".
        expect(result.current.offlineStopped).toBeNull();
        unmount();
    });

    it("starts over on a fresh document once collab answers, and reads as connected", async () => {
        const { result, provider, unmount } = await giveUp();
        await wait(SLOW_RETRY_DELAY_MS);
        const old = provider.configuration.document.getXmlFragment("document-store");
        await act(async () => providers[1].configuration.onSynced({ state: true }));
        await wait(0);

        // Nothing to take out of the old document: the saved copy was never written in.
        expect(old.length).toBe(0);
        expect(provider.destroy).toHaveBeenCalled();
        expect(providers).toHaveLength(3);
        // The new document gets nothing from REST before the server's own body arrives.
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
        expect(result.current.connectionStatus).toBe("connecting");
        reconnectSucceeds(providers[2]);
        expect(result.current.connectionStatus).toBe("connected");
        unmount();
    });

    it("leaves nothing to type into while it waits: the saved copy is read-only", async () => {
        const { result, unmount } = await giveUp();
        expect(showsSavedCopy()).toBe(true);
        expect(result.current.bodyLoaded).toBe(false);
        expect(result.current.offlineStopped).toBeNull();
        unmount();
    });

    it("stops asking once a slow try is refused for good, and says it is not connected", async () => {
        const { result, unmount } = await giveUp();
        await wait(SLOW_RETRY_DELAY_MS);
        expect(providers).toHaveLength(2);
        // Access was removed meanwhile (MIP-2837).
        refuse(providers[1], "permission-denied");
        await wait(0);
        expect(result.current.offlineStopped).toBe("refused");
        expect(result.current.connectionStatus).toBe("disconnected");
        await wait(10 * SLOW_RETRY_DELAY_MS);
        expect(providers).toHaveLength(2);
        unmount();
    });

    it("keeps asking after a refusal while the token is due for renewal", async () => {
        // genos-collab refuses an expired token with the same generic reason: the renewed one
        // goes with the next try.
        const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 60 }));
        const { result, unmount } = await giveUp({ accessToken: `h.${payload}.s` });
        await wait(SLOW_RETRY_DELAY_MS);
        refuse(providers[1], "permission-denied");
        await wait(0);
        expect(result.current.offlineStopped).toBeNull();
        await wait(SLOW_RETRY_DELAY_MS);
        expect(providers).toHaveLength(3);
        unmount();
    });

    it("stops with the editor", async () => {
        const { unmount } = await giveUp();
        unmount();
        await wait(10 * SLOW_RETRY_DELAY_MS);
        expect(providers).toHaveLength(1);
    });
});

describe("read-only until the text has loaded (MIP-2838)", () => {
    it("is not loaded while the server cannot be reached and no copy is in yet", async () => {
        const { result } = mount();
        expect(result.current.bodyLoaded).toBe(false);
        // The retries of a refusal: nothing is seeded, so nothing may be typed.
        refuse(providers.at(-1)!, ACCESS_CHECK_UNAVAILABLE);
        await wait(500);
        expect(result.current.bodyLoaded).toBe(false);
    });

    it("a drop before the sync shows the saved copy, still read-only", async () => {
        const { result } = mount();
        act(() => providers.at(-1)!.configuration.onDisconnect({ event: { code: 1006 } }));
        await wait(0);
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
        expect(showsSavedCopy()).toBe(true);
        expect(result.current.bodyLoaded).toBe(false);
    });

    it("stays unloaded when disconnected with no saved copy to show", async () => {
        const { result } = mount({ initialBody: [] });
        act(() => providers.at(-1)!.configuration.onDisconnect({ event: { code: 1006 } }));
        await wait(0);
        expect(result.current.bodyLoaded).toBe(false);
    });

    it("is loaded on sync, and starts over for another document", async () => {
        const { result, rerender } = mount();
        reconnectSucceeds(providers.at(-1)!);
        expect(result.current.bodyLoaded).toBe(true);
        rerender({ documentName: "task-body:2" });
        expect(result.current.bodyLoaded).toBe(false);
    });
});

describe("the Loading view is for the wait only (MIP-3043)", () => {
    it("is loading while the text is on its way, and not once it has synced", () => {
        const { result } = mount();
        expect(result.current.bodyLoaded).toBe(false);
        expect(result.current.bodyLoading).toBe(true);
        reconnectSucceeds(providers.at(-1)!);
        expect(result.current.bodyLoaded).toBe(true);
        expect(result.current.bodyLoading).toBe(false);
    });

    it("starts over for another document", () => {
        const { result, rerender } = mount();
        reconnectSucceeds(providers.at(-1)!);
        expect(result.current.bodyLoading).toBe(false);
        rerender({ documentName: "task-body:2" });
        expect(result.current.bodyLoading).toBe(true);
    });

    it("is not shown over a saved copy: that is readable text", async () => {
        const { result } = mount();
        await wait(FIRST_ANSWER_TIMEOUT_MS);
        expect(editorOptions.current?.initialContent).toEqual(REST_COPY);
        expect(result.current.bodyLoaded).toBe(false);
        expect(result.current.bodyLoading).toBe(false);
    });

    it("is not shown over a viewer's saved copy, though the connection is up", async () => {
        const { result } = mount();
        syncEmpty(providers.at(-1)!, "readonly");
        await wait(0);
        expect(showsSavedCopy()).toBe(true);
        expect(result.current.connectionStatus).toBe("connected");
        expect(result.current.bodyLoading).toBe(false);
    });

    it("is not shown when the connection is down and there is nothing to show", async () => {
        const { result } = mount({ initialBody: [] });
        act(() => providers.at(-1)!.configuration.onDisconnect({ event: { code: 1006 } }));
        await wait(0);
        expect(result.current.bodyLoaded).toBe(false);
        expect(result.current.bodyLoading).toBe(false);
    });
});

describe("the server never answers: the saved copy, read-only (MIP-2855)", () => {
    /** Built from the saved copy, not bound to the live document (whose own placeholder differs). */
    const editorIsLive = () =>
        JSON.stringify(editorOptions.current?.initialContent) !== JSON.stringify(REST_COPY);

    it("keeps waiting, with nothing on screen to type into, until the time is up", async () => {
        const { result } = mount();
        await wait(FIRST_ANSWER_TIMEOUT_MS - 1);
        expect(result.current.connectionStatus).toBe("connecting");
        expect(editorIsLive()).toBe(true);
        expect(result.current.bodyLoaded).toBe(false);
    });

    it("then says it is offline and shows the saved copy, read-only, outside the Y.Doc", async () => {
        const { result } = mount();
        await wait(FIRST_ANSWER_TIMEOUT_MS);
        expect(result.current.connectionStatus).toBe("disconnected");
        expect(editorOptions.current?.initialContent).toEqual(REST_COPY);
        expect(result.current.bodyLoaded).toBe(false);
        expect(result.current.threadStore).toBeNull();
        // Never written into the Y.Doc, the slow retries included.
        await wait(10 * 60_000);
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
        expect(providers).toHaveLength(1);
    });

    it("does not time out when the server answered in time", async () => {
        const { result } = mount();
        await wait(FIRST_ANSWER_TIMEOUT_MS / 2);
        reconnectSucceeds(providers.at(-1)!);
        await wait(FIRST_ANSWER_TIMEOUT_MS);
        expect(result.current.connectionStatus).toBe("connected");
        expect(editorIsLive()).toBe(true);
        expect(result.current.bodyLoaded).toBe(true);
    });

    it("waits for the saved copy if it arrives late, and shows it then", async () => {
        const { result, rerender } = mount({ initialBody: undefined });
        await wait(FIRST_ANSWER_TIMEOUT_MS);
        expect(result.current.connectionStatus).toBe("disconnected");
        // A copy from the browser's cache, if any, stays on screen meanwhile.
        expect(editorIsLive()).toBe(true);
        rerender({ initialBody: REST_COPY });
        expect(editorOptions.current?.initialContent).toEqual(REST_COPY);
        expect(result.current.bodyLoaded).toBe(false);
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
    });

    it("starts over on a fresh document when the server answers, so the body comes once", async () => {
        const { result } = mount();
        await wait(FIRST_ANSWER_TIMEOUT_MS);
        const first = providers.at(-1)!;
        // The provider kept trying on its own and gets through.
        reconnectSucceeds(first);
        expect(providers).toHaveLength(2);
        const second = providers.at(-1)!;
        expect(second.configuration.document).not.toBe(first.configuration.document);
        expect(result.current.connectionStatus).toBe("connecting");
        expect(editorIsLive()).toBe(true);
        expect(result.current.bodyLoaded).toBe(false);

        reconnectSucceeds(second);
        expect(result.current.connectionStatus).toBe("connected");
        expect(result.current.bodyLoaded).toBe(true);
        // The server's body only: the saved copy was never written anywhere.
        await wait(0);
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
        expect(
            second.configuration.document.getXmlFragment("document-store").toString()
        ).toContain("the body from the server");
        expect(second.configuration.document.getXmlFragment("document-store").length).toBe(1);
    });

    it("stays on the read-only copy when the server answers with a refusal", async () => {
        const { result } = mount();
        await wait(FIRST_ANSWER_TIMEOUT_MS);
        refuse(providers.at(-1)!, "permission-denied");
        await wait(0);
        expect(result.current.offlineStopped).toBe("refused");
        expect(result.current.connectionStatus).toBe("disconnected");
        expect(result.current.bodyLoaded).toBe(false);
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
    });

    it("times out for another document after the first one synced", async () => {
        const { result, rerender } = mount();
        reconnectSucceeds(providers.at(-1)!);
        rerender({ documentName: "task-body:2" });
        expect(result.current.connectionStatus).toBe("connecting");
        await wait(FIRST_ANSWER_TIMEOUT_MS);
        expect(result.current.connectionStatus).toBe("disconnected");
        expect(editorOptions.current?.initialContent).toEqual(REST_COPY);
        expect(result.current.bodyLoaded).toBe(false);
    });

    it("does not seed another document because the previous one had dropped", async () => {
        const { result, rerender } = mount();
        reconnectSucceeds(providers.at(-1)!);
        act(() => providers.at(-1)!.configuration.onDisconnect({ event: { code: 1006 } }));
        await wait(0);
        expect(result.current.connectionStatus).toBe("disconnected");
        editor.document = [];
        editor.replaceBlocks.mockClear();
        rerender({ documentName: "task-body:2" });
        await wait(1000);
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
        expect(result.current.bodyLoaded).toBe(false);
    });

    it("counts a refusal just before the deadline as an answer", async () => {
        const { result } = mount();
        await wait(FIRST_ANSWER_TIMEOUT_MS - 1);
        act(() => {
            providers
                .at(-1)!
                .configuration.onAuthenticationFailed({ reason: "permission-denied" });
            vi.advanceTimersByTime(1);
        });
        await wait(0);
        // The refusal's own path, which shows the saved copy too.
        expect(result.current.offlineStopped).toBe("refused");
        expect(showsSavedCopy()).toBe(true);
    });

    it("seeds an empty server document as usual after it starts over", async () => {
        const { result } = mount();
        await wait(FIRST_ANSWER_TIMEOUT_MS);
        // The first answer: an empty document on the server.
        act(() => providers.at(-1)!.configuration.onSynced({ state: true }));
        const second = providers.at(-1)!;
        act(() => second.configuration.onSynced({ state: true }));
        await wait(0);
        expect(editor.replaceBlocks).toHaveBeenCalledTimes(1);
        expect(editor.replaceBlocks).toHaveBeenCalledWith(editor.document, REST_COPY);
        expect(result.current.bodyLoaded).toBe(true);
    });
});

describe("the saved copy stays out of a Y.Doc that has not synced, or may not be written (MIP-2827, MIP-2890)", () => {
    const fragmentOf = (provider: FakeProvider) =>
        provider.configuration.document.getXmlFragment("document-store");

    it("a drop before the first sync: the copy is shown, and the server's body later comes once", async () => {
        const { result } = mount();
        const provider = providers.at(-1)!;
        act(() => provider.configuration.onDisconnect({ event: { code: 1006 } }));
        await wait(0);
        expect(showsSavedCopy()).toBe(true);
        expect(fragmentOf(provider).length).toBe(0);

        // The provider reconnects by itself and the server's document syncs: started over on a
        // fresh Y.Doc, which gets the server's body and nothing else.
        reconnectSucceeds(provider);
        const fresh = providers.at(-1)!;
        expect(fresh).not.toBe(provider);
        reconnectSucceeds(fresh);
        await wait(0);
        expect(showsSavedCopy()).toBe(false);
        expect(result.current.bodyLoaded).toBe(true);
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
        expect(fragmentOf(fresh).length).toBe(1);
        expect(fragmentOf(fresh).toString()).toContain("the body from the server");
    });

    it("a document cached on this device stays the live one offline, so edits to it merge", async () => {
        const { result } = mount();
        const provider = providers.at(-1)!;
        // The browser's cache replays the document as it last synced here.
        act(() => {
            fragmentOf(provider).insert(0, [new Y.XmlText("cached body")]);
            editor.document = [{ type: "paragraph", content: [{ type: "text", text: "cached" }] }];
        });
        refuse(provider, "permission-denied");
        await wait(0);
        expect(showsSavedCopy()).toBe(false);
        expect(result.current.bodyLoaded).toBe(true);
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
    });

    it("a cached document waits, read-only, while a reconnect is pending", async () => {
        const { result } = mount();
        const provider = providers.at(-1)!;
        act(() => {
            fragmentOf(provider).insert(0, [new Y.XmlText("cached body")]);
            editor.document = [{ type: "paragraph", content: [{ type: "text", text: "cached" }] }];
        });
        refuse(provider, ACCESS_CHECK_UNAVAILABLE);
        await wait(0);
        expect(result.current.bodyLoaded).toBe(false);
        for (const delay of RECONNECT_DELAYS_MS) {
            await wait(delay);
            refuse(provider, ACCESS_CHECK_UNAVAILABLE);
        }
        await wait(0);
        expect(showsSavedCopy()).toBe(false);
        expect(result.current.bodyLoaded).toBe(true);
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
    });

    it("a viewer of a document nobody has opened sees the saved copy, and nothing is written", async () => {
        const { result } = mount();
        const provider = providers.at(-1)!;
        syncEmpty(provider, "readonly");
        await wait(0);
        expect(result.current.collabScope).toBe("readonly");
        expect(showsSavedCopy()).toBe(true);
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
        expect(fragmentOf(provider).length).toBe(0);
    });

    it("the viewer follows the document again once someone who may write fills it", async () => {
        const { result } = mount();
        const provider = providers.at(-1)!;
        syncEmpty(provider, "readonly");
        await wait(0);
        expect(showsSavedCopy()).toBe(true);

        // An editor opened it and seeded the body, which syncs to the viewer.
        act(() => {
            const remote = new Y.Doc();
            remote
                .getXmlFragment("document-store")
                .insert(0, [new Y.XmlText("seeded by an editor")]);
            Y.applyUpdate(provider.configuration.document, Y.encodeStateAsUpdate(remote));
        });
        await wait(0);
        expect(showsSavedCopy()).toBe(false);
        expect(result.current.bodyLoaded).toBe(true);
        expect(providers).toHaveLength(1);
        expect(fragmentOf(provider).length).toBe(1);
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
    });

    it("a viewer of a document stored as one empty paragraph sees the saved copy too", async () => {
        mount();
        const provider = providers.at(-1)!;
        act(() => {
            fragmentOf(provider).insert(0, [new Y.XmlElement("blockGroup")]);
            editor.document = [{ type: "paragraph", content: [], children: [] }];
        });
        syncEmpty(provider, "readonly");
        await wait(0);
        expect(showsSavedCopy()).toBe(true);
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
        expect(fragmentOf(provider).length).toBe(1);
    });

    it("a viewer of a document with a body sees the live document", async () => {
        mount();
        reconnectSucceeds(providers.at(-1)!, "readonly");
        await wait(0);
        expect(showsSavedCopy()).toBe(false);
        expect(editor.replaceBlocks).not.toHaveBeenCalled();
    });
});
