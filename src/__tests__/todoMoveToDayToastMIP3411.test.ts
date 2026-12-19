// The toast that follows "Move to a day…" (MIP-3411): it names the day, "Show" is wired to
// the caller's reveal, and a failed move says so instead of announcing a move that did not
// happen.

import { afterEach, describe, expect, it, vi } from "vitest";

import { toast } from "../components/ui/feedback/toastStore";
import { announceMoveToDay, movedDayLabel } from "../features/chat/components/todo/todoMoveToDay";
import { enFull as en } from "../i18n/locales/en/full";

type Catalog = {
    chat: { todoPane: { moveToDay: { moved: string; show: string; failed: string } } };
};
const strings = (en as unknown as Catalog).chat.todoPane.moveToDay;

describe("Move to a day toast", () => {
    afterEach(() => vi.restoreAllMocks());

    it("labels the day with its weekday, short month and day", () => {
        expect(movedDayLabel("2026-12-23", "en")).toBe("Wed, Dec 23");
    });

    it("says where it went, with a Show action that runs the reveal", () => {
        const success = vi.spyOn(toast, "success").mockReturnValue("id");
        const onShow = vi.fn();
        announceMoveToDay({ moved: true, localDate: "2026-12-23", locale: "en", strings, onShow });

        expect(success).toHaveBeenCalledTimes(1);
        const [message, opts] = success.mock.calls[0];
        expect(message).toBe("Moved to Wed, Dec 23");
        expect(opts?.action?.label).toBe("Show");
        opts?.action?.onClick();
        expect(onShow).toHaveBeenCalledTimes(1);
    });

    it("says so when the move failed, and offers no Show", () => {
        const success = vi.spyOn(toast, "success").mockReturnValue("id");
        const error = vi.spyOn(toast, "error").mockReturnValue("id");
        announceMoveToDay({
            moved: false,
            localDate: "2026-12-23",
            locale: "en",
            strings,
            onShow: vi.fn(),
        });
        expect(error).toHaveBeenCalledWith("Couldn't move the to-do");
        expect(success).not.toHaveBeenCalled();
    });
});
