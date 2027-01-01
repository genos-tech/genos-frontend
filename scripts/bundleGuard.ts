import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import type { Plugin } from "vite";

// Build-time guard on the entry's critical path.
//
// WHY THIS EXISTS: `vendor-editor` (BlockNote/Yjs/Hocuspocus/Shiki, ~720 kB
// gzip) has been removed from the initial critical path TWICE — PR #33, then
// again in PR #196 — and re-attached itself both times. Each regression was a
// single innocuous static import in a feature PR, invisible in review, and
// silent at runtime: nothing breaks, the app just downloads three quarters of
// a megabyte it never uses. Reviews do not catch this. A build does.
//
// Two checks with deliberately different severities (and one report, below them):
//
//   1. STRUCTURAL (hard failure). A chunk that is supposed to be lazy must not
//      appear in the entry's transitive STATIC imports. This cannot trip
//      spuriously — if vendor-editor is reachable statically from the entry,
//      that is a bug every time, and the fix is small (find the edge, make it
//      dynamic or split the module). Escape hatch below for emergencies.
//
//   2. BUDGET (fails CI, warns elsewhere). Total gzip of the critical path.
//      With `ENFORCE_BUNDLE_BUDGET=1`, which only `frontend-build` in ci.yml
//      sets, going over fails the build. Everywhere else it warns: Railway runs
//      the same `npm run build`, and a size threshold must not be what stops a
//      production deploy (a hotfix, a rollback). It only warned everywhere until
//      MIP-2716, and the path went from 738 to 863 kB without anyone seeing it.
//
// The report (MIP-4007): the path also filled up a few hundred bytes at a time, and each change
// looked fine until the one that went over. So the build warns while there is still room, and a
// pull request's build says what that change itself adds compared with `main` (`FIRST_LOAD_BASE`
// and `FIRST_LOAD_OUT`, set in ci.yml). Neither fails a build.

// Chunks that must never be statically reachable from the entry. Names come
// from `manualChunks` in vite.config.ts. Add to this list when you split a
// heavy dependency out — that is what keeps it split.
const MUST_STAY_LAZY = [
    "vendor-editor", // BlockNote + Yjs + Hocuspocus + Shiki
    "vendor-emoji", // emoji-mart + its data
    "vendor-dnd", // @hello-pangea/dnd
];

// Dialogs a person has to ask for, each fetched on its own (MIP-3022). A static
// import of one from anything on the entry's path puts it, and what only it uses,
// back with no visible symptom.
export const DIALOGS_OFF_PATH = [
    "src/features/admin/components/modals/ModalTeamProfile.tsx",
    "src/components/layout/HistoryModal.tsx",
    "src/components/layout/MentionGroupEditor.tsx",
    "src/features/integrations/components/CalendarEventModal.tsx",
    "src/features/admin/components/modals/ModalUserProfile.tsx",
    // Whole screens reached now and then (src/features/admin/authScreens.ts, MIP-3909).
    "src/features/admin/components/AcceptInviteHandler.tsx",
    "src/features/admin/components/AppReturnPage.tsx",
    "src/features/admin/components/joinTeamFrom.tsx",
    "src/features/admin/components/OAuthConsentPage.tsx",
    "src/features/admin/components/OAuthSuccessHandler.tsx",
    "src/features/admin/components/ResetPasswordForm.tsx",
    "src/features/admin/components/VerifyEmailHandler.tsx",
];

export const dialogsOnPath = (moduleIds: string[]): string[] =>
    DIALOGS_OFF_PATH.filter((dialog) =>
        moduleIds.some((id) => id.replace(/\\/g, "/").endsWith(`/${dialog}`))
    );

// Ceiling for entry + transitive static imports + CSS, gzipped. Measured at
// 733 kB when it became enforced (MIP-2716). Over it, first move what the first
// screen does not need off the path; English strings go in a section
// (src/i18n/sections). Raising the number is a decision, not a fix.
const CRITICAL_PATH_BUDGET_KB = 760;
// With less room than this under the budget, the build warns.
const ROOM_WARNING_KB = 10;
// A change that adds more than this to the critical path is warned about.
const CHANGE_WARNING_KB = 1;

// Emergency override. If you ever genuinely need to ship with a guard
// violation, set SKIP_BUNDLE_GUARD=1 — but prefer fixing the edge: every
// occurrence so far has been a one-line import, not a design constraint.
const skip = () => process.env.SKIP_BUNDLE_GUARD === "1";

