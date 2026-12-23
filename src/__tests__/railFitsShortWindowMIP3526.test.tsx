/**
 * MIP-3526: the rail's tiles tighten when the window is short, so the last one
 * (Sign out) is not left half under the avatar. At 1280x800 with the
 * notifications bar above the shell, `--app-vh` is 756px.
 *
 * jsdom has no layout, so this reads the two `clamp()` rules the rail declares
 * and adds up the column with the sizes measured in Chromium.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, render, screen } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { cssOf } from "./utils/cssOf";

import { Sidebar } from "../components/layout/sidebar";
import { PERMISSION_BANNER_HEIGHT } from "../services/notifications/PermissionBanner";

vi.mock("../hooks/common/useIsMobile", () => ({ useIsMobile: () => false }));
vi.mock("../hooks/common/useSidebarVisibility", async () => ({
    ...(await vi.importActual<object>("../hooks/common/useSidebarVisibility")),
    useSidebarVisibility: () => ({ isVisible: () => true, loading: false, setVisible: () => {} }),
}));
vi.mock("../features/admin/components/teamDropdown", () => ({ TeamDropdown: () => null }));
vi.mock("../components/layout/SettingsModal", () => ({ SettingsModal: () => null }));
vi.mock("../features/admin/components/modals/ModalUserProfile", () => ({
    UserProfile: () => null,
}));
vi.mock("../components/ui/avatars/avatarWithStatus", () => ({ AvatarWithStatus: () => null }));
vi.mock("../hooks/common/useSignOut", () => ({ useSignOut: () => async () => {} }));

afterEach(cleanup);

/** Header, two rules and the avatar row: what the scrolling column does not get. */
const CHROME = 140;
/** The column at full spacing (9 tiles, 7 gaps), measured. */
const COLUMN = 672;

/** `clamp(Apx, calc((var(--app-vh) - Bpx) / C), Dpx)` at a given `--app-vh`. */
const resolve = (css: string, property: string, appVh: number): number => {
    const rule = new RegExp(
        `${property}:\\s*clamp\\((\\d+)px,\\s*calc\\(\\(var\\(--app-vh\\) - (\\d+)px\\) / (\\d+)\\),\\s*(\\d+)px\\)`
    ).exec(css);
    expect(rule, `${property} follows --app-vh`).not.toBeNull();
    const [, min, offset, divisor, max] = rule!.map(Number);
    return Math.min(max, Math.max(min, (appVh - offset) / divisor));
};

const mountRail = () =>
    render(
        <CssVarsProvider>
            <BrowserRouter>
                <Sidebar
                    myself={{} as never}
                    setMyself={() => {}}
                    socket={null}
                    useCM={{ unReadChatAndActivityCounts: 0 } as never}
                    useIM={{ unReadInboxItemCount: 0 } as never}
                    useTEM={{ teamMemberProfiles: {} } as never}
                    useUISM={{} as never}
                    onOpenGenos={() => {}}
                    onOpenHistory={() => {}}
                    onOpenTodo={() => {}}
                />
            </BrowserRouter>
        </CssVarsProvider>
    );

describe("the rail in a short window", () => {
    const column = (appVh: number) => {
        const button = screen.getByText("Sign out").closest('[role="button"]') as HTMLElement;
        const list = button.closest("ul") as HTMLElement;
        const padding = resolve(cssOf(button), "padding", appVh);
        const gap = resolve(cssOf(list), "gap", appVh);
        return { padding, gap, height: COLUMN - 18 * (8 - padding) - 7 * (6 - gap) };
    };

    it.each([
        ["800px window", 800],
        ["800px window under the notifications bar", 800 - PERMISSION_BANNER_HEIGHT],
        ["720px window under the notifications bar", 720 - PERMISSION_BANNER_HEIGHT],
    ])("holds every tile in a %s", (_name, appVh) => {
        mountRail();
        expect(column(appVh).height).toBeLessThanOrEqual(appVh - CHROME);
    });

    it("keeps the full spacing where there is room", () => {
        mountRail();
        expect(column(900)).toMatchObject({ padding: 8, gap: 6 });
    });
});
