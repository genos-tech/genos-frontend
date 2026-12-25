/**
 * MIP-3901: a task that no person closed (a merged pull request, another automation) is Genos's
 * in the activity feed, with its name and mark. A close a person made is as it was.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { v3ActivityToLegacy } from "../features/chat/adapters/v3ActivityToLegacy";
import { ActivityHeader } from "../features/chat/components/sidebar/activity/ActivityHeader";
import { hasButtonAvatar } from "../features/chat/components/sidebar/activity/hasButtonAvatar";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));

afterEach(cleanup);

const myself = { userId: "me", userName: "Me" } as never;

const closed = (actor: unknown) =>
    v3ActivityToLegacy(
        {
            id: "act-1",
            activityType: 1,
            surfaceType: 5,
            recipientUserId: "me",
            teamId: "t1",
            channelId: null,
            channelKind: null,
            messageId: null,
            actor,
            message: null,
            meta: { taskClosed: true, projectId: 1, taskId: 3, firstLineContent: "Fix it" },
            isRead: false,
            tsCreated: "2026-12-25T10:00:00Z",
        } as never,
        myself
    );

const header = (actor: unknown) =>
    render(
        <CssVarsProvider>
            <ActivityHeader
                activity={closed(actor)}
                chatTypeLookup={{ 5: "Task" }}
                isYou={false}
                myself={myself}
                setMyself={vi.fn()}
                socket={null}
                useCM={{ allChats: [] } as never}
                useTEM={{ teamMemberProfiles: {} } as never}
                useUISM={{} as never}
            />
        </CssVarsProvider>
    );

describe("a closed-task row in the activity feed", () => {
    it("says Genos, with its mark, when no person closed it", () => {
        header(null);

        expect(screen.getByText("Genos")).toBeInTheDocument();
        expect(screen.getByTestId("genos-author-avatar")).toBeInTheDocument();
        expect(hasButtonAvatar(closed(null))).toBe(false);
    });

    it("is as it was when a person closed it", () => {
        header({ userId: "u9", userName: "Ada", userEmail: "ada@test" });

        expect(screen.queryByText("Genos")).toBeNull();
        expect(screen.queryByTestId("genos-author-avatar")).toBeNull();
    });
});
