/**
 * What "Move to a day…" says once the move is done (MIP-3411): a toast that names the day the
 * to-do went to, with "Show" to bring it back into view. A failed move says so: the to-do has
 * not left its day (the move is not optimistic), so the person is told why nothing changed.
 */
import dayjs from "dayjs";

import { toast } from "../../../../components/ui/feedback/toastStore";
import { fmt } from "../../../../i18n";
import { formatCalendarDate } from "../../../calendar/utils/monthGrid";

type Strings = { moved: string; show: string; failed: string };

/** "Tue, Dec 23", in the app's language. */
export const movedDayLabel = (localDate: string, locale: string): string =>
    formatCalendarDate(dayjs(localDate), locale, {
        weekday: "short",
        month: "short",
        day: "numeric",
    });

export const announceMoveToDay = ({
    moved,
    localDate,
    locale,
    strings,
    onShow,
}: {
    moved: boolean;
    localDate: string;
    locale: string;
    strings: Strings;
    /** "Show": scroll to the to-do and highlight it. */
    onShow: () => void;
}): void => {
    if (!moved) {
        toast.error(strings.failed);
        return;
    }
    toast.success(fmt(strings.moved, { day: movedDayLabel(localDate, locale) }), {
        action: { label: strings.show, onClick: onShow },
    });
};
