/**
 * The task graph reads itself again when the modal it opened closes (MIP-3180): a link added
 * there announces nothing else, and the map must show it.
 */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AuthContext } from "../context/authState";
import { useTaskGraphData } from "../features/tasks/diagram/hooks/useTaskGraphData";
import { UrlLinkModalProvider } from "../hooks/common/UrlLinkModalContext";
import { emitUrlLinkModalClosed } from "../hooks/common/urlLinkModalEvents";
import { I18nProvider } from "../i18n";

const loadTaskGraph = vi.fn().mockResolvedValue({
    rootTaskId: 1,
    tasks: [{ id: "10", projectId: 3, isMilestone: false }],
    externalTasks: [],
    dependencyEdges: [],
});
vi.mock("../features/tasks/diagram/services/loadTaskGraph", () => ({
    loadTaskGraph: (...args: unknown[]) => loadTaskGraph(...args),
}));
vi.mock("../features/tasks/hooks/useDeleteTask", () => ({ useDeleteTask: () => vi.fn() }));

describe("the task modal over the map", () => {
    it("reloads the graph on close, only for a modal the graph opened", async () => {
        const openModalByHref = vi.fn(() => "opened" as const);
        const { result } = renderHook(
            () =>
                useTaskGraphData({
                    myself: {} as never,
                    projectId: 3,
                    rootTaskId: 1,
                    useTM: {} as never,
                    usePM: {} as never,
                    onCloseModal: vi.fn(),
                    diagramZIndex: 1,
                    withOverview: false,
                }),
            {
                wrapper: ({ children }) => (
                    <AuthContext.Provider value={{ accessToken: "t", setAccessToken: vi.fn() }}>
                        <I18nProvider>
                            <UrlLinkModalProvider value={{ openModalByHref }}>
                                {children}
                            </UrlLinkModalProvider>
                        </I18nProvider>
                    </AuthContext.Provider>
                ),
            }
        );
        await act(async () => {});
        loadTaskGraph.mockClear();

        // Somebody else's modal closing is none of the graph's business.
        await act(async () => emitUrlLinkModalClosed());
        expect(loadTaskGraph).not.toHaveBeenCalled();

        act(() => result.current.openPreview(10));
        expect(openModalByHref).toHaveBeenCalledWith(
            "/workspace/tasks/project/3/task/10",
            expect.anything()
        );
        await act(async () => emitUrlLinkModalClosed());
        await act(async () => emitUrlLinkModalClosed());
        expect(loadTaskGraph).toHaveBeenCalledTimes(1);
    });
});