export const judgeBudget = (
    kb: number,
    enforce: boolean
): { level: "ok" | "warn" | "error"; message: string } => {
    const summary = `[bundle-guard] critical path: ${kb.toFixed(1)} kB gzip (budget ${CRITICAL_PATH_BUDGET_KB} kB)`;
    if (kb <= CRITICAL_PATH_BUDGET_KB - ROOM_WARNING_KB) return { level: "ok", message: summary };
    if (kb <= CRITICAL_PATH_BUDGET_KB) {
        return {
            level: "warn",
            message:
                `${summary}: only ${(CRITICAL_PATH_BUDGET_KB - kb).toFixed(1)} kB of room left. ` +
                `Make room before a change goes over.`,
        };
    }
    return {
        level: enforce ? "error" : "warn",
        message:
            `${summary}: OVER BUDGET by ${(kb - CRITICAL_PATH_BUDGET_KB).toFixed(1)} kB. ` +
            `Find what joined the entry chunk and load it with the screen that needs it ` +
            `(dynamic import(), or a section in src/i18n/sections for English strings).`,
    };
};

/** The critical path of one build: its size, and the source size of every module on it. */
export type FirstLoad = { commit: string; kb: number; modules: Record<string, number> };

/** What a change adds to the critical path, and the modules that grew most. */
export const judgeChange = (
    base: FirstLoad,
    now: FirstLoad,
    baseCommit?: string
): { level: "ok" | "warn"; message: string } => {
    const added = now.kb - base.kb;
    const grew = Object.entries(now.modules)
        .map(([id, size]) => [id, size - (base.modules[id] ?? 0)] as const)
        .filter(([, more]) => more > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([id, more]) => `${id} +${more}`);
    const against = base.commit ? ` at ${base.commit.slice(0, 9)}` : "";
    // The size of the change's own base is not always saved yet (its build may still run).
    const older = baseCommit && base.commit && base.commit !== baseCommit;
    return {
        level: added > CHANGE_WARNING_KB ? "warn" : "ok",
        message:
            `[bundle-guard] this change: ${added < 0 ? "" : "+"}${added.toFixed(1)} kB gzip ` +
            `on the critical path (main${against}: ${base.kb.toFixed(1)} kB)` +
            (grew.length ? `. Grew most, in source bytes: ${grew.join(", ")}` : "") +
            (older
                ? ". That is not the base of this change, so other merges may be counted too"
                : ""),
    };
};

/** The chunks among `files` whose own static imports lead back to them. */
export const inImportCycle = (imports: Map<string, string[]>, files: string[]): string[] =>
    files.filter((file) => {
        const seen = new Set<string>();
        const queue = [...(imports.get(file) ?? [])];
        while (queue.length) {
            const next = queue.pop()!;
            if (next === file) return true;
            if (seen.has(next)) continue;
            seen.add(next);
            queue.push(...(imports.get(next) ?? []));
        }
        return false;
    });

// On a GitHub runner a `::warning::` line is shown on the pull request's checks page, where a
// line of the build log is not read.
const annotate = (level: "notice" | "warning", message: string) => {
    if (process.env.GITHUB_ACTIONS !== "true") return;
    console.log(`::${level} title=First load::${message}`);
    const summary = process.env.GITHUB_STEP_SUMMARY;
    if (summary) appendFileSync(summary, `${message}\n\n`);
};

