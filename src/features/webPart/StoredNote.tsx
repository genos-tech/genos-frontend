/**
 * The phone's copy of a note, drawn over its page while that loads (MIP-4015): an editor of its
 * own, read-only, with no shared document behind it. Nothing in it is typed, sent or saved, so an
 * old copy can never be written over a newer note. It is laid out as the note page is
 * (`GenosNoteEditor`), and goes when the page has its own text, or says why it has none.
 *
 * No stylesheet is imported here: it is drawn with those of the note page, which is loaded first
 * (`storedNote.ts`). Importing them again moved them into the web's first load.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PartialBlock } from "@blocknote/core";
import { BlockNoteView } from "@blocknote/mantine";
import { BlockNoteViewEditor, createReactInlineContentSpec } from "@blocknote/react";
import { Box, FormControl } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";

import { useBlockNoteDictionary } from "../../components/editors/blockNoteI18n";
import { createGenosSchema } from "../../components/editors/genos/genosSchema";
import { useGenosEditor } from "../../components/editors/genos/useGenosEditor";
import { CreateMentionGroupSpec } from "../../components/editors/Mention";
import { mentionChipSx } from "../../components/editors/mentionHelpers";
import { USER_OTHER_PALETTE } from "../../components/editors/mentionPalettes";
import { PersonChipName } from "../../components/editors/PersonChipName";
import { MENTION_SPEC_CONFIG } from "../../components/editors/schemaSpecConfigs";
import { Spinner } from "../../components/ui/feedback/Skeleton";
import { InlineTitleEdit } from "../../components/ui/fields/InlineTitleEdit";
import { useIsMobile } from "../../hooks/common/useIsMobile";
import { useTranslation } from "../../i18n";
import type { NoteCopy } from "./storedNote";
import { withoutProtectedFiles } from "./storedNoteBlocks";
import { whenDrawn } from "./tellWhenDrawn";
import { tellApp } from "./webPart";

/** The page is waited for as long as the person looks at the copy. */
const WAIT_MS = 2 ** 31 - 1;
/** The page is normally there before this: then no sign of waiting is seen. */
const SIGN_AFTER_MS = 1_000;

/**
 * The scheme the page will have: a screen of the phone app follows the phone unless one was chosen
 * here (`useThemePreference`). The page has not set it yet when the copy is drawn.
 */
const pageScheme = (): "light" | "dark" => {
    const chosen = localStorage.getItem("genos-theme-preference");
    if (chosen === "light" || chosen === "dark") return chosen;
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
};

/** A person's chip as in the note, without the profile a tap opens there: that needs a sign-in. */
const personChip = () =>
    createReactInlineContentSpec(MENTION_SPEC_CONFIG, {
        render: (props) => (
            <Box sx={mentionChipSx(USER_OTHER_PALETTE)}>
                <PersonChipName
                    name={props.inlineContent.props.userName}
                    palette={USER_OTHER_PALETTE}
                />
            </Box>
        ),
    });

/** The note page's scroller: the editor itself (App.css). */
const scroller = (inCopy: boolean): Element | undefined =>
    [...document.querySelectorAll(".bn-editor")].find(
        (editor) => !!editor.closest("[data-stored-note]") === inCopy
    );

export const StoredNote = ({ copy, onDone }: { copy: NoteCopy; onDone: () => void }) => {
    const { t } = useTranslation();
    const { setMode } = useColorScheme();
    const [scheme] = useState(pageScheme);
    useLayoutEffect(() => setMode(scheme), [scheme, setMode]);
    const isMobile = useIsMobile();
    const titleRef = useRef<HTMLInputElement>(null);
    const [waited, setWaited] = useState(false);
    const [body] = useState(() => withoutProtectedFiles(copy.body) as PartialBlock[]);
    const [schema] = useState(() =>
        createGenosSchema({ mention: personChip(), mentionGroup: CreateMentionGroupSpec() })
    );
    const editor = useGenosEditor({
        surface: "preview",
        schema,
        dictionary: useBlockNoteDictionary(),
        initialContent: body,
    });

    useEffect(() => {
        let frame = 0;
        const stop = whenDrawn(() => {
            // The page stands where the person has scrolled to.
            const read = scroller(true)?.scrollTop ?? 0;
            const page = scroller(false);
            if (page && read > 0) page.scrollTop = read;
            frame = requestAnimationFrame(onDone);
        }, WAIT_MS);
        return () => {
            stop();
            cancelAnimationFrame(frame);
        };
    }, [onDone]);

    useEffect(() => {
        // Two frames: one to paint, one to be sure. Then the app takes its cover off.
        let frame = requestAnimationFrame(() => {
            frame = requestAnimationFrame(() => tellApp({ type: "copy-shown" }));
        });
        const timer = setTimeout(() => setWaited(true), SIGN_AFTER_MS);
        return () => {
            cancelAnimationFrame(frame);
            clearTimeout(timer);
        };
    }, []);

    return (
        <Box
            className="note-editor-pool-fill"
            sx={{
                position: "fixed",
                inset: 0,
                // Over the waiting screen of the page below (`appWaiting.css`: 1400).
                zIndex: 1401,
                display: "flex",
                flexDirection: "column",
                backgroundColor: "background.body",
            }}
            // Read only: a link or a chip leads nowhere from a copy.
            onClickCapture={(event) => {
                event.preventDefault();
                event.stopPropagation();
            }}
        >
            <Box
                sx={{
                    display: "flex",
                    flexDirection: "column",
                    paddingX: "5px",
                    paddingBottom: "5px",
                    width: "100%",
                    flex: 1,
                    minHeight: 0,
                }}
            >
                <Box className={`bn-note-body-box-${scheme}`} sx={{ position: "relative" }}>
                    <Box
                        sx={{
                            position: "absolute",
                            top: 4,
                            minHeight: 40,
                            left: "var(--note-body-start, 50px)",
                            right: 12,
                            zIndex: 100,
                            "@media (pointer: coarse)": { top: 8, minHeight: 44 },
                            display: "flex",
                            alignItems: "center",
                            gap: 1,
                        }}
                    >
                        {/* The page's own field, so that it looks the same; `inert`: not to type in. */}
                        <FormControl sx={{ flex: 1, minWidth: 0, justifyContent: "center" }} inert>
                            <InlineTitleEdit
                                ariaLabel={t.notes.editor.titlePlaceholder}
                                inputRef={titleRef}
                                level={isMobile ? "h3" : "h2"}
                                placeholder={t.notes.editor.titlePlaceholder}
                                value={copy.title}
                                variant="field"
                                onCommit={() => {}}
                            />
                        </FormControl>
                        {waited && <Spinner label={t.notes.editor.loadingNote} />}
                    </Box>
                    <BlockNoteView
                        className="bn-box"
                        comments={false}
                        editable={false}
                        editor={editor as never}
                        emojiPicker={false}
                        filePanel={false}
                        formattingToolbar={false}
                        linkToolbar={false}
                        renderEditor={false}
                        sideMenu={false}
                        slashMenu={false}
                        tableHandles={false}
                        theme={scheme}
                        data-changing-font-demo
                    >
                        <div className="bn-editor-with-sidebar">
                            <div className="bn-editor-section">
                                <BlockNoteViewEditor />
                            </div>
                        </div>
                    </BlockNoteView>
                </Box>
            </Box>
        </Box>
    );
};
