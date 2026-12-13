/**
 * MIP-3238: the desktop thread header's badge reads in the app's language.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ThreadChatPaneHeader } from "../features/chat/components/headers/ThreadChatPaneHeader";

vi.mock("../hooks/common/useIsMobile", () => ({ useIsMobile: () => false }));
vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "token" }) }));
vi.mock("../i18n", async () => {
    const { ja } = await import("../i18n/locales/ja");
    return { useTranslation: () => ({ t: ja }) };
});
vi.mock("../features/chat/context/chatContextState", () => ({
    useChatContext: () => ({
        currentThreadTaskId: -1,
        usePM: { currentProject: null, setCurrentProject: vi.fn() },
    }),
}));
vi.mock("../features/threadAsk/useThreadAsk", () => ({
    useThreadAsk: () => ({ open: vi.fn() }),
}));
vi.mock("../features/threadAsk/ThreadAskModal", () => ({ ThreadAskModal: () => null }));
vi.mock("../services/notifications/MuteTargetButton", () => ({
    MuteTargetButton: () => null,
}));
vi.mock("../components/ui/avatars/AvatarContext", () => ({
    useResolvedUserName: (_id: unknown, fallback: string) => fallback,
}));
vi.mock("../features/chat/components/shared/ExternalChatChip", () => ({
    ExternalChatChip: () => null,
}));

afterEach(cleanup);

describe("the desktop thread header badge", () => {
    it("is in the app's language", () => {
        const useCM = {
            allChats: [],
            currentThreadChat: {
                chatId: "c1",
                chatName: "Partner",
                chatType: 2,
                dmPartnerUser: { userId: "other" },
                messages: [],
                project: { projectId: "p9" },
                threadId: "t1",
            },
            setCurrentThreadChat: vi.fn(),
            setIsMainChatVisible: vi.fn(),
            setIsThreadVisible: vi.fn(),
        };
        render(
            <CssVarsProvider>
                <ThreadChatPaneHeader
                    myself={{ userId: "me" } as never}
                    threadTaskMeta={null}
                    useCM={useCM as never}
                    useNM={{} as never}
                    useTM={{} as never}
                />
            </CssVarsProvider>
        );
        expect(screen.getByText("スレッド")).toBeTruthy();
        expect(screen.queryByText("Thread")).toBeNull();
    });
});
