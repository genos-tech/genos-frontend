import { useEffect, useMemo, useState } from "react";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import DriveFileRenameOutlineRoundedIcon from "@mui/icons-material/DriveFileRenameOutlineRounded";
import { Box, Button, Chip, IconButton, Input, Stack, Typography } from "@mui/joy";
import { useTheme } from "@mui/joy/styles";

import { useNoteModalHostZIndex } from "../../../components/modals/noteModalHostZIndex";
import { AppTooltip } from "../../../components/ui/AppTooltip";
import { ConfirmDialog } from "../../../components/ui/modal/ConfirmDialog";
import { ModalFrame } from "../../../components/ui/modal/ModalFrame";
import { useBusyAction } from "../../../hooks/common/useBusyAction";
import { useBusyKeys } from "../../../hooks/common/useBusyKeys";
import { useLatestRef } from "../../../hooks/common/useLatestRef";
import { fmt, useTranslation } from "../../../i18n";
import { UserProps } from "../../../types/admin";
import { NoteTagWithUsage } from "../../../types/notes";
import { TagColorOption } from "../../../types/tasks";
import { ColorPickerMenu } from "../../tasks/components/contents/base/sub/TagColorPickerMenu";
import {
    DEFAULT_COLOR,
    DEFAULT_TEXT_COLOR,
} from "../team-notes/modals/modalTeamFolderTagsHelpers";
import { noteTagChipSx } from "./noteTagChipSx";
import { MAX_NOTE_TAG_NAME, MAX_TAGS_PER_NOTE } from "./noteTagLimits";
import { useNoteTags } from "./noteTagsStore";

type Props = {
    open: boolean;
    /** The note whose tags are being set. */
    note: { noteType: number; noteId: number } | null;
    myself: UserProps;
    onClose: () => void;
};

/**
 * The tags of ONE note, and the team's tags themselves (MIP-3276). The same two jobs on one row as
 * `ModalTeamFolderTags`:
 *   • clicking the CHIP puts the tag on, or takes it off, THIS note;
 *   • the swatch / pencil / trash change the TEAM-WIDE tag, which every note carrying it shows,
 *     so each row says how many notes use it.
 * `Decision`, `Findings` and `Plan` come with every team: they can be recoloured and renamed but
 * not deleted. The list is the whole vocabulary rather than a free-text field, so near-duplicates
 * ("decision", "Decisions") do not pile up and make the filter useless.
 */
// The name side gives way first: a 40-character name truncates (the chip's label) instead of
// pushing the buttons off the sheet on a phone (MIP-3298).
const NAME_BOX_SX = {
    cursor: "pointer",
    display: "flex",
    flexShrink: 1,
    minWidth: 0,
    "& .MuiChip-root": { flexShrink: 1, minWidth: 0 },
};

