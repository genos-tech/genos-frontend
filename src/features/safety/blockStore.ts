import { useEffect, useSyncExternalStore } from "react";

import { useAuth } from "../../context/authState";
import { useTokenSession } from "../../hooks/common/useTokenSession";
import { listBlocks, type BlockedPerson } from "./safetyApi";
import { useSafetyOn } from "./safetySwitch";

/**
 * The people the reader has blocked: one list for the whole app, read once per sign-in and kept
 * true by our own blocks and unblocks. Nothing is asked while the switch is off.
 */
type Snapshot = {
    /** Whose list it is, so another account on the same page never sees it. */
    session: string | null;
    status: "idle" | "loading" | "ready" | "error";
    people: ReadonlyMap<string, BlockedPerson>;
    /** Goes up when somebody is blocked while the page is open, here or on another device. */
    added: number;
};

const EMPTY: Snapshot = { session: null, status: "idle", people: new Map(), added: 0 };
let snapshot = EMPTY;
// Goes up with every change of ours, so a list that was on its way does not undo it.
let version = 0;
const listeners = new Set<() => void>();

const publish = (next: Snapshot) => {
    snapshot = next;
    listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};
const getSnapshot = () => snapshot;

export const resetBlocks = () => {
    version += 1;
    publish(EMPTY);
};

/** Read the list. What is known stays on screen until the answer comes. */
export const loadBlocks = async (
    accessToken: string | null,
    session: string | null
): Promise<void> => {
    const mine = snapshot.session === session ? snapshot : { ...EMPTY, session };
    publish({ ...mine, status: mine.status === "ready" ? "ready" : "loading" });
    const asked = version;
    const res = await listBlocks(accessToken);
    if (snapshot.session !== session) return;
    if (asked !== version) return loadBlocks(accessToken, session);
    if (res.ok) {
        const people = new Map(res.data.blocks.map((row) => [row.person.id, row]));
        // The first read of the list is not a new block.
        const grew =
            snapshot.status === "ready" &&
            [...people.keys()].some((id) => !snapshot.people.has(id));
        publish({ session, status: "ready", people, added: snapshot.added + (grew ? 1 : 0) });
    } else if (snapshot.status !== "ready") {
        publish({ ...snapshot, status: "error" });
    }
};

export const rememberBlock = (row: BlockedPerson) => {
    version += 1;
    publish({
        ...snapshot,
        people: new Map(snapshot.people).set(row.person.id, row),
        added: snapshot.added + 1,
    });
};

export const forgetBlock = (userId: string) => {
    version += 1;
    const people = new Map(snapshot.people);
    people.delete(userId);
    publish({ ...snapshot, people });
};

const CHANGED = "genos:blocks-changed";
/** The reader blocked or unblocked somebody on another device: read the list again. */
export const noteBlocksChanged = () => window.dispatchEvent(new Event(CHANGED));
export const onBlocksChanged = (listener: () => void) => {
    window.addEventListener(CHANGED, listener);
    return () => window.removeEventListener(CHANGED, listener);
};

/** For code outside React. False until the list is read; `ReportHost` reads it at the start. */
export const isBlockedPerson = (userId: string) => snapshot.people.has(userId);

/** The list as it is, for the many rows that only look at it. `ReportHost` reads it. */
export const useBlockList = () => useSyncExternalStore(subscribe, getSnapshot);

/** The list, read the first time somebody asks for it in this session. */
export const useBlocks = (): Snapshot & { reload: () => void } => {
    const on = useSafetyOn();
    const { accessToken } = useAuth();
    const { getToken, sessionKey } = useTokenSession(accessToken);
    const current = useSyncExternalStore(subscribe, getSnapshot);
    const wanted = on && sessionKey !== null;

    useEffect(() => {
        if (!wanted) return;
        if (snapshot.session !== sessionKey || snapshot.status === "idle") {
            void loadBlocks(getToken(), sessionKey);
        }
    }, [wanted, sessionKey, getToken]);

    return {
        ...(wanted && current.session === sessionKey ? current : EMPTY),
        reload: () => {
            if (wanted) void loadBlocks(getToken(), sessionKey);
        },
    };
};
