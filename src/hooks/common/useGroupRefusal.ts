import { useCallback, useEffect, useState } from "react";

import { useTranslation } from "../../i18n";
import { GroupRefusalCode, onGroupRefusal } from "../../services/mentionGroupsApi";

/** The sentence for the rule the server applied when it refused a change to a group (MIP-2962). */
export const useRefusalText = () => {
    const { t } = useTranslation();
    const s = t.common.groupLinks;
    return useCallback(
        (code: GroupRefusalCode | null | undefined): string | null =>
            code === "locked"
                ? s.refusalLocked
                : code === "members_policy_managers"
                  ? s.policyOnlyManagers
                  : code === "not_owner"
                    ? s.refusalNotOwner
                    : null,
        [s]
    );
};

const REFUSAL_MS = 10_000;

/**
 * The latest refusal of a group change, as a translated sentence: shown next to the control the
 * person used. `clear` runs when they try again. Null while nothing was refused.
 */
export const useGroupRefusal = (): { message: string | null; clear: () => void } => {
    const text = useRefusalText();
    const [code, setCode] = useState<GroupRefusalCode | null>(null);
    useEffect(() => onGroupRefusal(setCode), []);
    // The sentence stays long enough to read, then goes: a refusal is not a state of the group.
    useEffect(() => {
        if (!code) return undefined;
        const timer = setTimeout(() => setCode(null), REFUSAL_MS);
        return () => clearTimeout(timer);
    }, [code]);
    const clear = useCallback(() => setCode(null), []);
    return { message: text(code), clear };
};
