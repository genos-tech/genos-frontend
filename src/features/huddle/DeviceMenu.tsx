/** The list beside the microphone and camera buttons of a running call (MIP-3962). */
import ExpandLessRoundedIcon from "@mui/icons-material/ExpandLessRounded";
import { Dropdown, IconButton, MenuButton } from "@mui/joy";

import {
    MenuDivider,
    MenuGroupLabel,
    MenuRow,
    MenuSurface,
} from "../../components/ui/menu/MenuParts";
import { useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { focusRing, g } from "../../theme/tokens";
import { chooseDevice } from "./callController";
import { useHuddlePrefs } from "./prefs";
import { canChooseSpeaker, useDevices, type DeviceKind } from "./useDevices";

/** Over the full view of a call (1290). */
const LIST_Z_INDEX = 1300;

const PREF = { audioinput: "microphone", videoinput: "camera", audiooutput: "speaker" } as const;

const Devices = ({ kind, devices }: { kind: DeviceKind; devices: readonly MediaDeviceInfo[] }) => {
    const words = useTranslation(withHuddle).t.huddle.settings;
    const chosen = useHuddlePrefs()[PREF[kind]];
    const name = words[PREF[kind]];
    // The browser's own "default" entries say what ours says.
    const ofKind = devices.filter(
        (device) =>
            device.kind === kind && !["", "default", "communications"].includes(device.deviceId)
    );
    const current = ofKind.some((device) => device.deviceId === chosen) ? chosen : "";
    const options = [
        { id: "", label: words.systemDefault },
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

export const DeviceMenu = ({ device }: { device: "microphone" | "camera" }) => {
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
                        size: "sm",
                        variant: "plain",
                        sx: {
                            alignSelf: "center",
                            minWidth: 24,
                            minHeight: 40,
                            color: g.text.secondary,
                            "&:focus-visible": focusRing,
                        },
                    },
                }}
            >
                <ExpandLessRoundedIcon sx={{ fontSize: 18 }} />
            </MenuButton>
            <MenuSurface
                placement="top"
                sx={{ maxHeight: "60vh", overflow: "auto", maxWidth: 300 }}
                zIndex={LIST_Z_INDEX}
            >
                {device === "microphone" ? (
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
                    <Devices devices={devices} kind="videoinput" />
                )}
            </MenuSurface>
        </Dropdown>
    );
};
