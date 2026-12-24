import { useState, type ReactNode } from "react";
import BlockRoundedIcon from "@mui/icons-material/BlockRounded";

import type { MoreMenuItem } from "../../components/ui/MoreMenu";
import { useTranslation } from "../../i18n";
import { withSafety } from "../../i18n/sections/safety";
import { BlockDialog } from "./BlockDialog";
import { useBlocks } from "./blockStore";
import { useSafetyOn } from "./safetySwitch";
import { useBlockActions } from "./useBlockActions";

type Person = { userId: string; userName: string };

/**
 * "Block…" or "Unblock" for a "…" menu, and the question it opens. Nothing while the switch is off
 * or when `person` is null (the reader, or nobody).
 */
export const useBlockMenuItems = (
    person: Person | null,
    { hostZIndex }: { hostZIndex?: number } = {}
): { items: MoreMenuItem[]; dialog: ReactNode } => {
    const { t } = useTranslation(withSafety);
    const on = useSafetyOn();
    const { people } = useBlocks();
    const { unblock } = useBlockActions();
    const [asking, setAsking] = useState(false);
    if (!on || !person) return { items: [], dialog: null };

    const blocked = people.has(person.userId);
    return {
        items: [
            {
                danger: !blocked,
                icon: <BlockRoundedIcon sx={{ fontSize: 18 }} />,
                id: "block",
                kind: "block",
                label: blocked ? t.safety.block.unblock : t.safety.menu.block,
                onClick: () => (blocked ? void unblock(person) : setAsking(true)),
                visible: true,
            },
        ],
        dialog: asking && (
            <BlockDialog
                hostZIndex={hostZIndex}
                person={person}
                onClose={() => setAsking(false)}
            />
        ),
    };
};
