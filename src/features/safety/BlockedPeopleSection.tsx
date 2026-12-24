import { useId, useRef, useState } from "react";
import { Alert, Box, Button, Sheet, Typography } from "@mui/joy";

import { UserAvatar } from "../../components/ui/avatars/UserAvatar";
import { EmptyState } from "../../components/ui/feedback/EmptyState";
import { fmt, useTranslation } from "../../i18n";
import { withSafety } from "../../i18n/sections/safety";
import { g } from "../../theme/tokens";
import { useBlocks } from "./blockStore";
import type { BlockedPerson } from "./safetyApi";
import { useSafetyOn } from "./safetySwitch";
import { useBlockActions } from "./useBlockActions";

/** Settings > Security: the people the reader has blocked, each with Unblock. */
export const BlockedPeopleSection = () => {
    const { t, locale } = useTranslation(withSafety);
    const b = t.safety.block;
    const on = useSafetyOn();
    const { status, people, reload } = useBlocks();
    const { unblock } = useBlockActions();
    const [working, setWorking] = useState<string | null>(null);
    const titleId = useId();
    const titleRef = useRef<HTMLDivElement>(null);
    if (!on || status === "idle" || status === "loading") return null;

    const rows = [...people.values()].sort(
        (x, y) => Date.parse(y.blockedAt) - Date.parse(x.blockedAt)
    );
    const release = async ({ person }: BlockedPerson) => {
        setWorking(person.id);
        const gone = await unblock({ userId: person.id, userName: person.name });
        setWorking(null);
        // The pressed button goes with its row; keep the keyboard in the section.
        if (gone) titleRef.current?.focus();
    };

    return (
        <Box aria-labelledby={titleId} component="section" data-testid="blocked-people">
            <Typography
                ref={titleRef}
                id={titleId}
                level="title-sm"
                sx={{ mb: 1.5, outline: "none" }}
                tabIndex={-1}
            >
                {b.listTitle}
            </Typography>
            {status === "error" ? (
                <Alert
                    color="danger"
                    size="sm"
                    endDecorator={
                        <Button color="danger" size="sm" variant="soft" onClick={reload}>
                            {t.safety.report.tryAgain}
                        </Button>
                    }
                >
                    {b.loadFailed}
                </Alert>
            ) : rows.length === 0 ? (
                <EmptyState body={b.none} data-empty="blocked-people" size="xs" />
            ) : (
                <Sheet
                    component="ul"
                    sx={{ borderRadius: g.radius.md, listStyle: "none", m: 0, p: 0 }}
                    variant="outlined"
                >
                    {rows.map((row, index) => (
                        <Box
                            key={row.person.id}
                            component="li"
                            sx={{
                                alignItems: "center",
                                borderTop: index ? "1px solid" : "none",
                                borderColor: "divider",
                                display: "flex",
                                gap: 1.25,
                                px: 1.5,
                                py: 1.25,
                            }}
                        >
                            <UserAvatar
                                clickable={false}
                                fallbackName={row.person.name}
                                showPulseDot={false}
                                size={32}
                                userId={row.person.id}
                            />
                            <Box id={`${titleId}-${row.person.id}`} sx={{ flex: 1, minWidth: 0 }}>
                                <Typography dir="auto" level="title-sm" noWrap>
                                    {row.person.name}
                                </Typography>
                                <Typography level="body-xs">
                                    {fmt(b.since, {
                                        date: new Date(row.blockedAt).toLocaleDateString(locale, {
                                            dateStyle: "medium",
                                        }),
                                    })}
                                </Typography>
                            </Box>
                            <Button
                                aria-describedby={`${titleId}-${row.person.id}`}
                                color="neutral"
                                disabled={working !== null && working !== row.person.id}
                                loading={working === row.person.id}
                                size="sm"
                                sx={{ flexShrink: 0 }}
                                variant="outlined"
                                onClick={() => void release(row)}
                            >
                                {b.unblock}
                            </Button>
                        </Box>
                    ))}
                </Sheet>
            )}
        </Box>
    );
};
