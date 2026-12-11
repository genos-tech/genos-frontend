/**
 * MIP-2999: the create form can open on a chat page, where the project's milestones and sprints
 * are not read until something shows them. It says they are wanted.
 */
import { Component, type ReactNode } from "react";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CreateTaskForm } from "../features/tasks/components/contents/CreateTaskForm";

const demand = vi.hoisted(() => vi.fn());
vi.mock("../hooks/tasks/useDemandProjectExtras", () => ({ useDemandProjectExtras: demand }));
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "test-token" }),
}));

// The call under test is the form's first: the rest of it need not draw from empty stand-ins.
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
    state = { failed: false };
    static getDerivedStateFromError() {
        return { failed: true };
    }
    render() {
        return this.state.failed ? null : this.props.children;
    }
}

describe("CreateTaskForm", () => {
    it("says the milestone and sprint lists are wanted", () => {
        const useSM = {} as never;
        vi.spyOn(console, "error").mockImplementation(() => {});

        render(
            <Boundary>
                <CreateTaskForm
                    myself={{ teamId: "t1", userId: "u1" } as never}
                    setMyself={() => {}}
                    socket={null}
                    useCM={{} as never}
                    useNM={{} as never}
                    usePM={{} as never}
                    useSM={useSM}
                    useTEM={{} as never}
                    useTM={{} as never}
                    useUISM={{} as never}
                />
            </Boundary>
        );

        expect(demand).toHaveBeenCalledWith(useSM);
        vi.restoreAllMocks();
    });
});
