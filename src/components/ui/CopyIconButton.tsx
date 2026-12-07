import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import { IconButton, IconButtonProps } from "@mui/joy";

import { useCopyText } from "../../hooks/common/useCopyText";
import { fmt, useTranslation } from "../../i18n";
import { AppTooltip } from "./AppTooltip";

type Props = Omit<IconButtonProps, "onClick" | "children" | "aria-label"> & {
    /** The text put on the clipboard. */
    value: string;
    /** What is copied, as a noun phrase: "Team ID", "API key". Builds "Copy <thing>". */
    thing: string;
};

/**
 * Small icon button that copies `value`. The icon turns into a check (or a warning
 * when the clipboard refuses) for about 1.5 s and the tooltip says so; an aria-live
 * status announces the same. The click never reaches a clickable row around it.
 */
export const CopyIconButton = ({
    value,
    thing,
    size = "sm",
    variant = "plain",
    ...rest
}: Props) => {
    const { t } = useTranslation();
    const { state, copy } = useCopyText(value);
    const label = fmt(t.common.ui.copy.copyLabel, { thing });
    const tip =
        state === "copied"
            ? t.common.ui.copy.copied
            : state === "failed"
              ? t.common.ui.copy.copyFailed
              : label;
    return (
        <AppTooltip title={tip}>
            <IconButton
                aria-label={label}
                color={state === "failed" ? "danger" : state === "copied" ? "success" : "neutral"}
                size={size}
                variant={variant}
                {...rest}
                onClick={(event) => {
                    event.stopPropagation();
                    void copy();
                }}
            >
                {state === "copied" ? (
                    <CheckRoundedIcon sx={{ fontSize: 16 }} />
                ) : state === "failed" ? (
                    <ErrorOutlineRoundedIcon sx={{ fontSize: 16 }} />
                ) : (
                    <ContentCopyRoundedIcon sx={{ fontSize: 16 }} />
                )}
                <span aria-live="polite" role="status" style={visuallyHiddenStyle}>
                    {state === "idle" ? "" : tip}
                </span>
            </IconButton>
        </AppTooltip>
    );
};

const visuallyHiddenStyle = {
    position: "absolute",
    width: "1px",
    height: "1px",
    overflow: "hidden",
    clip: "rect(0 0 0 0)",
    whiteSpace: "nowrap",
} as const;
