import { useEffect, useMemo, useState } from "react";
import PlaceRoundedIcon from "@mui/icons-material/PlaceRounded";
import {
    Autocomplete,
    AutocompleteOption,
    Box,
    Chip,
    ListItemContent,
    Stack,
    Typography,
} from "@mui/joy";

import { useAuth } from "../../../../../context/authState";
import { fmt, useTranslation } from "../../../../../i18n";
import { patchPrivateProfile } from "../../../../../services/privateProfileStore";
import { g, rem } from "../../../../../theme/tokens";
import { UserProps } from "../../../../../types/admin";
import {
    listZoneOptions,
    resolveZone,
    zoneLabel,
    type ZoneOption,
} from "../../../../../utils/userTimezone";
import { updateUserProfile } from "../../../services/updateUserProfile";

type Props = {
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    user?: UserProps;
    /** The member profile's layer: the list opens at it. */
    layer?: number;
};

/**
 * The location row: detected by default, overridable by hand.
 *
 * Nobody should have to set this. The browser already knows the zone and
 * reports it on every boot (`useReportBrowserTimezone`), so the row
 * arrives filled in and correct for the overwhelming majority of people,
 * and the picker exists for the two cases detection can't cover: someone
 * whose machine is set to the wrong zone, and someone travelling who
 * wants their card to keep saying where they actually live.
 *
 * The unit is a zone, not a city — someone in Osaka shows as Tokyo. That
 * is the trade the whole field is built on and the correct one: what a
 * colleague needs before pinging you is "don't call me at 3am", which is
 * a question about zones. See `utils/userTimezone`.
 *
 * Replaces the old country picker, which asked for less (a country tells
 * you nothing about the time in Vancouver vs Toronto), answered wrong
 * (its `value` was pinned to a constant, so the field always displayed
 * Japan regardless of what was stored), and had to be filled in by hand.
 */
export const UserProfileLocation = ({ myself, setMyself, user, layer = 10001 }: Props) => {
    const { accessToken } = useAuth();
    const { t } = useTranslation();

    const isSelfView = myself.userId === user?.userId;
    const source = isSelfView ? myself : user;
    const resolved = source ? resolveZone(source, isSelfView) : null;
    const zoneId = resolved?.id ?? "";
    const isDetected = resolved?.source === "detected";

    const [editing, setEditing] = useState(false);
    const [listOpen, setListOpen] = useState(true);

    // ~450 entries, mapped and sorted. Cheap, but this component
    // re-renders on every parent state change and the modal has a lot of
    // them, so it isn't free either.
    const options = useMemo(() => listZoneOptions(), []);
    // Seeded with the detected zone as well as a picked one, so opening
    // the picker starts from what the row is currently showing rather
    // than from blank.
    const selected = useMemo(
        () => options.find((option) => option.id === zoneId) ?? null,
        [options, zoneId]
    );

    useEffect(() => {
        if (!editing) setListOpen(true);
    }, [editing]);

    // `""` is not "no location" but "stop overriding" — it clears the
    // manual column and lets the detected zone show through again.
    const persist = (nextZoneId: string) => {
        updateUserProfile({
            accessToken: accessToken,
            userId: myself.userId,
            currentLocation: nextZoneId,
        });
        setMyself({ ...myself, currentLocation: nextZoneId });
        patchPrivateProfile({ currentLocation: nextZoneId });
        setEditing(false);
    };

    if (editing) {
        return (
            <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", flexWrap: "wrap" }}>
                <Autocomplete
                    getOptionLabel={(option: ZoneOption) => option.city}
                    isOptionEqualToValue={(option, value) => option.id === value.id}
                    open={listOpen}
                    options={options}
                    placeholder={t.admin.userProfile.locationPlaceholder}
                    sx={{ width: { xs: "100%", sm: 300 } }}
                    value={selected}
                    renderOption={(optionProps, option) => {
                        // Joy passes `key` inside the spread props, which
                        // React 19 warns about; pull it out and set it
                        // explicitly. Same shape as the sibling pickers.
                        const { key, ...rest } = optionProps as typeof optionProps & {
                            key?: string;
                        };
                        return (
                            <AutocompleteOption key={key ?? option.id} {...rest}>
                                <ListItemContent sx={{ fontSize: "sm" }}>
                                    {option.city}
                                    <Typography level="body-xs">
                                        {option.region} · {option.id}
                                    </Typography>
                                </ListItemContent>
                            </AutocompleteOption>
                        );
                    }}
                    slotProps={{
                        input: { autoComplete: "new-password" },
                        listbox: { sx: { zIndex: layer } },
                    }}
                    autoHighlight
                    onClose={() => setListOpen(false)}
                    onOpen={() => setListOpen(true)}
                    onChange={(_event, value) => {
                        // `null` is the clear button, which means the same
                        // thing as the "use detected" chip below.
                        persist(value ? value.id : "");
                    }}
                />
                {/* Only worth offering once there's an override to undo;
                    otherwise it's a button that changes nothing. */}
                {!isDetected && (
                    <Chip
                        size="sm"
                        sx={{ borderRadius: "sm" }}
                        variant="outlined"
                        onClick={() => persist("")}
                    >
                        {t.admin.userProfile.locationUseDetected}
                    </Chip>
                )}
                <Chip
                    color="danger"
                    size="sm"
                    sx={{ borderRadius: "sm", fontWeight: 600 }}
                    variant="outlined"
                    onClick={() => setEditing(false)}
                >
                    {t.common.profileEdit.cancel}
                </Chip>
            </Stack>
        );
    }

    // Nothing detected and nothing picked. On your own card that's the
    // prompt to pick; on someone else's there is simply nothing to say.
    if (!zoneId && !isSelfView) return null;

    const label = zoneId ? zoneLabel(zoneId) : t.admin.userProfile.locationNotSet;

    return (
        <Box
            component={isSelfView ? "button" : "div"}
            sx={{
                display: "inline-flex",
                alignItems: "center",
                gap: 0.75,
                px: 1.5,
                py: 0.5,
                borderRadius: "6px",
                background: g.accent.subtle,
                border: `1px solid ${g.border.default}`,
                width: "fit-content",
                cursor: isSelfView ? "pointer" : "default",
                "&:hover": isSelfView
                    ? {
                          background: g.accent.border,
                      }
                    : undefined,
            }}
            title={
                isSelfView && isDetected && zoneId
                    ? fmt(t.admin.userProfile.locationDetectedHint, { zone: zoneId })
                    : undefined
            }
            onClick={isSelfView ? () => setEditing(true) : undefined}
        >
            <PlaceRoundedIcon sx={{ fontSize: 16, color: g.accent.text }} />
            <Typography
                fontWeight={600}
                sx={{
                    userSelect: "text",
                    color: zoneId ? g.text.primary : g.text.secondary,
                    fontSize: rem(13),
                }}
            >
                {label}
            </Typography>
            {/* Only on your own card. A colleague doesn't need to know
                whether you typed your location or your laptop did — but
                you do, because it's the difference between a value that
                follows you when you travel and one that doesn't. */}
            {isSelfView && isDetected && zoneId && (
                <Typography sx={{ color: g.text.secondary, fontSize: rem(11) }}>
                    {t.admin.userProfile.locationAuto}
                </Typography>
            )}
        </Box>
    );
};
