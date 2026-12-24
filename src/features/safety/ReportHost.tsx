import { useEffect } from "react";

import { toast } from "../../components/ui/feedback/toastStore";
import { getMessages } from "../../i18n";
import { screenWhenLoaded } from "../../utils/preloadableLazy";
import { useBlocks } from "./blockStore";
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

/** Draws the report dialog any menu asked for, and reads the list of blocked people for the whole
 *  app. Mount it once, in App. */
export const ReportHost = () => {
    useBlocks();
    const target = useReportTarget();
    return target ? <Dialog target={target} onClose={closeReport} /> : null;
};
