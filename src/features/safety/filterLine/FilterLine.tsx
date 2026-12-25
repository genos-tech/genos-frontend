import { useEffect, useRef } from "react";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import { Box } from "@mui/joy";

import { fmt, useTranslation } from "../../../i18n";
import { withSafety } from "../../../i18n/sections/safety";
import { g, type } from "../../../theme/tokens";
import { useFilterLine, type FilterLineState } from "./filterLineStore";
import { filterSentence, shownFound } from "./filterLineText";

/** The one line under a text box that says why the server did not take what is in it (MIP-3694). */
export const FilterLineView = ({ line }: { line: FilterLineState }) => {
    const { t } = useTranslation(withSafety);
    const copy = t.safety.filterLine;
    const { found } = line.refusal;
    // A box at the foot of a scrolled pane would put the line below what can be seen.
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        ref.current?.scrollIntoView?.({ block: "nearest" });
    }, [line]);
    return (
        <Box
            ref={ref}
            data-testid="filter-line"
            role="alert"
            sx={{
                ...type("body-sm"),
                alignItems: "flex-start",
                color: g.danger.text,
                display: "flex",
                gap: 0.75,
                minWidth: 0,
                px: 0.5,
                py: 0.5,
                textAlign: "start",
            }}
        >
            <ErrorOutlineRoundedIcon
                sx={{ flexShrink: 0, fontSize: 16, mt: "0.1em" }}
                aria-hidden
            />
            <Box component="span" sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
                {filterSentence(copy, line)}
                {found && (
                    <>
                        {" "}
                        {/* Its own direction: an address inside an Arabic line stays readable. */}
                        <bdi title={found} translate="no">
                            {fmt(copy.quoted, { found: shownFound(found) })}
                        </bdi>
                    </>
                )}
            </Box>
        </Box>
    );
};

/** Draws nothing until `place` has a line, so a composer can always render it. */
export const FilterLine = ({ place }: { place: string | null }) => {
    const line = useFilterLine(place);
    return line ? <FilterLineView line={line} /> : null;
};
