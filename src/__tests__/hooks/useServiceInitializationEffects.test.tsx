// Lint (exhaustive-deps): the start-up effects run on a team change, a service
// change and the end of loading, never because a manager is a new object, and
// they call the managers of that render.

import type { ReactNode } from "react";
import { renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useServiceInitialization } from "../../hooks/common/useServiceInitialization";

const calls: string[] = [];
let render = 0;

// A new object with new functions on every call, tagged with the render number.
const manager = () => {
    const made = new Map<string, unknown>();
    const tag = render;
    return new Proxy(
        {},
        {
            get: (_, name: string) => {
                if (name.startsWith("is")) return false;
                if (!made.has(name)) made.set(name, () => void calls.push(`${name}@${tag}`));
                return made.get(name);
            },
        }
    );
};

vi.mock("../../hooks/notes/useNoteManagement", () => ({ useNoteManagement: () => manager() }));
vi.mock("../../hooks/chats/useChatManagement", () => ({ useChatManagement: () => manager() }));
vi.mock("../../hooks/inbox/useInboxManagement", () => ({
    useInboxManagement: () => manager(),
}));

const count = (name: string) => calls.filter((c) => c.startsWith(`${name}@`)).length;

describe("useServiceInitialization effects", () => {
    beforeEach(() => {
        calls.length = 0;
        render = 0;
    });

    it("runs each effect on its own trigger only, with that render's managers", () => {
        const hook = renderHook(
            (props: { currentTeamId: string; isLoading: boolean }) => {
                render += 1;
                return useServiceInitialization({
                    myself: { userId: "u1" } as never,
                    accessToken: "tok",
                    socketInstance: null,
                    ...props,
                });
            },
            {
                initialProps: { currentTeamId: "t1", isLoading: true },
                wrapper: ({ children }: { children: ReactNode }) => (
                    <MemoryRouter initialEntries={["/workspace/chat"]}>{children}</MemoryRouter>
                ),
            }
        );
        expect(count("initializeNoteStates")).toBe(1);
        expect(count("funcSetAllChats")).toBe(0);

        hook.rerender({ currentTeamId: "t1", isLoading: true });
        expect(count("initializeNoteStates")).toBe(1);

        hook.rerender({ currentTeamId: "t1", isLoading: false });
        expect(calls).toContain(`funcSetAllChats@${render}`);
        hook.rerender({ currentTeamId: "t1", isLoading: false });
        expect(count("funcSetAllChats")).toBe(1);

        hook.rerender({ currentTeamId: "t2", isLoading: false });
        expect(count("initializeNoteStates")).toBe(2);
        expect(calls).toContain(`initializeNoteStates@${render}`);
        expect(count("funcSetAllChats")).toBe(1);
    });
});
