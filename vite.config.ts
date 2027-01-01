import { availableParallelism } from "node:os";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react-swc";
import { visualizer } from "rollup-plugin-visualizer";
import { defineConfig } from "vitest/config";

import { blurAssets } from "./scripts/blurAssets";
import { buildFiles } from "./scripts/buildFiles";
import { bundleGuard } from "./scripts/bundleGuard";
import { importMapGuard } from "./scripts/importMapGuard";
import { iosSmartBanner } from "./scripts/iosSmartBanner";
import { lpSeo } from "./scripts/lpSeo";
import { resourceHints } from "./scripts/resourceHints";

// Libraries the app's first screens and its later ones share. Their pinned chunk takes only what
// startup loads; a module that only an `import()` reaches stays with the screen that asks for it.
// Without this, one icon used by a lazy screen was downloaded by the sign-in page (MIP-4007).
const STARTUP_ONLY = new Set(["vendor-markdown", "vendor-mui-icons", "vendor-mui"]);

const CHUNK_NAMES = [
    "vite-runtime",
    "vendor-react",
    "vendor-markdown",
    "vendor-editor",
    "vendor-emoji",
    "vendor-shared",
    "vendor-dnd",
    "vendor-mui-icons",
    "vendor-mui",
];

// Which vendor chunk a module belongs to (undefined: no pinned chunk).
const chunkFor = (id: string): string | undefined => {
    // Vite's virtual runtime helpers (the dynamic-import
    // preload helper, modulepreload polyfill) are imported
    // by every chunk that lazy-loads anything. If Rollup
    // co-locates them inside a big vendor chunk — it chose
    // vendor-editor — every other chunk (including the
    // entry) statically depends on that chunk just to
    // reach a 1 kB helper. Pin them to a micro-chunk.
    if (id.startsWith("\0vite/") || id.includes("vite/preload-helper")) {
        return "vite-runtime";
    }
    if (!id.includes("node_modules")) return undefined;
    // Pin the React runtime to its own chunk. Without
    // this, Rollup is free to co-locate react-dom +
    // scheduler inside whichever vendor chunk it
    // groups first — it chose vendor-editor, which
    // made EVERY chunk (including the entry) statically
    // depend on the ~900 kB gzipped editor chunk just
    // to reach ReactDOM. That single edge kept the
    // editor stack in the critical path of the signin
    // page. Match on "node_modules/react/" (with both
    // slashes) so react-router / @floating-ui/react /
    // react-icons don't get dragged in.
    if (
        id.includes("node_modules/react/") ||
        id.includes("node_modules/react-dom/") ||
        id.includes("node_modules/scheduler/") ||
        id.includes("node_modules/use-sync-external-store/")
    ) {
        return "vendor-react";
    }
    // The unified/remark/micromark markdown constellation
    // is shared by react-markdown (Spotlight answers —
    // eager) and BlockNote's markdown import/export (lazy
    // editor chunk). Left unpinned, Rollup co-locates it
    // inside vendor-editor, which makes the ENTRY chunk
    // statically depend on the editor chunk to reach the
    // shared modules — putting ~900 kB gzipped of editor
    // code back into the signin critical path.
    if (
        /node_modules\/(react-markdown|micromark[^/]*|mdast-util-[^/]*|remark-[^/]*|rehype-[^/]*|hast-util-[^/]*|hastscript|unified|unist-util-[^/]*|vfile[^/]*|parse5|property-information|space-separated-tokens|comma-separated-tokens|character-entities[^/]*|decode-named-character-reference|stringify-entities|zwitch|bail|trough|devlop|longest-streak|markdown-table|ccount|escape-string-regexp|trim-lines|trim-trailing-lines|web-namespaces|html-void-elements|is-plain-obj|extend|entities|style-to-object|inline-style-parser|estree-util-is-identifier-name|html-url-attributes)\//.test(
            id
        ) ||
        id.includes("@ungap/structured-clone")
    ) {
        return "vendor-markdown";
    }
    // Shiki's grammars and themes are data, one module per language, loaded
    // by `import()` the first time a code block shows that language
    // (`@blocknote/code-block` registers them that way). They used to be pinned
    // into `vendor-editor` with the rest of Shiki, so every note, task body and
    // chat message opened with all ~360 grammars (3.4 MB raw) whether or not it
    // had a code block. Left unpinned, each one is its own chunk, fetched on
    // demand (MIP-1604). Shiki's core and engine stay in `vendor-editor`.
    if (id.includes("@shikijs/langs-precompiled") || id.includes("@shikijs/themes")) {
        return undefined;
    }
    // Rolldown does not pull a chunk's own dependencies in (Rollup did), so the
    // editor's libraries would land in an automatic chunk shared with app code
    // that imports BlockNote back: a cycle, and app code read BlockNote's
    // `defaultProps` before vendor-editor had run. Pin them where they belong.
    if (
        /node_modules\/(prosemirror-[^/]+|@tiptap|@handlewithcare|orderedmap|rope-sequence|w3c-keyname|lib0|oniguruma-[^/]+|regex|regex-[^/]+|@shikijs|@mantine\/[^/]+)\//.test(
            id
        )
    ) {
        return "vendor-editor";
    }
    // Used by the editor AND by eager app code: its own chunk, with no app
    // module in it, so the two sides do not import each other.
    if (
        /node_modules\/(@floating-ui\/[^/]+|react-icons|fast-deep-equal|tabbable|frimousse|@lifeomic\/attempt)\//.test(
            id
        )
    ) {
        return "vendor-shared";
    }
    // BlockNote, Yjs, Hocuspocus, and Shiki all interlock —
    // Shiki is used by BlockNote's code block, Hocuspocus is
    // the collab provider for Yjs. Splitting them into
    // separate vendor chunks produced "Circular chunk"
    // warnings, which Rollup honors but which risk
    // module-init-order bugs. Keep them together.
    if (
        id.includes("@blocknote") ||
        id.includes("/yjs/") ||
        id.includes("/y-") ||
        id.includes("@hocuspocus") ||
        id.includes("shiki") ||
        id.includes("@shikijs")
    ) {
        return "vendor-editor";
    }
    // The picker's wording is one chunk per language, loaded on demand.
    if (id.includes("@emoji-mart/data/i18n/")) {
        return undefined;
    }
    if (id.includes("emoji-mart") || id.includes("@emoji-mart")) {
        return "vendor-emoji";
    }
    // @hello-pangea/dnd is the drag-and-drop library used by
    // the task table and sprint board. Splitting it out
    // keeps the table/board feature chunks lean.
    if (id.includes("@hello-pangea/dnd")) {
        return "vendor-dnd";
    }
    if (id.includes("@mui/icons-material")) {
        return "vendor-mui-icons";
    }
    if (id.includes("@mui") || id.includes("@emotion")) {
        return "vendor-mui";
    }
    return undefined;
};

