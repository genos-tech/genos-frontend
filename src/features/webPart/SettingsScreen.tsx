import { useState } from "react";
import { useSearchParams } from "react-router-dom";

import {
    LazySettingsModal,
    type SettingsModalProps,
} from "../../components/layout/LazySettingsModal";
import { useOpenSettingsRequest } from "../../components/layout/settingsEvents";
import { tellApp } from "./webPart";

type Tab = SettingsModalProps["initialTab"];

/** The settings as a screen of the phone app (MIP-3500), on the tab that the address names. */
export const SettingsScreen = (
    props: Omit<SettingsModalProps, "initialTab" | "onClose" | "open">
) => {
    const [search] = useSearchParams();
    const [tab, setTab] = useState(() => (search.get("tab") ?? undefined) as Tab);
    // Something in the settings that leads to another tab of them.
    useOpenSettingsRequest((wanted) => setTab(wanted as Tab));
    return (
        <LazySettingsModal
            {...props}
            initialTab={tab}
            open
            onClose={() => tellApp({ type: "close" })}
        />
    );
};
