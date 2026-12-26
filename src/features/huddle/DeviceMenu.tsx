/**
 * The lists beside the microphone and camera buttons of a running call (MIP-3962): which device,
 * and what shows behind me (MIP-3897, MIP-3956). A phone has the same lists in "More".
 */
import ExpandLessRoundedIcon from "@mui/icons-material/ExpandLessRounded";
import { Box, CircularProgress, Dropdown, IconButton, MenuButton } from "@mui/joy";

import {
    MenuDivider,
    MenuGroupLabel,
    MenuRow,
    MenuSurface,
} from "../../components/ui/menu/MenuParts";
import { fmt, useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { focusRing, g, type } from "../../theme/tokens";
import { canBlur } from "./browserKind";
import { chooseDevice } from "./callController";
import { Swatch } from "./deviceParts";
import { BACKGROUNDS, saveHuddlePrefs, useHuddlePrefs } from "./prefs";
import {
    canChooseSpeaker,
    defaultDeviceName,
    realDevices,
    useDevices,
    type DeviceKind,
} from "./useDevices";

/** Over the call window (1290). */
export const CALL_MENU_Z_INDEX = 1300;

/** Long lists scroll, and never reach down over the row of controls. */
export const callMenu = { maxHeight: "60vh", overflow: "auto", maxWidth: 300 } as const;

const PREF = { audioinput: "microphone", videoinput: "camera", audiooutput: "speaker" } as const;

const Devices = ({ kind, devices }: { kind: DeviceKind; devices: readonly MediaDeviceInfo[] }) => {
    const words = useTranslation(withHuddle).t.huddle.settings;
    const chosen = useHuddlePrefs()[PREF[kind]];
    const name = words[PREF[kind]];
    const ofKind = realDevices(devices, kind);
    const current = ofKind.some((device) => device.deviceId === chosen) ? chosen : "";
    const byDefault = defaultDeviceName(devices, kind);
    const options = [
        {
            id: "",
            label: byDefault ? fmt(words.defaultNamed, { name: byDefault }) : words.systemDefault,
        },
        ...ofKind.map((device, index) => ({
            id: device.deviceId,
            label: device.label || `${name} ${index + 1}`,
        })),
    ];
    return (
        <>
            <MenuGroupLabel>{name}</MenuGroupLabel>
            {options.map((option) => (
                <MenuRow
                    key={option.id}
                    aria-checked={option.id === current}
                    aria-label={option.label}
                    role="menuitemradio"
                    selected={option.id === current}
                    sx={{ overflowWrap: "anywhere" }}
                    onClick={() => void chooseDevice(kind, option.id)}
                >
                    <bdi>{option.label}</bdi>
                </MenuRow>
            ))}
        </>
    );
};

/** What the others see behind me. */
const Backgrounds = () => {
    const words = useTranslation(withHuddle).t.huddle.settings;
    const { background } = useHuddlePrefs();
    return (
        <>
            <MenuGroupLabel>{words.background}</MenuGroupLabel>
            {canBlur() ? (
                BACKGROUNDS.map((choice) => (
                    <MenuRow
                        key={choice}
                        aria-checked={choice === background}
                        aria-label={words.backgrounds[choice]}
                        role="menuitemradio"
                        selected={choice === background}
                        sx={{ gap: 1 }}
                        onClick={() => saveHuddlePrefs({ background: choice })}
                    >
                        <Swatch background={choice} />
                        {words.backgrounds[choice]}
                    </MenuRow>
                ))
            ) : (
                <Box sx={{ ...type("body-xs"), color: g.text.secondary, px: 1.5, pb: 0.75 }}>
                    {words.backgroundCannot}
                </Box>
            )}
        </>
    );
};

/** The groups of one button's list. */
export const DeviceGroups = ({
    device,
    devices,
}: {
    device: "microphone" | "camera";
    devices: readonly MediaDeviceInfo[];
}) =>
    device === "microphone" ? (
        <>
            <Devices devices={devices} kind="audioinput" />
            {canChooseSpeaker() && (
                <>
                    <MenuDivider />
                    <Devices devices={devices} kind="audiooutput" />
                </>
            )}
        </>
    ) : (
        <>
            <Devices devices={devices} kind="videoinput" />
            <MenuDivider />
            <Backgrounds />
        </>
    );

type Props = {
    device: "microphone" | "camera";
    /** A background is still loading: said on the camera's arrow. */
    busy?: boolean;
};

export const DeviceMenu = ({ device, busy }: Props) => {
    const words = useTranslation(withHuddle).t.huddle.live;
    const { devices, refresh } = useDevices();
    const label = device === "microphone" ? words.chooseMicrophone : words.chooseCamera;
    return (
        // Asked again on opening: names come only once the browser allowed the device.
        <Dropdown onOpenChange={(_, open) => open && refresh()}>
            <MenuButton
                slots={{ root: IconButton }}
                slotProps={{
                    root: {
                        "aria-label": label,
                        "aria-busy": busy || undefined,
                        size: "sm",
                        variant: "plain",
                        title: label,
                        sx: {
                            alignSelf: "center",
                            minWidth: 24,
                            minHeight: 40,
                            px: 0,
                            color: g.text.secondary,
                            "&:focus-visible": focusRing,
                        },
                    },
                }}
            >
                {busy ? (
                    <CircularProgress size="sm" sx={{ "--CircularProgress-size": "16px" }} />
                ) : (
                    <ExpandLessRoundedIcon sx={{ fontSize: 18 }} />
                )}
            </MenuButton>
            <MenuSurface placement="top" sx={callMenu} zIndex={CALL_MENU_Z_INDEX}>
                <DeviceGroups device={device} devices={devices} />
            </MenuSurface>
        </Dropdown>
    );
};
