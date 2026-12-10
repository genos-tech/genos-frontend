import FilterListRoundedIcon from "@mui/icons-material/FilterListRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import PlaylistAddCheckRoundedIcon from "@mui/icons-material/PlaylistAddCheckRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import VerifiedUserRoundedIcon from "@mui/icons-material/VerifiedUserRounded";

import { MoreMenu, MoreMenuItem } from "../../../../components/ui/MoreMenu";
import { useTranslation } from "../../../../i18n";
import type { PmCardFilterHandle } from "../../hooks/usePmCardFilter";
import { PM_PRESETS, PmPreset } from "../../utils/pmCardFilter";

const PRESET_ICONS: Record<PmPreset, React.ElementType> = {
    all: GroupsRoundedIcon,
    mine: PersonRoundedIcon,
    open: PlaylistAddCheckRoundedIcon,
    mineOpen: VerifiedUserRoundedIcon,
};

type Props = {
    handle: PmCardFilterHandle;
    /** Opens the Customize panel. */
    onCustomize: () => void;
};

/**
 * The project chat's filter button: four presets, and "Customize…" below them for the few who
 * want more. Nothing else is shown here, on purpose (MIP-3053): the options live in the panel.
 */
export const PmFilterMenu = ({ handle, onCustomize }: Props) => {
    const { t } = useTranslation();
    const words = t.chat.pmFilter;
    const activePreset = handle.state.kind === "preset" ? handle.state.preset : null;
    const isCustom = handle.state.kind === "custom";

    const items: MoreMenuItem[] = [
        ...PM_PRESETS.map((preset) => {
            const Icon = PRESET_ICONS[preset];
            return {
                id: preset,
                label: words.presets[preset],
                icon: <Icon />,
                active: activePreset === preset,
                onClick: () => handle.setState({ kind: "preset", preset }),
            };
        }),
        {
            id: "customize",
            label: isCustom ? `${words.customize} · ${words.custom}` : words.customize,
            icon: <TuneRoundedIcon />,
            active: isCustom,
            divider: true,
            onClick: onCustomize,
        },
    ];

    const on = handle.narrowing;
    return (
        <MoreMenu
            ariaLabel={words.button}
            items={items}
            menuMinWidth={230}
            placement="bottom-end"
            tooltip={words.button}
            TriggerIcon={FilterListRoundedIcon}
            triggerSx={
                on
                    ? { bgcolor: "primary.softBg", color: "primary.softColor" }
                    : handle.paused
                      ? { color: "primary.plainColor" }
                      : undefined
            }
        />
    );
};
