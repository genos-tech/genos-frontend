import { useState } from "react";

import { Toast } from "../../../components/ui/feedback/Toast";
import { useAuth } from "../../../context/authState";
import { useTranslation } from "../../../i18n";
import { createEvent, deleteEvent, getEvent } from "../../integrations/services/calendar";
import { redirectToOAuthConnect } from "../../integrations/services/oauth";

type Problem = {
    text: string;
    /** The label of the button that runs Google's consent again. */
    action?: string;
};

/**
 * Makes a Google Meet link, for the chat's "/" menu and the phone header's "…" menu.
 *
 * A link comes from a calendar event, which is deleted at once: Google keeps the meeting space
 * valid for hours after it, so the calendar stays clean.
 *
 * `createMeetLink` answers `null` when there is no link; `meetToast` then says why, and the
 * caller renders it.
 */
export const useMeetLink = () => {
    const { accessToken } = useAuth();
    const { t } = useTranslation();
    const [problem, setProblem] = useState<Problem | null>(null);

    const createMeetLink = async (): Promise<string | null> => {
        if (!accessToken) return null;
        setProblem(null);

        const now = new Date();
        const inOneHour = new Date(now.getTime() + 60 * 60 * 1000);
        const event = await createEvent(
            accessToken,
            {
                add_meet: true,
                end: { dateTime: inOneHour.toISOString() },
                start: { dateTime: now.toISOString() },
                summary: t.chat.headers.quickMeetEventTitle,
            },
            (err) => setProblem({ text: err || t.chat.headers.quickMeetFailed })
        );
        if (event === "google_not_connected") {
            setProblem({ text: t.chat.headers.quickMeetNotConnected });
            return null;
        }
        if (event === "calendar_scope_missing") {
            setProblem({
                action: t.chat.headers.quickMeetGrant,
                text: t.chat.headers.quickMeetScopeMissing,
            });
            return null;
        }
        if (event === "google_reauth_required") {
            setProblem({
                action: t.chat.headers.quickMeetReconnect,
                text: t.chat.headers.quickMeetReauth,
            });
            return null;
        }
        if (!event) return null;

        // The link may still be "pending" on the create response: ask for up to ~5 s.
        let link = event.hangoutLink;
        for (let i = 0; !link && i < 5; i++) {
            await new Promise((r) => setTimeout(r, 1000));
            const refreshed = await getEvent(accessToken, event.id);
            if (refreshed && typeof refreshed === "object" && "hangoutLink" in refreshed) {
                link = refreshed.hangoutLink;
            }
        }

        void deleteEvent(accessToken, event.id);

        if (!link) {
            setProblem({ text: t.chat.headers.quickMeetFailed });
            return null;
        }
        return link;
    };

    const grant = () => {
        if (!accessToken) return;
        setProblem(null);
        // To Google's consent page; its callback adds the scope to the connected account.
        void redirectToOAuthConnect("google", accessToken, undefined, () => undefined);
    };

    const meetToast = (
        <Toast
            action={problem?.action ? { label: problem.action, onClick: grant } : undefined}
            duration={4000}
            open={problem !== null}
            tone="danger"
            onClose={() => setProblem(null)}
        >
            {problem?.text}
        </Toast>
    );

    return { createMeetLink, meetToast };
};
