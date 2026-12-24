import { useEffect, useRef } from "react";

import { toast } from "../../components/ui/feedback/toastStore";
import { useWakeRefresh } from "../../hooks/common/useWakeRefresh";
import { getMessages } from "../../i18n";
import { screenWhenLoaded } from "../../utils/preloadableLazy";
import { onBlocksChanged, useBlocks } from "./blockStore";
import { closeReport, useReportTarget, type ReportTarget } from "./reportStore";

type Props = { target: ReportTarget; onClose: () => void };

/** The code of the dialog could not be fetched: say so instead of a button that does nothing. */
const NotLoaded = ({ onClose }: Props) => {
    useEffect(() => {
        toast.error(getMessages().common.errors.generic);
        onClose();
    }, [onClose]);
    return null;
};

const Dialog = screenWhenLoaded<Props>(
    () => import("./ReportDialog").then((m) => m.ReportDialog),
    NotLoaded
);

const RETRY_MS = 30_000;

/** The list of blocked people for the whole app. Without it nobody is blocked on this device, so a
 *  read that failed is tried again, and coming back reads what changed on another device. */
const useKeepBlocksTrue = () => {
    const { status, reload } = useBlocks();
    const again = useRef(reload);
    again.current = reload;
    useWakeRefresh(() => again.current(), { idleThresholdMs: 60_000 });
    useEffect(() => onBlocksChanged(() => again.current()), []);
    useEffect(() => {
        if (status !== "error") return;
        const timer = setTimeout(() => again.current(), RETRY_MS);
        return () => clearTimeout(timer);
    }, [status]);
};

/** Draws the report dialog any menu asked for, and keeps the list of blocked people. Mount it once, in App. */
export const ReportHost = () => {
    useKeepBlocksTrue();
    const target = useReportTarget();
    return target ? <Dialog target={target} onClose={closeReport} /> : null;
};
