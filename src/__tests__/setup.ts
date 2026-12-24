import "@testing-library/jest-dom/vitest";

import { afterEach } from "vitest";

// Node 25+ also ships its OWN `localStorage` / `sessionStorage` globals, and vitest's jsdom
// environment leaves them in place: a working store, but not jsdom's `Storage` (`instanceof
// Storage` is false and its `setItem` is not `Storage.prototype.setItem`). Every test that spies
// on `Storage.prototype` (to count writes, or to make them throw) then watches an object nothing
// writes to: three draft-debounce tests failed on Node 26, and the "storage throws" tests passed
// without testing anything (MIP-1407). CI pins Node 22, where the global IS jsdom's. Put jsdom's
// back wherever it is not, so the suite means the same on any Node.
{
    const jsdomWindow = (globalThis as { jsdom?: { window: Window } }).jsdom?.window;
    for (const name of ["localStorage", "sessionStorage"] as const) {
        const current = (globalThis as Record<string, unknown>)[name];
        const wanted = jsdomWindow?.[name];
        if (wanted && current !== wanted && !(current instanceof Storage)) {
            Object.defineProperty(globalThis, name, {
                configurable: true,
                writable: true,
                value: wanted,
            });
        }
    }
}

// Node 25+ exposes a stub `localStorage` global that throws / is
// undefined unless `--localstorage-file` is passed. jsdom normally
// provides its own, but Vitest's worker can leave the Node stub in
// place — polyfill a minimal in-memory store so auth/guard tests that
// call `localStorage.clear()` keep working.
if (
    typeof globalThis !== "undefined" &&
    (typeof globalThis.localStorage === "undefined" ||
        typeof globalThis.localStorage?.clear !== "function")
) {
    const store = new Map<string, string>();
    const memoryStorage: Storage = {
        get length() {
            return store.size;
        },
        clear: () => store.clear(),
        getItem: (key) => (store.has(key) ? store.get(key)! : null),
        key: (index) => [...store.keys()][index] ?? null,
        removeItem: (key) => {
            store.delete(key);
        },
        setItem: (key, value) => {
            store.set(key, String(value));
        },
    };
    Object.defineProperty(globalThis, "localStorage", {
        configurable: true,
        writable: true,
        value: memoryStorage,
    });
}

// jsdom says a page has the focus only after an element in it took it. A page under test is the one
// being used, unless the test says otherwise (`windowInUse.ts` asks, MIP-3654).
if (typeof document !== "undefined") {
    document.hasFocus = () => true;
}

// jsdom doesn't ship `window.matchMedia`. Mantine (used by BlockNote's
// `@blocknote/mantine` view) reads it at first render to detect the
// system color scheme — without this stub, every test that mounts a
// BlockNote-using component throws `window.matchMedia is not a function`.
// The stub returns "not matching" for every query, which is the correct
// default (light mode, no `prefers-reduced-motion`, etc.).
if (typeof window !== "undefined" && typeof window.matchMedia === "undefined") {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        value: (query: string) => ({
            matches: false,
            media: query,
            onchange: null,
            addListener: () => {},
            removeListener: () => {},
            addEventListener: () => {},
            removeEventListener: () => {},
            dispatchEvent: () => false,
        }),
    });
}

// Same class of gap: jsdom doesn't ship `IntersectionObserver`, and
// framer-motion reaches for it the moment a component uses
// `whileInView`. Every scroll-reveal on the marketing pages does, so
// without this a test that merely RENDERS one throws before it can
// assert anything.
//
// The stub never fires a callback, so `whileInView` elements stay at
// their initial style. That is fine for assertions about content — the
// element is in the DOM either way — but a test about the animated
// state itself would need to drive the callback rather than trust this.
if (typeof globalThis !== "undefined" && typeof globalThis.IntersectionObserver === "undefined") {
    class StubIntersectionObserver implements IntersectionObserver {
        readonly root = null;
        readonly rootMargin = "";
        readonly thresholds: ReadonlyArray<number> = [];
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords(): IntersectionObserverEntry[] {
            return [];
        }
    }
    globalThis.IntersectionObserver =
        StubIntersectionObserver as unknown as typeof IntersectionObserver;
}

// The drag-and-drop library removes its screen reader element on a zero-delay timer after it
// unmounts, and that timer reads `document.body`. Let it run here, while the page is there: a
// test file can otherwise end first, and the whole run fails on "document is not defined"
// (MIP-3695). The real clock is taken now, before any test fakes it.
const realSetTimeout = globalThis.setTimeout.bind(globalThis);
afterEach(async () => {
    if (typeof document === "undefined") return;
    if (!document.querySelector('[id^="rfd-announcement-"]')) return;
    await new Promise((resolve) => realSetTimeout(resolve, 0));
});

// A marketing page's language toggle rewrites the address to `/ja/<page>` (MIP-1749), and jsdom
// keeps one location per test file: put it back so the next test does not open in Japanese.
afterEach(() => {
    if (typeof window !== "undefined" && /^\/ja(\/|$)/i.test(window.location.pathname)) {
        window.history.replaceState(window.history.state, "", "/");
    }
});
