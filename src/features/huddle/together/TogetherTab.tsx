import { useState } from "react";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import CheckBoxOutlinedIcon from "@mui/icons-material/CheckBoxOutlined";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import { Box, Button, IconButton } from "@mui/joy";

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { useResolvedUserName } from "../../../components/ui/avatars/AvatarContext";
import { toast } from "../../../components/ui/feedback/toastStore";
import { touchTargetSx } from "../../../components/ui/touchTargets";
import { fmt, useTranslation } from "../../../i18n";
import { withHuddle } from "../../../i18n/sections/huddle";
import { g, type } from "../../../theme/tokens";
import type { HuddleApp } from "../huddleApp";
import { huddleSession } from "../liveHuddles";
import { ThingPicker } from "./ThingPicker";
import { SharedItem, SharedThing, thingKey } from "./togetherApi";
import type { Shared } from "./useShared";
import { useThing } from "./useThing";

const Card = ({
    item,
    app,
    onRemove,
}: {
    item: SharedItem;
    app: HuddleApp;
    onRemove: () => void;
}) => {
    const { together: words, people } = useTranslation(withHuddle).t.huddle;
    const { thing, retry } = useThing(item, app.myself);
    const other = useResolvedUserName(item.sharedBy, people.someone);
    const isMine = item.sharedBy === huddleSession()?.userId;
    const isTask = item.kind === "task";
    const Icon =
        thing.state === "closed"
            ? LockOutlinedIcon
            : isTask
              ? CheckBoxOutlinedIcon
              : DescriptionOutlinedIcon;
    const title =
        thing.state === "ready"
            ? thing.title || words.untitled
            : thing.state === "loading"
              ? words.loading
              : thing.state === "failed"
                ? words.loadFailed
                : isTask
                  ? words.cannotTask
                  : words.cannotNote;
    return (
        <Box
            component="li"
            data-testid="huddle-shared-item"
            sx={{
                display: "flex",
                gap: 1,
                p: 1.25,
                borderRadius: g.radius.md,
                border: `1px solid ${g.border.default}`,
                background: g.surface.default,
            }}
        >
            <Icon sx={{ flexShrink: 0, mt: "2px", fontSize: 18, color: g.accent.text }} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <Box
                    sx={{
                        ...type("title-sm"),
                        color: thing.state === "ready" ? g.text.primary : g.text.secondary,
                        overflowWrap: "anywhere",
                    }}
                >
                    <bdi>{title}</bdi>
                </Box>
                <Box sx={{ ...type("body-xs"), color: g.text.secondary }}>
                    {isMine
                        ? isTask
                            ? words.taskByYou
                            : words.noteByYou
                        : fmt(isTask ? words.taskBy : words.noteBy, { name: other })}
                </Box>
                {thing.state === "ready" && (
                    <Button
                        aria-label={fmt(words.openNamed, { title })}
                        size="sm"
                        sx={{ mt: 1, ...touchTargetSx("&") }}
                        onClick={() => app.open(thing.href)}
                    >
                        {words.open}
                    </Button>
                )}
                {thing.state === "failed" && (
                    <Button size="sm" sx={{ mt: 1 }} variant="outlined" onClick={retry}>
                        {words.retry}
                    </Button>
                )}
            </Box>
            <AppTooltip title={words.remove}>
                <IconButton
                    aria-label={words.remove}
                    color="neutral"
                    size="sm"
                    sx={{ alignSelf: "flex-start", ...touchTargetSx("&") }}
                    variant="plain"
                    onClick={onRemove}
                >
                    <CloseRoundedIcon />
                </IconButton>
            </AppTooltip>
        </Box>
    );
};

/** The tasks and notes on the call, for everyone in it to open (MIP-3966). */
export const TogetherTab = ({ shared, app }: { shared: Shared; app: HuddleApp }) => {
    const words = useTranslation(withHuddle).t.huddle.together;
    const [picking, setPicking] = useState(false);
    const items = shared.items ?? [];

    const change = async (request: Promise<boolean>) => {
        if (!(await request)) toast.error(words.changeFailed, { id: "huddle" });
    };
    const pick = (thing: SharedThing) => {
        setPicking(false);
        void change(shared.put(thing));
    };

    return (
        <Box sx={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: 1 }}>
            <Box
                component="ul"
                sx={{
                    listStyle: "none",
                    m: 0,
                    p: 0,
                    flex: 1,
                    minHeight: 0,
                    overflowY: "auto",
                    overscrollBehavior: "contain",
                    display: "flex",
                    flexDirection: "column",
                    gap: 1,
                }}
            >
                {items.map((item) => (
                    <Card
                        key={thingKey(item)}
                        app={app}
                        item={item}
                        onRemove={() => void change(shared.takeOff(item))}
                    />
                ))}
                {shared.items?.length === 0 && (
                    <Box component="li" sx={{ ...type("body-sm"), color: g.text.secondary, p: 1 }}>
                        {words.empty}
                    </Box>
                )}
            </Box>
            <Button
                startDecorator={<AddRoundedIcon />}
                sx={{ flexShrink: 0, ...touchTargetSx("&") }}
                variant="outlined"
                onClick={() => setPicking(true)}
            >
                {words.put}
            </Button>
            <ThingPicker
                app={app}
                open={picking}
                onClose={() => setPicking(false)}
                onPick={pick}
            />
        </Box>
    );
};