// https://vite.dev/config/
export default defineConfig({
    // `bundleGuard` is build-only (it no-ops in dev/test) and fails the build
    // if a chunk that must stay lazy becomes statically reachable from the
    // entry. See scripts/bundleGuard.ts for why that check earns a hard
    // failure while the size budget is only a warning.
    plugins: [
        react(),
        tailwindcss(),
        bundleGuard(),
        resourceHints(),
        blurAssets(),
        buildFiles(),
        iosSmartBanner(),
        lpSeo(),
    ],
    server: {
        port: 3000,
        strictPort: true,
    },
    build: {
        sourcemap: true,
        chunkSizeWarningLimit: 5000, // in kB, default is 500
        // Chunks name each other by names that stay the same across builds, and an import map
        // in index.html says which file each one is. A change then renames the files whose
        // content changed, not every file that leads to them, so a browser keeps the rest.
        // Needs import maps (Chrome 89, Firefox 108, Safari 16.4), which is inside Vite's
        // default build target. The map is an inline script: scripts/generate-serve-config.mjs
        // allows it by hash. Workers are bundled apart and do not use it.
        chunkImportMap: true,
        rolldownOptions: {
            output: {
                // Split heavy vendor deps into named chunks so they
                // (1) load in parallel with the app code, (2) survive
                // cache eviction independently from app-code changes,
                // and (3) don't end up duplicated into multiple async
                // chunks via Rollup's shared-module dedup. Adjust this
                // list if you add a new heavy dep — the rule is "any
                // single dep tree >50 kB minified is worth pinning".
                codeSplitting: {
                    // Vite 8 bundles with Rolldown: the Rollup `manualChunks` function became
                    // `codeSplitting` groups, one per chunk name.
                    groups: [
                        ...CHUNK_NAMES.map((name) => ({
                            name,
                            test: (id: string) => chunkFor(id) === name,
                            // Keep each group to the modules chunkFor names (Rollup's
                            // manualChunks did not drag in the rest of their dependency
                            // trees); pulling them in attached the lazy chunks to the entry
                            // (bundle-guard).
                            includeDependenciesRecursively: false,
                            ...(STARTUP_ONLY.has(name) ? { tags: ["$initial" as const] } : {}),
                        })),
                        // The rest of the same libraries: one chunk each, fetched by the first later
                        // screen that asks, so nothing waits for it before it can draw. Left to
                        // automatic chunking, the workspace asked for some 50 more files, and two
                        // chunks imported each other so that the chat screen did not open.
                        ...[...STARTUP_ONLY].map((name) => ({
                            name: `${name}-late`,
                            test: (id: string) => chunkFor(id) === name,
                            includeDependenciesRecursively: false,
                        })),
                    ],
                },
            },
            // The bundle visualizer builds a full-module treemap during chunk
            // generation — memory-heavy on a 6k-module app and a dev-only
            // analysis tool. Skip it entirely in CI (it contributed to the
            // GitHub Actions heap OOM); keep it for local builds.
            plugins: [
                importMapGuard(),
                ...(process.env.CI ? [] : [visualizer({ filename: "stats.html", open: true })]),
            ],
        },
    },
    test: {
        environment: "jsdom",
        globals: true,
        setupFiles: ["./src/__tests__/setup.ts"],
        // Vitest sizes its worker pool from `os.availableParallelism()` and
        // leaves a core spare, which on a 2-vCPU CI runner means exactly ONE
        // worker — the suite runs serially there while using ~6 workers on a
        // dev machine. That single fact was most of a 10-minute CI job for
        // 44 seconds of local work.
        //
        // Measured on this suite, pinned to 2 CPUs (`taskset -c 0,1`):
        //   1 worker (the default)  214s
        //   2 workers               148s
        //   4 workers               407s
        //
        // So: always allow both cores, and never oversubscribe. Going past
        // the core count is far worse than serial, because each worker builds
        // its own jsdom and module graph (`isolate` is on — it has to be, 76
        // files fail without it) and they thrash. The floor of 2 is what CI
        // gains; above that this is the default a dev machine already had.
        maxWorkers: Math.max(2, availableParallelism() - 1),
        coverage: {
            provider: "v8",
            reporter: ["text-summary", "lcov"],
            // Collect-and-report only (no thresholds at baseline). Scope to
            // the targeted, testable layers; ratchet per-glob thresholds in
            // later once a green coverage baseline lands.
            include: [
                "src/services/**",
                "src/db/repositories/**",
                "src/db/services/**",
                "src/db/utils/**",
                "src/utils/**",
                "src/hooks/**",
                "src/context/**",
            ],
            exclude: [
                "src/__tests__/**",
                "src/types/**",
                "src/i18n/**",
                "src/lp/**",
                "src/theme/**",
                "src/assets/**",
                "src/main.tsx",
                "src/App.tsx",
                "src/db/workers/*Worker.ts",
                "**/*.d.ts",
            ],
        },
    },
});
