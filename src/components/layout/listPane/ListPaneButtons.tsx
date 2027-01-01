import { useContext, useEffect, useRef } from "react";
import KeyboardDoubleArrowLeftRoundedIcon from "@mui/icons-material/KeyboardDoubleArrowLeftRounded";
import KeyboardDoubleArrowRightRoundedIcon from "@mui/icons-material/KeyboardDoubleArrowRightRounded";
import Box from "@mui/joy/Box";
import IconButton from "@mui/joy/IconButton";

import { useTranslation } from "../../../i18n";
import { AppTooltip } from "../../ui/AppTooltip";
import { ListPaneContext } from "./listPaneContext";

const useFocusWhen = (wanted: boolean) => {
    const ref = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        if (wanted) ref.current?.focus();
    }, [wanted]);
    return ref;
};

const buttonSx = {
    "--IconButton-size": "24px",
    minWidth: 24,
    minHeight: 24,
    borderRadius: "6px",
    color: "text.tertiary",
    "@media (pointer: coarse)": { "--IconButton-size": "44px", minWidth: 44, minHeight: 44 },
};

/** In a list's header: hides the list so the page beside it gets the whole width. */
export const HideListButton = () => {
    const control = useContext(ListPaneContext);
    const { t } = useTranslation();
    const ref = useFocusWhen(control?.takeFocus ?? false);
    if (!control) return null;
    return (
        <AppTooltip size="sm" title={t.common.listPane.hide}>
            <IconButton
                ref={ref}
                aria-label={t.common.listPane.hide}
                data-testid="hide-list-button"
                size="sm"
                sx={buttonSx}
                variant="plain"
                onClick={control.hide}
            >
                <KeyboardDoubleArrowLeftRoundedIcon sx={{ fontSize: 18 }} />
            </IconButton>
        </AppTooltip>
    );
};

/** The narrow strip left where a hidden list was, with the button that brings it back. */
export const ShowListRail = ({
    takeFocus,
    onShow,
}: {
    takeFocus: boolean;
    onShow: () => void;
}) => {
    const { t } = useTranslation();
    const ref = useFocusWhen(takeFocus);
    return (
        <Box
            sx={{
                flexShrink: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                px: 0.5,
                pt: 1.5,
                borderInlineEnd: "1px solid",
                borderColor: "divider",
            }}
        >
            <AppTooltip placement="right" size="sm" title={t.common.listPane.show}>
                <IconButton
                    ref={ref}
                    aria-label={t.common.listPane.show}
                    data-testid="show-list-button"
                    size="sm"
                    sx={buttonSx}
                    variant="plain"
                    onClick={onShow}
                >
                    <KeyboardDoubleArrowRightRoundedIcon sx={{ fontSize: 18 }} />
                </IconButton>
            </AppTooltip>
        </Box>
    );
};
