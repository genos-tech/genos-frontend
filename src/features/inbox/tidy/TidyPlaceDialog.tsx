// "Move it…" and "Choose a place…" on a tidy report's line (MIP-4100): the open milestones and
// tasks of the project that the server would take, found by name or id.

import { useEffect, useState } from "react";
import { Box, Chip, Typography } from "@mui/joy";

import { Spinner } from "../../../components/ui/feedback/Skeleton";
import { SearchField } from "../../../components/ui/fields/SearchField";
import { ModalFrame } from "../../../components/ui/modal/ModalFrame";
import { PlainButton } from "../../../components/ui/PlainButton";
import { useAuth } from "../../../context/authState";
import { fmt, useTranslation } from "../../../i18n";
import { withInbox } from "../../../i18n/sections/inbox";
import { authApi } from "../../../services/api";
import { g, type } from "../../../theme/tokens";

type Place = { task_id: number; display_id: string; title: string; milestone: boolean };
type Read = { query: string; places: Place[]; more: boolean; failed: boolean };

type Props = {
    taskId: number;
    /** "DEMO-4 Title", of the task that moves. */
    task: string;
    title: string;
    /** "Under nothing" is a place too, for a task under a finished parent. */
    allowNone: boolean;
    owner: string;
    displayId: string;
    onClose: () => void;
    /** `id` 0 and `place` "": under nothing. */
    onPick: (id: number, place: string) => void;
};

const rowSx = {
    display: "flex",
    alignItems: "center",
    gap: 1,
    width: "100%",
    minHeight: 40,
    px: 1,
    borderRadius: g.radius.sm,
    textAlign: "start",
    cursor: "pointer",
    ...type("body-sm"),
    color: g.text.primary,
    "&:hover": { background: g.hover },
} as const;

export const TidyPlaceDialog = ({
    taskId,
    task,
    title,
    allowNone,
    owner,
    displayId,
    onClose,
    onPick,
}: Props) => {
    const { t } = useTranslation(withInbox);
    const c = t.inbox.report;
    const { accessToken } = useAuth();
    const [query, setQuery] = useState("");
    const [read, setRead] = useState<Read | null>(null);

    useEffect(() => {
        const api = authApi(accessToken);
        const failed: Read = { query, places: [], more: false, failed: true };
        if (!api) {
            setRead(failed);
            return;
        }
        let live = true;
        const timer = window.setTimeout(
            () => {
                api.get(`/task/${taskId}/tidy-places/`, { params: { q: query } }).then(
                    (res) =>
                        live &&
                        setRead({
                            query,
                            places: res.data.places ?? [],
                            more: Boolean(res.data.more),
                            failed: false,
                        }),
                    () => live && setRead(failed)
                );
            },
            query ? 250 : 0
        );
        return () => {
            live = false;
            window.clearTimeout(timer);
        };
    }, [accessToken, taskId, query]);

    const note = (words: string, role?: string) => (
        <Typography role={role} sx={{ ...type("body-xs"), color: g.text.secondary, px: 1, py: 1 }}>
            {words}
        </Typography>
    );

    return (
        <ModalFrame open size="md" title={title} onClose={onClose}>
            <Typography dir="auto" sx={{ ...type("body-sm"), color: g.text.secondary, mb: 1 }}>
                {task}
            </Typography>
            {owner && (
                <Typography dir="auto" sx={{ ...type("body-sm"), color: g.text.secondary, mb: 1 }}>
                    {fmt(c.tidyTheirs, { task: displayId, name: owner })}
                </Typography>
            )}
            <SearchField
                // Not under a finger: the keyboard would open over the list.
                autoFocus={!window.matchMedia?.("(pointer: coarse)").matches}
                loading={read !== null && read.query !== query}
                placeholder={c.tidyPlacesSearch}
                value={query}
                onChange={setQuery}
            />
            <Box component="ul" sx={{ m: 0, mt: 1, p: 0, listStyle: "none" }}>
                {allowNone && !query && (
                    <li>
                        <PlainButton sx={rowSx} onClick={() => onPick(0, "")}>
                            {c.tidyPlacesNone}
                        </PlainButton>
                    </li>
                )}
                {read?.places.map((place) => (
                    <li key={place.task_id}>
                        <PlainButton
                            sx={rowSx}
                            onClick={() =>
                                onPick(place.task_id, `${place.display_id} ${place.title}`.trim())
                            }
                        >
                            <Box
                                component="span"
                                sx={{ ...type("body-xs"), color: g.text.tertiary, flexShrink: 0 }}
                            >
                                {place.display_id}
                            </Box>
                            <Box
                                component="span"
                                dir="auto"
                                sx={{
                                    flex: 1,
                                    minWidth: 0,
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                }}
                                title={place.title}
                            >
                                {place.title}
                            </Box>
                            {place.milestone && (
                                <Chip size="sm" sx={{ flexShrink: 0 }} variant="soft">
                                    {c.tidyPlacesMilestone}
                                </Chip>
                            )}
                        </PlainButton>
                    </li>
                ))}
            </Box>
            {read === null ? (
                <Spinner />
            ) : read.failed ? (
                note(c.tidyPlacesFailed, "alert")
            ) : read.places.length === 0 ? (
                note(c.tidyPlacesEmpty)
            ) : read.more ? (
                note(c.tidyPlacesMore)
            ) : null}
        </ModalFrame>
    );
};