export const ModalNoteTags = ({ open, note, myself, onClose }: Props) => {
    const { t } = useTranslation();
    const noteTags = useNoteTags(myself);
    const hostZIndex = useNoteModalHostZIndex();
    const theme = useTheme();
    // The palette is a portaled Joy Menu: it clears THIS dialog, which may itself sit over a
    // note shown in a modal. Page surfaces keep the picker's own default.
    const paletteZIndex = hostZIndex != null ? hostZIndex + 2 : undefined;

    const [selected, setSelected] = useState<Set<number>>(new Set());
    const [newName, setNewName] = useState("");
    const [newColor, setNewColor] = useState({
        color: DEFAULT_COLOR,
        textColor: DEFAULT_TEXT_COLOR,
    });
    const [editingTagId, setEditingTagId] = useState<number | null>(null);
    const [editName, setEditName] = useState("");
    const [saving, setSaving] = useState(false);
    // A tag that is on notes asks first (MIP-3301): the delete is team-wide and Cancel cannot undo it.
    const [pendingDelete, setPendingDelete] = useState<NoteTagWithUsage | null>(null);
    const [error, setError] = useState<string | null>(null);

    // Reset once per opened note (and once more when the team's tags arrive, if the dialog was
    // opened before they did): the store hands over new arrays whenever anything in the team
    // changes, which must not drop what is being typed or ticked.
    const latestRef = useLatestRef({ tagIdsOf: noteTags.tagIdsOf, note });
    useEffect(() => {
        const { note, tagIdsOf } = latestRef.current;
        if (!open || !note) return;
        setNewName("");
        setNewColor({ color: DEFAULT_COLOR, textColor: DEFAULT_TEXT_COLOR });
        setEditingTagId(null);
        setError(null);
        setSelected(new Set(tagIdsOf(note.noteType, note.noteId)));
        // The note is read through the ref: only a different note resets the dialog.
    }, [open, note?.noteType, note?.noteId, noteTags.loaded, latestRef]);

    const toggle = (tagId: number) => {
        if (!selected.has(tagId) && selected.size >= MAX_TAGS_PER_NOTE) {
            setError(fmt(t.notes.tags.atLimit, { max: MAX_TAGS_PER_NOTE }));
            return;
        }
        setError(null);
        setSelected((prev) => {
            const next = new Set(prev);
            if (next.has(tagId)) next.delete(tagId);
            else next.add(tagId);
            return next;
        });
    };

    const trimmed = newName.trim();
    const canCreate = useMemo(
        () =>
            trimmed.length > 0 &&
            trimmed.length <= MAX_NOTE_TAG_NAME &&
            !noteTags.tags.some((tg) => tg.name.toLowerCase() === trimmed.toLowerCase()),
        [trimmed, noteTags.tags]
    );

    // One call at a time per tag, and one create: each control spins while its call runs.
    const tagCalls = useBusyKeys();
    const creating = useBusyAction();

    const addNew = async () => {
        if (!canCreate) return;
        setError(null);
        const created = await noteTags.createTag({
            name: trimmed,
            color: newColor.color,
            textColor: newColor.textColor,
        });
        if (!created) {
            setError(t.notes.tags.createFailed);
            return;
        }
        // A new tag is for this note: ticked, unless the note is full.
        setSelected((prev) =>
            prev.size >= MAX_TAGS_PER_NOTE ? prev : new Set(prev).add(created.tagId)
        );
        setNewName("");
    };

    // Rename and recolour share one endpoint. A swatch click persists AT ONCE, not on Save:
    // colour is what people tweak most, and a two-step commit for it feels broken.
    const patchTag = async (
        tagId: number,
        changes: { name?: string; color?: string; textColor?: string }
    ) => {
        setError(null);
        if (!(await noteTags.updateTag(tagId, changes))) setError(t.notes.tags.editFailed);
    };

    const commitRename = async (tag: NoteTagWithUsage) => {
        const name = editName.trim();
        setEditingTagId(null);
        if (name && name !== tag.name) await patchTag(tag.tagId, { name });
    };

    const askRemoveTag = (tag: NoteTagWithUsage) => {
        if (tag.noteCount > 0) setPendingDelete(tag);
        else void tagCalls.run(tag.tagId, () => removeTag(tag));
    };

    const removeTag = async (tag: NoteTagWithUsage) => {
        setError(null);
        if (!(await noteTags.deleteTag(tag.tagId))) {
            setError(t.notes.tags.deleteFailed);
            return;
        }
        setSelected((prev) => {
            const next = new Set(prev);
            next.delete(tag.tagId);
            return next;
        });
    };

    const submit = async () => {
        if (!note) return;
        setSaving(true);
        // Vocabulary order, so the saved set reads the same wherever it is shown.
        const ids = noteTags.tags.filter((tg) => selected.has(tg.tagId)).map((tg) => tg.tagId);
        const ok = await noteTags.setTags(note.noteType, note.noteId, ids);
        setSaving(false);
        if (!ok) {
            setError(t.notes.tags.saveFailed);
            return;
        }
        onClose();
    };

    return (
        <ModalFrame
            description={t.notes.tags.manageHint}
            hostZIndex={hostZIndex}
            open={open}
            size="md"
            title={t.notes.tags.manageTitle}
            // Joy's modal layer on a page surface; a modal-hosted note lifts it (host + 2).
            zIndex={theme.zIndex.modal}
            actions={
                <>
                    <Button color="neutral" variant="plain" onClick={onClose}>
                        {t.notes.folders.cancel}
                    </Button>
                    <Button disabled={saving} loading={saving} onClick={() => void submit()}>
                        {t.notes.folders.save}
                    </Button>
                </>
            }
            ownsListboxPopups
            onClose={onClose}
        >
            <Typography level="body-xs" sx={{ mb: 0.5, opacity: 0.7 }}>
                {t.notes.tags.tapHint}
            </Typography>
            <Stack spacing={0.5} sx={{ maxHeight: 300, overflowY: "auto" }}>
                {noteTags.tags.map((tag) => {
                    const isOn = selected.has(tag.tagId);
                    const isEditing = editingTagId === tag.tagId;
                    return (
                        <Stack
                            key={tag.tagId}
                            alignItems="center"
                            data-note-tag-row={tag.name}
                            direction="row"
                            spacing={1}
                            sx={{ px: 0.5, py: 0.5, minWidth: 0 }}
                        >
                            {isEditing ? (
                                <Input
                                    size="sm"
                                    slotProps={{ input: { maxLength: MAX_NOTE_TAG_NAME } }}
                                    sx={{ flex: 1, minWidth: 0 }}
                                    value={editName}
                                    autoFocus
                                    onChange={(e) => setEditName(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter")
                                            void tagCalls.run(tag.tagId, () => commitRename(tag));
                                        if (e.key === "Escape") setEditingTagId(null);
                                    }}
                                />
                            ) : (
                                <>
                                    {/* The handler is on a wrapper, NOT on the Chip: a Joy Chip
                                        with `onClick` paints a ChipAction over the root and
                                        swallows the tag colour (the folder-tag dialog's lesson). */}
                                    <Box
                                        aria-pressed={isOn}
                                        data-note-tag-name=""
                                        role="button"
                                        sx={NAME_BOX_SX}
                                        tabIndex={0}
                                        onClick={() => toggle(tag.tagId)}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter" || e.key === " ") {
                                                e.preventDefault();
                                                toggle(tag.tagId);
                                            }
                                        }}
                                    >
                                        <Chip
                                            size="sm"
                                            variant="solid"
                                            startDecorator={
                                                isOn ? (
                                                    <CheckRoundedIcon sx={{ fontSize: 12 }} />
                                                ) : undefined
                                            }
                                            sx={{
                                                ...noteTagChipSx(tag, "md"),
                                                opacity: isOn ? 1 : 0.45,
                                            }}
                                        >
                                            {tag.name}
                                        </Chip>
                                    </Box>
                                    <Typography
                                        level="body-xs"
                                        sx={{
                                            flex: 1,
                                            minWidth: 0,
                                            opacity: 0.6,
                                            overflow: "hidden",
                                            textOverflow: "ellipsis",
                                            whiteSpace: "nowrap",
                                        }}
                                        data-note-tag-usage
                                    >
                                        {tag.isDefault ? `${t.notes.tags.defaultBadge} · ` : ""}
                                        {fmt(t.notes.tags.usage, { count: tag.noteCount })}
                                    </Typography>
                                </>
                            )}

                            {/* The three buttons never shrink: they stay in view whatever the name. */}
                            <Stack
                                alignItems="center"
                                direction="row"
                                spacing={1}
                                sx={{
                                    flexShrink: 0,
                                    "@media (pointer: coarse)": {
                                        "& button": { minHeight: 44, minWidth: 44 },
                                    },
                                }}
                                data-note-tag-actions
                            >
                                <ColorPickerMenu
                                    zIndex={paletteZIndex}
                                    onSelectColor={(c: TagColorOption) =>
                                        void patchTag(tag.tagId, {
                                            color: c.value,
                                            textColor: c.textColor,
                                        })
                                    }
                                />
                                <AppTooltip
                                    size="sm"
                                    title={`${t.notes.folders.rename} · ${t.notes.tags.teamWide}`}
                                >
                                    <IconButton
                                        loading={tagCalls.isBusy(tag.tagId)}
                                        size="sm"
                                        variant="plain"
                                        onClick={() => {
                                            if (isEditing)
                                                void tagCalls.run(tag.tagId, () =>
                                                    commitRename(tag)
                                                );
                                            else {
                                                setEditName(tag.name);
                                                setEditingTagId(tag.tagId);
                                            }
                                        }}
                                    >
                                        <DriveFileRenameOutlineRoundedIcon sx={{ fontSize: 16 }} />
                                    </IconButton>
                                </AppTooltip>
                                {/* A default tag stays: the agents and the backfill tag with it. */}
                                {!tag.isDefault && (
                                    <AppTooltip
                                        size="sm"
                                        title={`${t.notes.folders.delete} · ${t.notes.tags.teamWide}`}
                                    >
                                        <IconButton
                                            color="danger"
                                            loading={tagCalls.isBusy(tag.tagId)}
                                            size="sm"
                                            variant="plain"
                                            onClick={() => askRemoveTag(tag)}
                                        >
                                            <DeleteOutlineRoundedIcon sx={{ fontSize: 16 }} />
                                        </IconButton>
                                    </AppTooltip>
                                )}
                            </Stack>
                        </Stack>
                    );
                })}
            </Stack>

            {error && (
                <Typography color="danger" level="body-xs" sx={{ mt: 1 }}>
                    {error}
                </Typography>
            )}

            {/* Create row: the swatch first, so the colour is chosen before the name. */}
            <Stack alignItems="center" direction="row" spacing={1} sx={{ mt: 2, minWidth: 0 }}>
                <Chip
                    size="sm"
                    sx={{ ...noteTagChipSx(newColor, "md"), flexShrink: 1, minWidth: 0 }}
                    variant="solid"
                >
                    {trimmed || t.notes.tags.newPreview}
                </Chip>
                <ColorPickerMenu
                    zIndex={paletteZIndex}
                    onSelectColor={(c: TagColorOption) =>
                        setNewColor({ color: c.value, textColor: c.textColor })
                    }
                />
                <Input
                    placeholder={t.notes.tags.newPlaceholder}
                    size="sm"
                    slotProps={{ input: { maxLength: MAX_NOTE_TAG_NAME } }}
                    sx={{ flexGrow: 1, minWidth: 0 }}
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") void creating.run(addNew);
                    }}
                />
                <Button
                    disabled={!canCreate}
                    loading={creating.busy}
                    size="sm"
                    startDecorator={<AddRoundedIcon sx={{ fontSize: 16 }} />}
                    sx={{ flexShrink: 0 }}
                    variant="soft"
                    onClick={() => void creating.run(addNew)}
                >
                    {t.notes.folders.create}
                </Button>
            </Stack>

            <ConfirmDialog
                cancelLabel={t.notes.folders.cancel}
                confirmLabel={t.notes.folders.delete}
                entityName={pendingDelete?.name}
                hostZIndex={hostZIndex}
                open={pendingDelete != null}
                title={t.notes.tags.deleteTitle}
                zIndex={theme.zIndex.modal}
                description={fmt(t.notes.tags.deleteWarning, {
                    count: pendingDelete?.noteCount ?? 0,
                })}
                closeOnConfirm
                destructive
                onClose={() => setPendingDelete(null)}
                onConfirm={() => (pendingDelete ? removeTag(pendingDelete) : undefined)}
            />
        </ModalFrame>
    );
};
