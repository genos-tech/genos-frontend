import DiamondOutlinedIcon from "@mui/icons-material/DiamondOutlined";
import { useInRouterContext, useLocation, useNavigate } from "react-router-dom";

import { NavItem } from "../../../components/ui/nav/NavItem";
import { useTranslation } from "../../../i18n";
import { withDecisions } from "../../../i18n/sections/decisions";
import { UserProps } from "../../../types/admin";
import { DECISIONS_PATH, isDecisionsPath } from "./decisionsApi";
import { useDecisionsSummary } from "./decisionsStore";

const Row = ({ count }: { count: number }) => {
    const { t } = useTranslation(withDecisions);
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const selected = isDecisionsPath(pathname);
    return (
        <NavItem
            count={count || undefined}
            current="page"
            icon={<DiamondOutlinedIcon />}
            label={t.decisions.title}
            selected={selected}
            onClick={() => {
                if (!selected) navigate(DECISIONS_PATH);
            }}
        />
    );
};

/** The Notes sidebar's way to the Decisions list (MIP-4235). Not there until the server has
 *  answered the list, so an older server shows no row. */
export const DecisionsRow = ({ myself }: { myself: UserProps }) => {
    const { state, peopleTotal } = useDecisionsSummary(myself);
    const inRouter = useInRouterContext();
    if (state !== "ready" || !inRouter) return null;
    return <Row count={peopleTotal} />;
};
