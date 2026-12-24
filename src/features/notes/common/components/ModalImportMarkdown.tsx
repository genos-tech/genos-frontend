import { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import UploadFileRoundedIcon from "@mui/icons-material/UploadFileRounded";
import {
    Button,
    FormControl,
    FormLabel,
    Input,
    Stack,
    Tab,
    TabList,
    Tabs,
    Typography,
} from "@mui/joy";
import Autocomplete, { createFilterOptions } from "@mui/joy/Autocomplete";
import { useTheme } from "@mui/joy/styles";

import { ModalFrame } from "../../../../components/ui/modal/ModalFrame";
import { useOptionalAccessToken } from "../../../../context/authState";
import { useLatestRef } from "../../../../hooks/common/useLatestRef";
import { useTokenSession } from "../../../../hooks/common/useTokenSession";
import { NoteManagementState } from "../../../../hooks/notes/useNoteManagement";
import { fmt, useTranslation } from "../../../../i18n";
import { resolveHtmlNoteLimit, type HtmlNoteLimit } from "../../../../services/htmlNoteLimits";
import { resolveUploadLimitBytes } from "../../../../services/uploadLimit";
import { UserProps } from "../../../../types/admin";
import { TaskNoteProps } from "../../../../types/notes";
import { decodeTextBytes } from "../../../../utils/decodeText";
import { fetchMediaText } from "../../../../utils/downloadUtils";
import { formatBytes } from "../../../../utils/uploadLimits";
import { canBuyHere } from "../../../webPart/webPart";
import type { DataUriImageWarning } from "../services/importDataUriImages";
import {
    htmlTitleOf,
    importHtmlNote,
    isHtmlFileName,
    type HtmlImportTarget,
    type HtmlImportWarning,
} from "../services/importHtmlNote";
import {
    buildChatNoteDestinations,
    buildTaskNoteDestinations,
    chatDestinationKey,
    flattenFolders,
    projectNoteDestination,
    taskDestinationKey,
    type DestinationOption,
} from "../services/noteImportDestinations";
import { markdownToNoteBlocks, titleFromFilename } from "../services/noteMarkdown";
import type { ImportDestination } from "../services/runFolderImport";
import { htmlWarningText } from "../utils/htmlImportWarnings";
import {
    AttachmentDestination,
    AttachmentDestinationPicker,
    AttachmentDestinationSelection,
} from "./AttachmentDestinationPicker";
import { FolderImportPanel } from "./FolderImportPanel";

/** Where the imported note gets created — mirrors the surface the ⋮ menu
 *  was opened from, and seeds the destination picker. */
export type ImportMarkdownContext =
    | { kind: "my"; folderId?: number | null }
    | { kind: "task"; projectId: number; taskId: number | null }
    | {
          kind: "chat";
          chatType: number;
          chatId: number;
          isThread: boolean;
          threadId: number;
      };

/** A file that is already uploaded somewhere (a chat message or a task
 *  attachment) and should be imported without a local file pick. */
export type ImportInitialFile = {
    /** Where to fetch the text from (authenticated, see `fetchMediaText`). */
    url: string;
    /** Original file name: the default note title comes from it. */
    name: string;
    /** Preselected destination in the picker. Omitted = My Notes. */
    defaultDestination?: AttachmentDestination;
};

interface Props {
    open: boolean;
    onClose: () => void;
    context: ImportMarkdownContext;
    useNM: Pick<
        NoteManagementState,
        | "chatNoteMeta"
        | "ensureNoteLists"
        | "getChatNoteMeta"
        | "getMyNoteFolders"
        | "getMyNoteMeta"
        | "getTaskNoteMeta"
        | "getTeamNoteFolders"
        | "getTeamNoteMeta"
        | "handleCreateNewChatNote"
        | "handleCreateNewMyNote"
        | "handleCreateNewTaskNote"
        | "loadNote"
        | "myNoteFolders"
        | "setCurrentNoteType"
        | "taskNoteMeta"
        | "teamNoteFolders"
    >;
    /** Owner of the created notes, and the uploader of record for any
     *  images a folder import brings over. */
    myself: UserProps;
    /** Lift above the UrlLinkModal when the header is modal-hosted —
     *  same convention as every other note-header dialog. */
    hostZIndex?: number;
    /** Show the destination picker (note headers, where "somewhere else"
     *  is a reasonable ask). Opened from a sidebar folder row the
     *  destination IS that folder, so the picker is suppressed and
     *  `context` is used verbatim. */
    allowDestinationChange?: boolean;
    /** Task context only. Create the note without opening a notes-page
     *  tab, for a host (the modal-hosted task preview) that shows it
     *  itself through `onTaskNoteCreated`. */
    skipOpenTab?: boolean;
    /** Task context only: called with the note once it exists. */
    onTaskNoteCreated?: (note: TaskNoteProps) => void;
    /** Import an already-uploaded file (an attachment). The file chooser
     *  and folder mode are replaced by a destination picker that offers
     *  every kind of note (My, Team folder, Task, Chat). Seeded inside
     *  the `[open]` effect so it survives the per-open reset. */
    initialFile?: ImportInitialFile | null;
}

/** Value of the my-notes "unfiled" row. */
const MY_ROOT_KEY = "root";

// Cap the rendered rows — the popper has no virtualization, and a big
// workspace can have thousands of tasks. Typing narrows it; the cap only
// bites on an empty/very broad query.
const filterDestinations = createFilterOptions<DestinationOption>({
    limit: 100,
    stringify: (option) => option.label,
});

/**
 * "Import Markdown…" dialog: pick a local .md file, confirm the note
 * title (defaults to the file name) and — for my-notes — the destination
 * folder, then create a new note whose body is the parsed markdown.
 *
 * Creation goes through the existing `handleCreateNew*Note` orchestration
 * (with `opts.title` / `opts.body` overrides), so the new note opens in a
 * tab and lands in the sidebar exactly like a hand-created one.
 */
export const ModalImportMarkdown = ({
    open,
    onClose,
    context,
    useNM,
    myself,
    hostZIndex,
    allowDestinationChange = false,
    skipOpenTab = false,
    onTaskNoteCreated,
    initialFile = null,
}: Props) => {
    const { t } = useTranslation();
    const theme = useTheme();
    // Optional rather than `useAuth`: this dialog is rendered from the
    // sidebar and three headers, and losing all of them to a missing
    // provider would be a poor trade for a mode that can simply not be
    // offered without a token.
    const accessToken = useOptionalAccessToken();
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Only my-notes (personal and team alike) have folders to recreate a
    // tree in; a task or chat note has exactly one home.
    const attachmentMode = initialFile != null;
    const canImportFolder = context.kind === "my" && accessToken != null && !attachmentMode;
    const [mode, setMode] = useState<"file" | "folder">("file");
    // Resolved once the folder tab is opened, so oversize images are
    // skipped locally instead of each one costing a 413.
    const [uploadLimitBytes, setUploadLimitBytes] = useState<number | null>(null);

    const [fileName, setFileName] = useState<string | null>(null);
    const [fileText, setFileText] = useState<string | null>(null);
    const [title, setTitle] = useState("");
    // Selected destination as the picker's option key — a folder id (or
    // `root`) on my-notes, a task/chat anchor key elsewhere. Seeded from
    // `context` on open, so confirming without touching the picker
    // imports into the surface the dialog was opened from.
    const [destinationKey, setDestinationKey] = useState<string | null>(null);
    const [importing, setImporting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // Attachment mode: the picked destination, and the "where" text of a
    // finished import (shown instead of closing, so it is not silent).
    const [attachmentPick, setAttachmentPick] = useState<AttachmentDestinationSelection | null>(
        null
    );
    const [importedTo, setImportedTo] = useState<string | null>(null);
    // Images left out of an imported note (too large for the plan,
    // undecodable, refused): shown after the import instead of closing,
    // one line per image, so nothing is silent (MIP-1946).
    const [imageWarnings, setImageWarnings] = useState<DataUriImageWarning[] | null>(null);
    const [fileLoading, setFileLoading] = useState(false);
    // `.html` import (MIP-2215). `htmlLimit` says whether the server has HTML notes on and what the
    // plan allows; the picked file is a page, not markdown, when `fileIsHtml`; `htmlWarnings` is what
    // the scan found in a page that WAS imported (shown instead of closing, like the image warnings).
    const [htmlLimit, setHtmlLimit] = useState<HtmlNoteLimit>({ enabled: false });
    const [fileIsHtml, setFileIsHtml] = useState(false);
    const [htmlWarnings, setHtmlWarnings] = useState<HtmlImportWarning[] | null>(null);

    // Fresh state per open, seeded from `context`.
    //
    // Only `open` re-runs it, on purpose. The note header mounts
    // this dialog continuously and rebuilds its `context` object literal
    // every render, so listing it here would re-run this reset on any
    // unrelated parent re-render — wiping the file and title the user had
    // already chosen, mid-dialog. The effect reads the current context and
    // attachment through a ref when `open` flips.
    const seedRef = useLatestRef({ context, initialFile });
    useEffect(() => {
        const { context, initialFile } = seedRef.current;
        if (open) {
            setFileName(null);
            setFileText(null);
            setTitle("");
            setDestinationKey(
                context.kind === "task"
                    ? taskDestinationKey(context.projectId, context.taskId)
                    : context.kind === "chat"
                      ? chatDestinationKey(
                            context.chatType,
                            context.chatId,
                            context.isThread,
                            context.threadId
                        )
                      : context.folderId != null
                        ? String(context.folderId)
                        : MY_ROOT_KEY
            );
            setImporting(false);
            setError(null);
            setMode("file");
            setImportedTo(null);
            setImageWarnings(null);
            setFileIsHtml(false);
            setHtmlWarnings(null);
            setAttachmentPick(null);
            // An attachment is seeded HERE, after the wipe above: the
            // reset would otherwise clear it on the very render that
            // opens the dialog.
            if (initialFile) {
                setFileName(initialFile.name);
                setTitle(titleFromFilename(initialFile.name));
            }
        }
    }, [open, seedRef]);

    // Fetch the attachment's text once per open.
    useEffect(() => {
        if (!open || !initialFile) return;
        let live = true;
        setFileLoading(true);
        void fetchMediaText(initialFile.url)
            .then((text) => {
                if (live) setFileText(text);
            })
            .catch(() => {
                if (live) setError(t.notes.importMd.readError);
            })
            .finally(() => {
                if (live) setFileLoading(false);
            });
        return () => {
            live = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, initialFile?.url]);

    // Whether `.html` is offered, and what the plan allows: asked afresh each time the dialog opens,
    // so an upgrade made in another tab shows at once. Off or failed reads as "not offered".
    const { getToken, sessionKey } = useTokenSession(accessToken);
    useEffect(() => {
        if (!open) return;
        let live = true;
        void resolveHtmlNoteLimit(getToken(), { fresh: true }).then((limit) => {
            if (live) setHtmlLimit(limit);
        });
        return () => {
            live = false;
        };
    }, [open, getToken, sessionKey]);

    useEffect(() => {
        // Folder mode needs it for its plan; the single-file import needs
        // it to leave an oversize embedded image out instead of costing a
        // 413.
        if (!open && mode !== "folder") return;
        let live = true;
        void resolveUploadLimitBytes(getToken()).then((bytes) => {
            if (live) setUploadLimitBytes(bytes);
        });
        return () => {
            live = false;
        };
    }, [open, mode, getToken, sessionKey]);

    // The destination picker reads the note lists, which load on demand (MIP-2725).
    const { ensureNoteLists } = useNM;
    useEffect(() => {
        if (open) ensureNoteLists();
    }, [open, ensureNoteLists]);

    // Task / chat destinations, keyed by their anchor. Only real tasks and
    // real chats can hold a note, so these lists carry no project or
    // chat-type root rows — see `noteImportDestinations`.
    const noTaskProjectId =
        context.kind === "task" && context.taskId == null ? context.projectId : null;
    const taskDestinations = useMemo(() => {
        if (context.kind !== "task") return [];
        const tasks = buildTaskNoteDestinations(useNM.taskNoteMeta, t);
        return noTaskProjectId == null
            ? tasks
            : [projectNoteDestination(noTaskProjectId, useNM.taskNoteMeta, t), ...tasks];
    }, [context.kind, noTaskProjectId, useNM.taskNoteMeta, t]);
    const chatDestinations = useMemo(
        () => (context.kind === "chat" ? buildChatNoteDestinations(useNM.chatNoteMeta, t) : []),
        [context.kind, useNM.chatNoteMeta, t]
    );

    // Rows for the picker. Only offered on the note-header path — opened
    // from a sidebar folder row the row IS the destination, for every
    // kind, so my-notes doesn't get a picker there either.
    const destinationOptions = useMemo<DestinationOption[]>(() => {
        if (!allowDestinationChange || attachmentMode) return [];
        if (context.kind === "my") {
            return [
                { key: MY_ROOT_KEY, label: t.notes.importMd.rootFolder },
                ...flattenFolders(useNM.myNoteFolders),
            ];
        }
        return context.kind === "task" ? taskDestinations : chatDestinations;
    }, [
        allowDestinationChange,
        attachmentMode,
        context.kind,
        useNM.myNoteFolders,
        taskDestinations,
        chatDestinations,
        t,
    ]);

    const selectedDestination = destinationOptions.find((o) => o.key === destinationKey) ?? null;

    // Which folder tree the import plants into. Personal and team folders
    // are different endpoints with different access rules, and the only
    // thing that distinguishes them here is whether the destination id
    // appears in the team list — the same test `handleCreateNewMyNote`
    // uses to decide which sidebar bucket a new note belongs to.
    const folderDestination = useMemo<ImportDestination>(() => {
        const folderId =
            destinationKey && destinationKey !== MY_ROOT_KEY ? Number(destinationKey) : null;
        const isTeam =
            folderId != null && useNM.teamNoteFolders.some((f) => f.folderId === folderId);
        return { kind: isTeam ? "team" : "personal", parentFolderId: folderId };
    }, [destinationKey, useNM.teamNoteFolders]);

    // The server is now the source of truth for a few hundred new rows,
    // and none of them went through the optimistic single-note path.
    const refreshAfterFolderImport = () => {
        if (folderDestination.kind === "team") {
            void useNM.getTeamNoteFolders();
            void useNM.getTeamNoteMeta();
        } else {
            void useNM.getMyNoteFolders();
            void useNM.getMyNoteMeta();
        }
    };

    const handleFilePicked = async (file: File) => {
        setError(null);
        try {
            // UTF-8, with a Shift-JIS fallback for legacy Japanese .txt files.
            const text = decodeTextBytes(await file.arrayBuffer());
            const asHtml = htmlLimit.enabled && isHtmlFileName(file.name);
            setFileName(file.name);
            setFileText(text);
            setFileIsHtml(asHtml);
            // Default the note title to the file name (a page's own <title> when it is a page);
            // keep any name the user already typed (they picked it deliberately).
            setTitle(
                (prev) => prev || (asHtml ? htmlTitleOf(text) : "") || titleFromFilename(file.name)
            );
        } catch {
            setError(t.notes.importMd.readError);
        }
    };

    // An HTML page is stored as a page, never parsed into blocks (MIP-2215). The server applies the
    // plan, the size and the rate; this only says up front what it can know, so a Free member or a page
    // over the limit is told before anything is sent.
    const notOnPlan = canBuyHere()
        ? t.notes.htmlImport.notOnPlan
        : t.notes.htmlImport.notOnPlanInApp;
    const htmlBytes = fileIsHtml && fileText != null ? new Blob([fileText]).size : 0;
    const htmlBlocker: string | null =
        !fileIsHtml || !htmlLimit.enabled
            ? null
            : htmlLimit.maxBytes == null
              ? notOnPlan
              : htmlBytes > htmlLimit.maxBytes
                ? fmt(t.notes.htmlImport.tooLarge, {
                      size: formatBytes(htmlBytes),
                      limit: formatBytes(htmlLimit.maxBytes),
                  })
                : null;

    const handleHtmlImport = async () => {
        if (fileText == null || !accessToken) return;
        // The picked destination when the user changed it, else the surface the dialog was opened from.
        let target: HtmlImportTarget;
        if (context.kind === "my") {
            target =
                folderDestination.kind === "team" && folderDestination.parentFolderId != null
                    ? { kind: "team", folderId: folderDestination.parentFolderId }
                    : { kind: "personal", folderId: folderDestination.parentFolderId };
        } else if (context.kind === "task") {
            const picked = taskDestinations.find((d) => d.key === destinationKey);
            target = {
                kind: "task",
                projectId: picked?.projectId ?? context.projectId,
                taskId: picked?.taskId ?? context.taskId,
            };
        } else {
            const picked = chatDestinations.find((d) => d.key === destinationKey);
            const isThread = picked?.isThread ?? context.isThread;
            const threadId = picked?.threadId ?? context.threadId;
            // The API keys chat notes on the v3 channel UUID; the legacy numeric typing of
            // `chatId` is not what travels at run time (see the attachment path below).
            target = {
                kind: "chat",
                chatId: String(picked?.chatId ?? context.chatId),
                threadId: isThread && threadId ? String(threadId) : null,
            };
        }
        const result = await importHtmlNote({
            accessToken,
            teamId: myself.teamId,
            html: fileText,
            title: title.trim(),
            target,
        });
        if (result.status === "not-on-plan") {
            setError(notOnPlan);
            return;
        }
        if (result.status === "refused") {
            // The server's words say what to do (size, count, rate, a folder that is not yours).
            setError(result.reason);
            return;
        }
        // The note exists on the server: bring the sidebar up to date and open it.
        const bucket =
            target.kind === "team"
                ? 8
                : target.kind === "task"
                  ? 2
                  : target.kind === "chat"
                    ? 3
                    : 1;
        if (target.kind === "team" || target.kind === "personal") {
            void useNM.getMyNoteMeta();
            void useNM.getTeamNoteMeta();
        } else if (target.kind === "task") {
            void useNM.getTaskNoteMeta();
        } else {
            void useNM.getChatNoteMeta();
        }
        useNM.setCurrentNoteType(bucket);
        void useNM.loadNote(bucket, result.noteId, -1);
        if (result.warnings.length > 0) {
            setHtmlWarnings(result.warnings);
            return;
        }
        onClose();
    };

    const handleImport = async () => {
        if (fileText == null || !title.trim()) return;
        setImporting(true);
        setError(null);
        if (!attachmentMode && fileIsHtml && htmlLimit.enabled) {
            try {
                await handleHtmlImport();
            } catch (e) {
                console.error("HTML import failed:", e);
                setError(t.notes.importMd.importError);
            } finally {
                setImporting(false);
            }
            return;
        }
        try {
            const body = await markdownToNoteBlocks(fileText);
            // Images embedded as `data:` URIs are uploaded as note files for
            // every destination, through the upload of its note kind.
            const warnings: DataUriImageWarning[] = [];
            const opts = {
                title: title.trim(),
                body,
                dataImages: {
                    uploadLimitBytes,
                    onReport: (r: { warnings: DataUriImageWarning[] }) =>
                        warnings.push(...r.warnings),
                },
            };
            if (attachmentMode) {
                if (!attachmentPick) return;
                const dest = attachmentPick.destination;
                if (dest.kind === "my" || dest.kind === "team") {
                    // `handleCreateNewMyNote` files the note in the team
                    // space when the folder is in the team list.
                    if (!(await useNM.handleCreateNewMyNote(null, dest.folderId, opts))) {
                        throw new Error("note was not created");
                    }
                } else if (dest.kind === "task") {
                    // The task host (modal-hosted preview) shows the note
                    // itself, but only for ITS task: any other task opens
                    // the usual notes tab.
                    const onHostTask =
                        context.kind === "task" &&
                        context.projectId === dest.projectId &&
                        context.taskId === dest.taskId;
                    const created = await useNM.handleCreateNewTaskNote(
                        null,
                        dest.projectId,
                        dest.taskId,
                        undefined,
                        skipOpenTab && onHostTask ? { ...opts, skipOpenTab: true } : opts
                    );
                    if (!created) throw new Error("task note was not created");
                    if (onHostTask) {
                        // The host takes the user to the note itself.
                        onTaskNoteCreated?.(created);
                        onClose();
                        return;
                    }
                } else {
                    // The API keys chat notes on the v3 channel UUID and
                    // derives the kind from the channel; the legacy
                    // numeric typing of these args is not what travels.
                    const created = await useNM.handleCreateNewChatNote(
                        null,
                        dest.chatType,
                        dest.channelId as unknown as number,
                        false,
                        0,
                        undefined,
                        opts
                    );
                    if (!created) throw new Error("chat note was not created");
                }
                setImportedTo(attachmentPick.label);
                if (warnings.length > 0) setImageWarnings(warnings);
                return;
            }
            if (context.kind === "my") {
                // `destinationKey` holds a folder id, or MY_ROOT_KEY for
                // unfiled. It was seeded from `context.folderId`, so an
                // untouched picker keeps the folder we were opened on.
                const folderId =
                    destinationKey && destinationKey !== MY_ROOT_KEY
                        ? Number(destinationKey)
                        : null;
                await useNM.handleCreateNewMyNote(null, folderId, opts);
                if (warnings.length > 0) {
                    setImageWarnings(warnings);
                    return;
                }
            } else if (context.kind === "task") {
                // The picked destination when the user changed it, else
                // the surface this dialog was opened from.
                const picked = taskDestinations.find((d) => d.key === destinationKey);
                const created = await useNM.handleCreateNewTaskNote(
                    null,
                    picked?.projectId ?? context.projectId,
                    picked?.taskId ?? context.taskId,
                    undefined,
                    skipOpenTab ? { ...opts, skipOpenTab: true } : opts
                );
                if (created) onTaskNoteCreated?.(created);
            } else {
                const picked = chatDestinations.find((d) => d.key === destinationKey);
                await useNM.handleCreateNewChatNote(
                    null,
                    picked?.chatType ?? context.chatType,
                    picked?.chatId ?? context.chatId,
                    picked?.isThread ?? context.isThread,
                    picked?.threadId ?? context.threadId,
                    undefined,
                    opts
                );
            }
            onClose();
        } catch (e) {
            console.error("Markdown import failed:", e);
            setError(t.notes.importMd.importError);
        } finally {
            setImporting(false);
        }
    };

    // The footer: each branch below that owns its buttons has them here (the
    // folder panel brings its own, inside the body).
    const cancelButton = (
        <Button color="neutral" disabled={importing} variant="plain" onClick={onClose}>
            {t.common.actions.cancel}
        </Button>
    );
    const warningList =
        imageWarnings != null && imageWarnings.length > 0 ? (
            <Stack spacing={0.5} sx={{ mt: 1.5 }}>
                <Typography level="body-sm" sx={{ fontWeight: 600 }}>
                    {fmt(t.notes.importMd.imagesLeftOut, {})}
                </Typography>
                <Stack component="ul" spacing={0.25} sx={{ m: 0, pl: 2.5 }}>
                    {imageWarnings.map((w) => (
                        <Typography key={w.index} component="li" level="body-sm">
                            {fmt(t.notes.importMd.imageWarning[w.reason], {
                                index: w.index,
                                size: formatBytes(w.bytes),
                                limit: formatBytes(uploadLimitBytes ?? 0),
                            })}
                        </Typography>
                    ))}
                </Stack>
            </Stack>
        ) : null;
    const htmlWarningList =
        htmlWarnings != null && htmlWarnings.length > 0 ? (
            <Stack component="ul" spacing={0.25} sx={{ m: 0, pl: 2.5 }}>
                {htmlWarnings.map((w) => (
                    <Typography key={w.code} component="li" level="body-sm">
                        {htmlWarningText(t, w)}
                    </Typography>
                ))}
            </Stack>
        ) : null;
    let actions: ReactNode = null;
    if ((imageWarnings != null || htmlWarnings != null) && !attachmentMode) {
        actions = <Button onClick={onClose}>{t.common.actions.close}</Button>;
    } else if (attachmentMode && initialFile) {
        actions =
            importedTo != null ? (
                <Button onClick={onClose}>{t.common.actions.close}</Button>
            ) : (
                <>
                    {cancelButton}
                    <Button
                        loading={importing}
                        disabled={
                            importing ||
                            fileText == null ||
                            !title.trim() ||
                            attachmentPick == null
                        }
                        onClick={handleImport}
                    >
                        {t.notes.importMd.importButton}
                    </Button>
                </>
            );
    } else if (!(mode === "folder" && accessToken)) {
        actions = (
            <>
                {cancelButton}
                <Button
                    loading={importing}
                    disabled={
                        importing || fileText == null || !title.trim() || htmlBlocker != null
                    }
                    onClick={handleImport}
                >
                    {t.notes.importMd.importButton}
                </Button>
            </>
        );
    }

    return (
        // Hosted in the UrlLinkModal note header the dialog sits one above its host
        // (as it always did); on a page it keeps Joy's modal layer. The destination
        // dropdown is a portaled listbox, which the frame lifts above the dialog.
        <ModalFrame
            actions={actions}
            open={open}
            size="md"
            title={htmlLimit.enabled ? t.notes.htmlImport.heading : t.notes.importMd.heading}
            zIndex={hostZIndex != null ? hostZIndex + 1 : theme.zIndex.modal}
            ownsListboxPopups
            onClose={onClose}
        >
            {/* Folders only exist under my-notes, so a task or chat
                    note gets the single-file dialog it has always had. */}
            {canImportFolder && imageWarnings == null && htmlWarnings == null && (
                <Tabs
                    size="sm"
                    sx={{ bgcolor: "transparent", mt: 1 }}
                    value={mode}
                    onChange={(_e, v) => setMode(v as "file" | "folder")}
                >
                    <TabList sx={{ borderRadius: "sm", p: 0.5 }} disableUnderline>
                        <Tab value="file" disableIndicator>
                            {t.notes.importMd.modeFile}
                        </Tab>
                        <Tab value="folder" disableIndicator>
                            {t.notes.importMd.modeFolder}
                        </Tab>
                    </TabList>
                </Tabs>
            )}

            {/* Destination, type-to-search. Every option is a real
                    folder, task or chat — a note can't live on a
                    project or on a "DM" / "GM" bucket, so those rows
                    have no entry here. Clearing the field is ignored
                    (a note always lands somewhere): the previous pick
                    stays selected. Shared by both modes: a folder
                    import needs a destination just as much. */}
            {destinationOptions.length > 0 &&
                imageWarnings == null &&
                htmlWarnings == null &&
                !importedTo && (
                    <FormControl sx={{ mt: 2 }}>
                        <FormLabel>{t.notes.importMd.folderLabel}</FormLabel>
                        <Autocomplete
                            filterOptions={filterDestinations}
                            getOptionLabel={(option) => option.label}
                            isOptionEqualToValue={(option, value) => option.key === value.key}
                            options={destinationOptions}
                            value={selectedDestination}
                            autoHighlight
                            onChange={(_e, v) => {
                                if (v) setDestinationKey(v.key);
                            }}
                        />
                    </FormControl>
                )}

            {attachmentMode && initialFile ? (
                importedTo != null ? (
                    <Stack spacing={2} sx={{ mt: 2 }}>
                        <Typography level="body-md">
                            {fmt(t.notes.importMd.importedTo, { where: importedTo })}
                        </Typography>
                        {warningList}
                    </Stack>
                ) : (
                    <Stack spacing={0} sx={{ mt: 1 }}>
                        <Typography level="body-sm" sx={{ wordBreak: "break-all" }}>
                            {fileLoading
                                ? fmt(t.notes.importMd.readingFile, { name: initialFile.name })
                                : initialFile.name}
                        </Typography>
                        {error && (
                            <Typography level="body-sm" sx={{ color: "danger.500", mt: 1 }}>
                                {error}
                            </Typography>
                        )}
                        <AttachmentDestinationPicker
                            accessToken={accessToken}
                            defaultDestination={initialFile.defaultDestination}
                            myself={myself}
                            useNM={useNM}
                            onChange={setAttachmentPick}
                        />
                        <FormControl sx={{ mt: 1.5 }} required>
                            <FormLabel>{t.notes.importMd.titleLabel}</FormLabel>
                            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
                        </FormControl>
                    </Stack>
                )
            ) : htmlWarnings != null ? (
                <Stack spacing={1} sx={{ mt: 2 }}>
                    <Typography level="body-md">
                        {t.notes.htmlImport.importedWithWarnings}
                    </Typography>
                    {htmlWarningList}
                </Stack>
            ) : imageWarnings != null ? (
                <Stack spacing={1} sx={{ mt: 2 }}>
                    <Typography level="body-md">
                        {t.notes.importMd.importedWithWarnings}
                    </Typography>
                    {warningList}
                </Stack>
            ) : mode === "folder" && accessToken ? (
                <FolderImportPanel
                    accessToken={accessToken}
                    destination={folderDestination}
                    htmlEnabled={htmlLimit.enabled}
                    myself={myself}
                    uploadLimitBytes={uploadLimitBytes}
                    onClose={onClose}
                    onImported={refreshAfterFolderImport}
                />
            ) : (
                <Stack spacing={2} sx={{ mt: 2 }}>
                    {error && (
                        <Typography level="body-sm" sx={{ color: "danger.500" }}>
                            {error}
                        </Typography>
                    )}

                    {/* Hidden native input; the button forwards the click.
                            .txt is accepted on purpose — plain text is valid
                            markdown and it saves a rename. */}
                    <input
                        ref={fileInputRef}
                        style={{ display: "none" }}
                        type="file"
                        accept={
                            htmlLimit.enabled
                                ? ".md,.markdown,.txt,.html,.htm"
                                : ".md,.markdown,.txt"
                        }
                        onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) void handleFilePicked(file);
                            // Allow re-picking the same file.
                            e.target.value = "";
                        }}
                    />
                    <Button
                        color="neutral"
                        startDecorator={<UploadFileRoundedIcon />}
                        variant="outlined"
                        onClick={() => fileInputRef.current?.click()}
                    >
                        {fileName ??
                            (htmlLimit.enabled
                                ? t.notes.htmlImport.chooseFile
                                : t.notes.importMd.chooseFile)}
                    </Button>

                    {htmlBlocker && (
                        <Typography level="body-sm" role="alert" sx={{ color: "danger.500" }}>
                            {htmlBlocker}
                        </Typography>
                    )}

                    <FormControl required>
                        <FormLabel>{t.notes.importMd.titleLabel}</FormLabel>
                        <Input value={title} onChange={(e) => setTitle(e.target.value)} />
                    </FormControl>
                </Stack>
            )}
        </ModalFrame>
    );
};
