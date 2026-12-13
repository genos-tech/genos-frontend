/**
 * The app-root preference values stay the same object across re-renders of the app.
 *
 * These providers sit in `App`'s JSX, and `App` renders several times on every task switch. A new
 * value object on each render makes React search the whole tree (every table row) for readers and
 * render each of them again (MIP-3032).
 */

import { memo, ReactNode } from "react";
import { render, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useCalendarModalState } from "../context/CalendarModalContext";
import { useMentionGroupModalState } from "../context/MentionGroupModalContext";
import { useBubbleActionsPreference } from "../hooks/common/bubbleActionsPreferenceState";
import { useDensityPreference } from "../hooks/common/densityContext";
import { useDoubleClickTodoPreference } from "../hooks/common/doubleClickTodoPreferenceState";
import { useQuickAddRequiredFieldsPreference } from "../hooks/common/quickAddRequiredFieldsPreferenceState";
import { useQuickReactionsPreference } from "../hooks/common/quickReactionsState";
import { useTaskSortPreferences } from "../hooks/common/taskSortPreferencesState";
import { useThemePreference } from "../hooks/common/themePreferenceContext";
import { BubbleActionsPreferenceProvider } from "../hooks/common/useBubbleActionsPreference";
import { DoubleClickTodoPreferenceProvider } from "../hooks/common/useDoubleClickTodoPreference";
import { useNotifications } from "../hooks/common/useNotifications";
import { QuickAddRequiredFieldsPreferenceProvider } from "../hooks/common/useQuickAddRequiredFieldsPreference";
import { QuickReactionsPreferenceProvider } from "../hooks/common/useQuickReactionsPreference";
import { TaskSortPreferencesProvider } from "../hooks/common/useTaskSortPreferences";
import { ThemePreferenceProvider } from "../hooks/common/useThemePreference";
import type { UserProps } from "../types/admin";

// The real providers hand out stable functions; these stand-ins do too.
vi.mock("../hooks/common/uiSettingsState", () => {
    const stable = { loaded: false, get: (_k: string, f: unknown) => f, set: () => {} };
    return { useUiSettings: () => stable };
});
vi.mock("@mui/joy/styles", async (importOriginal) => {
    const scheme = { setMode: () => {} };
    return {
        ...(await importOriginal<typeof import("@mui/joy/styles")>()),
        useColorScheme: () => scheme,
    };
});

const readers: [string, () => unknown][] = [
    ["theme", useThemePreference],
    ["density", useDensityPreference],
    ["message actions", useBubbleActionsPreference],
    ["quick reactions", useQuickReactionsPreference],
    ["double-click to-do", useDoubleClickTodoPreference],
    ["quick add", useQuickAddRequiredFieldsPreference],
    ["task sort", useTaskSortPreferences],
];

const Providers = ({ children }: { children: ReactNode }) => (
    <ThemePreferenceProvider>
        <BubbleActionsPreferenceProvider>
            <QuickReactionsPreferenceProvider>
                <DoubleClickTodoPreferenceProvider>
                    <QuickAddRequiredFieldsPreferenceProvider>
                        <TaskSortPreferencesProvider>{children}</TaskSortPreferencesProvider>
                    </QuickAddRequiredFieldsPreferenceProvider>
                </DoubleClickTodoPreferenceProvider>
            </QuickReactionsPreferenceProvider>
        </BubbleActionsPreferenceProvider>
    </ThemePreferenceProvider>
);

describe("app-root preference providers", () => {
    it("a memoised reader renders once across parent re-renders", () => {
        const renders: Record<string, number> = {};
        const consumers = readers.map(([name, useValue]) => {
            const Reader = memo(() => {
                useValue();
                renders[name] = (renders[name] ?? 0) + 1;
                return null;
            });
            return <Reader key={name} />;
        });
        const tree = (tick: number) => (
            <Providers>
                <div data-tick={tick}>{consumers}</div>
            </Providers>
        );
        const view = render(tree(0));
        for (let i = 1; i <= 5; i += 1) view.rerender(tree(i));
        expect(renders).toEqual(Object.fromEntries(readers.map(([name]) => [name, 1])));
        view.unmount();
    });

    it("the notification state is the same object while nothing in it changes", () => {
        const myself = {} as UserProps;
        const seen: unknown[] = [];
        const Probe = ({ tick }: { tick: number }) => {
            seen.push(useNotifications(myself, null));
            return <span>{tick}</span>;
        };
        const view = render(<Probe tick={0} />);
        const settled = seen[seen.length - 1];
        view.rerender(<Probe tick={1} />);
        view.rerender(<Probe tick={2} />);
        expect(seen[seen.length - 1]).toBe(settled);
        view.unmount();
    });

    it("the calendar and @group pop-up states are the same object while closed", () => {
        for (const useValue of [useCalendarModalState, useMentionGroupModalState]) {
            const hook = renderHook(() => useValue());
            const first = hook.result.current;
            hook.rerender();
            expect(hook.result.current).toBe(first);
            hook.unmount();
        }
    });
});
