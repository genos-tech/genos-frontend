import { useTranslation } from "../../../i18n";
import { BootScreen } from "./InitialLoad";

/** The boot screen while a team switch is under way (MIP-2776). */
export const SwitchingTeamScreen = () => {
    const { t } = useTranslation();
    return <BootScreen subtitle={t.common.initialLoad.switchingTeam} />;
};