export const bundleGuard = (): Plugin => ({
    name: "bundle-guard",
    apply: "build",
    generateBundle(_options, bundle) {
        const chunks = Object.entries(bundle).filter(([, c]) => c.type === "chunk") as [
            string,
            Extract<(typeof bundle)[string], { type: "chunk" }>,
        ][];

        const entry = chunks.find(([, c]) => c.isEntry);
        if (!entry) return;

        // Walk static imports transitively — this mirrors exactly what Vite
        // emits as <link rel="modulepreload"> in index.html, i.e. what the
        // browser must fetch before the app can run.
        const byFile = new Map(chunks);
        const reachable = new Set<string>();
        const queue = [entry[0]];
        while (queue.length) {
            const file = queue.shift()!;
            for (const dep of byFile.get(file)?.imports ?? []) {
                if (reachable.has(dep)) continue;
                reachable.add(dep);
                queue.push(dep);
            }
        }

        // --- 1. structural ---
        const leaked = [...reachable]
            .map((file) => ({ file, name: byFile.get(file)?.name }))
            .filter((c) => c.name && MUST_STAY_LAZY.includes(c.name));

        if (leaked.length) {
            const detail = leaked.map((c) => `  - ${c.name} (${c.file})`).join("\n");
            const message =
                `chunk(s) that must stay lazy are statically reachable from the ` +
                `entry:\n${detail}\n\n` +
                `Something now imports one of these at module scope on a path ` +
                `reachable from main.tsx, so every page load — including signin — ` +
                `downloads and executes it.\n\n` +
                `To find the edge: add a Rollup plugin that BFSes ` +
                `this.getModuleInfo(id).importedIds from the entry facade and ` +
                `prints the shortest path to a module in the offending chunk. ` +
                `Chunk-level imports tell you an edge exists; only the module ` +
                `walk names the source file.\n\n` +
                `Usual fixes: make the import dynamic (await import()) if it is ` +
                `on an async path, or split the module if it serves both an eager ` +
                `and a lazy audience — both past regressions were the latter.`;
            if (skip()) {
                this.warn(`[bundle-guard] SKIPPED — ${message}`);
            } else {
                this.error(`[bundle-guard] ${message}`);
            }
        }

        // --- 1b. Shiki grammars and themes stay out of the lazy vendor chunks (MIP-1604) ---
        // Code blocks are coloured by `import()`ing one grammar per language. A `manualChunks`
        // rule that pins `@shikijs` into `vendor-editor` again would put all ~360 grammars
        // (3.4 MB raw) into the chunk every note, task body and chat message loads, with no
        // visible symptom. That is a hard failure for the same reason as 1.
        const pinnedShiki = chunks
            .filter(([, c]) => c.name && MUST_STAY_LAZY.includes(c.name))
            .flatMap(([file, c]) =>
                Object.keys(c.modules)
                    .filter((id) => /[\\/]@shikijs[\\/](langs-precompiled|themes)[\\/]/.test(id))
                    .slice(0, 1)
                    .map((id) => `  - ${c.name} (${file}) holds ${id}`)
            );
        if (pinnedShiki.length) {
            const message =
                `Shiki grammars/themes are pinned into a vendor chunk:\n${pinnedShiki.join("\n")}\n\n` +
                `They must be dynamic-import chunks of their own (see the @shikijs rule in ` +
                `manualChunks, vite.config.ts), or every editor downloads every grammar.`;
            if (skip()) {
                this.warn(`[bundle-guard] SKIPPED — ${message}`);
            } else {
                this.error(`[bundle-guard] ${message}`);
            }
        }

        // --- 1b2. the chunks that load apart import nobody that imports them back (MIP-4007) ---
        // Two chunks that import each other run in an order where one reads the other's values
        // before they exist. The build and the tests pass, and the screen does not open: it
        // happened to vendor-editor and the code-block helper when the library chunks were split.
        const apart = chunks
            .filter(
                ([, c]) => c.name && (MUST_STAY_LAZY.includes(c.name) || c.name.endsWith("-late"))
            )
            .map(([file]) => file);
        const looped = inImportCycle(new Map(chunks.map(([file, c]) => [file, c.imports])), apart);
        if (looped.length) {
            const message =
                `chunk(s) that load apart are in an import cycle:\n` +
                `${looped.map((file) => `  - ${file} imports ${byFile.get(file)?.imports.join(", ")}`).join("\n")}\n\n` +
                `Screens that need one of them can fail to open. Keep the modules of one library ` +
                `in one chunk with no app module in it (manualChunks and codeSplitting, ` +
                `vite.config.ts).`;
            if (skip()) {
                this.warn(`[bundle-guard] SKIPPED — ${message}`);
            } else {
                this.error(`[bundle-guard] ${message}`);
            }
        }

        // --- 1c. posthog-js stays off the critical path (MIP-1605) ---
        // ~120 kB gzip that nothing needs to render. `services/analytics.ts` is the one
        // place allowed to load it, with a dynamic `import()` that is not awaited. A
        // static `import posthog from "posthog-js"` anywhere on the entry's path puts it
        // back with no visible symptom. Hard failure, like 1 and 1b.
        const posthogOnPath = [entry[0], ...reachable].flatMap((file) =>
            Object.keys(byFile.get(file)?.modules ?? {})
                .filter((id) => /[\\/]node_modules[\\/](posthog-js|@posthog)[\\/]/.test(id))
                .slice(0, 1)
                .map((id) => `  - ${file} holds ${id}`)
        );
        if (posthogOnPath.length) {
            const message =
                `posthog-js is statically reachable from the entry:\n${posthogOnPath.join("\n")}\n\n` +
                `Import posthog-js only via services/analytics.ts, which loads it with a ` +
                `dynamic import() that main.tsx does not await.`;
            if (skip()) {
                this.warn(`[bundle-guard] SKIPPED — ${message}`);
            } else {
                this.error(`[bundle-guard] ${message}`);
            }
        }

        // --- 1d. LiveKit stays off the critical path (MIP-3532) ---
        // Only `features/huddle/huddleRoom.ts` imports it, and that is fetched when a person opens
        // a huddle. Hard failure, like the others.
        const livekitOnPath = [entry[0], ...reachable].flatMap((file) =>
            Object.keys(byFile.get(file)?.modules ?? {})
                .filter((id) => /[\\/]node_modules[\\/](livekit-client|@livekit)[\\/]/.test(id))
                .slice(0, 1)
                .map((id) => `  - ${file} holds ${id}`)
        );
        if (livekitOnPath.length) {
            const message =
                `livekit-client is statically reachable from the entry:\n${livekitOnPath.join("\n")}\n\n` +
                `Reach the call through features/huddle/huddle.ts, which loads it with a dynamic ` +
                `import() on the first click.`;
            if (skip()) {
                this.warn(`[bundle-guard] SKIPPED — ${message}`);
            } else {
                this.error(`[bundle-guard] ${message}`);
            }
        }

        // --- 1d. click-to-open dialogs stay off the critical path (MIP-3022) ---
        const eagerDialogs = dialogsOnPath(
            [entry[0], ...reachable].flatMap((file) =>
                Object.keys(byFile.get(file)?.modules ?? {})
            )
        );
        if (eagerDialogs.length) {
            const message =
                `dialog(s) that load when opened are statically reachable from the entry:\n` +
                `${eagerDialogs.map((file) => `  - ${file}`).join("\n")}\n\n` +
                `Open them through their preloadableLazy wrapper, and import only types ` +
                `from the dialog's own module.`;
            if (skip()) {
                this.warn(`[bundle-guard] SKIPPED — ${message}`);
            } else {
                this.error(`[bundle-guard] ${message}`);
            }
        }

        // --- 2. budget ---
        let bytes = 0;
        const gz = (source: string | Uint8Array) =>
            gzipSync(typeof source === "string" ? Buffer.from(source) : Buffer.from(source), {
                level: 9,
            }).length;

        for (const file of [entry[0], ...reachable]) {
            const chunk = byFile.get(file);
            if (chunk) bytes += gz(chunk.code);
        }
        // Stylesheets block first paint too, so they count. Only the entry's
        // own CSS is render-blocking; async chunks' CSS loads with them.
        let styleBytes = 0;
        for (const [file, asset] of Object.entries(bundle)) {
            if (asset.type === "asset" && file.endsWith(".css") && file.includes("/index-")) {
                bytes += gz(asset.source);
                styleBytes += asset.source.length;
            }
        }

        // --- 3. what this change adds (MIP-4007) ---
        // Before the budget: an over-budget build should still say what took it over.
        const modules = [entry[0], ...reachable].flatMap((file) =>
            Object.entries(byFile.get(file)?.modules ?? {}).map(
                ([id, info]) => [id.replace(`${process.cwd()}/`, ""), info.renderedLength] as const
            )
        );
        const now: FirstLoad = {
            commit: process.env.GITHUB_SHA ?? "",
            kb: bytes / 1024,
            modules: Object.fromEntries([...modules, ["the stylesheet", styleBytes]]),
        };
        const {
            FIRST_LOAD_BASE: baseFile,
            FIRST_LOAD_BASE_COMMIT: baseCommit,
            FIRST_LOAD_OUT: outFile,
        } = process.env;
        if (baseFile && existsSync(baseFile)) {
            try {
                const base = JSON.parse(readFileSync(baseFile, "utf8"));
                const change = judgeChange(base, now, baseCommit);
                if (change.level === "warn") this.warn(change.message);
                else console.log(change.message);
                annotate(change.level === "warn" ? "warning" : "notice", change.message);
            } catch (error) {
                // A report: a saved size that cannot be read never fails a build.
                this.warn(`[bundle-guard] could not compare with ${baseFile}: ${error}`);
            }
        }
        if (outFile) writeFileSync(outFile, JSON.stringify(now));

        const verdict = judgeBudget(bytes / 1024, process.env.ENFORCE_BUNDLE_BUDGET === "1");
        if (verdict.level === "warn") annotate("warning", verdict.message);
        if (verdict.level === "error" && !skip()) this.error(verdict.message);
        else if (verdict.level === "ok") console.log(verdict.message);
        else this.warn(verdict.message);
    },
});
