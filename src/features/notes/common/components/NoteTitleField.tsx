import { useLayoutEffect, useRef, type Ref } from "react";
import { FormControl } from "@mui/joy";

import { InlineTitleEdit } from "../../../../components/ui/fields/InlineTitleEdit";
import { useIsMobile } from "../../../../hooks/common/useIsMobile";
import { useTranslation } from "../../../../i18n";

/** A field of a touch screen is held at 16px (`App.css`); the name is larger than that anyway. */
const PHONE_NAME = { fontSize: "min(1.625rem, 44px) !important", lineHeight: 1.25 };

type Props = {
    value: string;
    inputRef: Ref<HTMLInputElement>;
    /** The pending title, live as the user types. */
    onDraftChange: (draft: string) => void;
    /** Enter or blur: the edit is over. */
    onCommit: () => void;
};

/**
 * The title of a note (MIP-1381), the same in every kind of note (my, team, chat, task): the
 * three note editors each carried a copy of this block, pinned to the top-left at a fixed 30% of
 * the width, so a long title was cut off at 400px of a 1440px window with 500px of empty row
 * beside it.
 *
 * It does not size itself. `GenosNoteEditor` puts it in one flex row with the wrap toggles and
 * the Saved chip, so it takes whatever the controls leave (the window, and the comments sidebar
 * being open, decide), and that row starts where the body text starts (`--note-body-start`).
 * 24px (`h2`) on a desktop, so the title reads as the title: it used to be smaller than the first
 * heading in the body.
 *
 * On a phone it is one step above the largest heading (`App.css`), on up to three lines, and the
 * band above the body grows with it.
 */
export const NoteTitleField = ({ value, inputRef, onDraftChange, onCommit }: Props) => {
    const { t } = useTranslation();
    const isMobile = useIsMobile();
    const fieldRef = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const field = fieldRef.current;
        const box = field?.closest<HTMLElement>(".bn-note-body-box-light, .bn-note-body-box-dark");
        if (!isMobile || !field || !box || typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(() => {
            // The row starts 8px down and keeps as much below it; never less than the usual band.
            box.style.setProperty("--note-header-h", `${Math.max(56, field.offsetHeight + 16)}px`);
        });
        observer.observe(field);
        return () => {
            observer.disconnect();
            box.style.removeProperty("--note-header-h");
        };
    }, [isMobile]);
    return (
        <FormControl
            ref={fieldRef}
            sx={{ flex: 1, minWidth: 0, justifyContent: "center" }}
            required
        >
            <InlineTitleEdit
                ariaLabel={t.notes.editor.titlePlaceholder}
                inputRef={inputRef}
                inputSx={isMobile ? PHONE_NAME : undefined}
                level={isMobile ? "h3" : "h2"}
                maxLines={3}
                multiline={isMobile}
                placeholder={t.notes.editor.titlePlaceholder}
                value={value}
                variant="field"
                onCommit={onCommit}
                onDraftChange={onDraftChange}
            />
        </FormControl>
    );
};
