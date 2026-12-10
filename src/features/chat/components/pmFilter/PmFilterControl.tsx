import { useEffect, useState } from "react";

import type { PmCardFilterHandle } from "../../hooks/usePmCardFilter";
import { PmFilterMenu } from "./PmFilterMenu";
import { PmFilterChoices, PmFilterPanel } from "./PmFilterPanel";

type Props = {
    handle: PmCardFilterHandle;
    choices: PmFilterChoices;
    /** Asked for when Customize opens: the lists it offers may not be loaded yet. */
    ensureLoaded?: () => void;
};

/** The project chat's filter in the header: the menu, and the Customize panel it opens. */
export const PmFilterControl = ({ handle, choices, ensureLoaded }: Props) => {
    const [customizing, setCustomizing] = useState(false);
    useEffect(() => {
        if (customizing) ensureLoaded?.();
    }, [customizing, ensureLoaded]);

    return (
        <>
            <PmFilterMenu handle={handle} onCustomize={() => setCustomizing(true)} />
            {customizing && (
                <PmFilterPanel
                    choices={choices}
                    state={handle.state}
                    onApply={handle.setState}
                    onClose={() => setCustomizing(false)}
                />
            )}
        </>
    );
};
