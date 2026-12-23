/**
 * MIP-3524: a to-do title stops at 512 characters in every field, and a save
 * the server refuses keeps what was typed.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ModalScheduledTodos } from "../features/chat/components/todo/ModalScheduledTodos";
import { TodoCategorySection } from "../features/chat/components/todo/TodoCategorySection";
import { TodoItemRow } from "../features/chat/components/todo/TodoItemRow";
import { getMessages } from "../i18n";
import { TodoItemProps } from "../types/chat";

const t = getMessages().chat.todoPane;

const item: TodoItemProps = {
    itemId: 88,
    groupId: 1,
    categoryId: null,
    parentItemId: null,
    title: "ship the fix",
    notes: null,
    isCompleted: false,
    sortOrder: 0,
    tsCreatedAt: "2026-07-12T00:00:00Z",
    tsUpdatedAt: "2026-07-12T00:00:00Z",
    tsCompletedAt: null,
};

const common = {
    categories: [],
    localDate: "2026-07-12",
    myself: {} as never,
    setMyself: vi.fn(),
    socket: null,
    useCM: {} as never,
    useTEM: {} as never,
    useUISM: {} as never,
    onCategoryCreate: vi.fn(),
};

const renderSection = (onAddItem: () => Promise<boolean>) =>
    render(
        <CssVarsProvider>
            <TodoCategorySection
                {...common}
                categoryId={null}
                items={[]}
                title="General"
                onAddItem={onAddItem}
                onAddSubitem={vi.fn()}
                onDeleteItem={vi.fn()}
                onPatchItem={vi.fn()}
            />
        </CssVarsProvider>
    );

type RowHandlers = {
    onAddSubitem?: (id: number, title: string) => Promise<boolean>;
    onTitleCommit?: (id: number, title: string) => Promise<boolean>;
};

const renderRow = (handlers: RowHandlers = {}) =>
    render(
        <CssVarsProvider>
            <TodoItemRow
                {...common}
                item={item}
                onAddSubitem={handlers.onAddSubitem ?? vi.fn()}
                onCategoryChange={vi.fn()}
                onDelete={vi.fn()}
                onNotesCommit={vi.fn()}
                onTitleCommit={handlers.onTitleCommit ?? vi.fn()}
                onToggleComplete={vi.fn()}
            />
        </CssVarsProvider>
    );

const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const enter = (el: HTMLElement) => fireEvent.keyDown(el, { key: "Enter" });

const openSubitemField = () => {
    fireEvent.click(screen.getByRole("button", { name: t.addSubitem }));
    return screen.getByPlaceholderText(t.addSubitemPlaceholder) as HTMLInputElement;
};

describe("to-do title fields stop at 512 characters", () => {
    it("add field", () => {
        renderSection(vi.fn());
        expect(screen.getByPlaceholderText(t.addItemPlaceholder)).toHaveAttribute(
            "maxlength",
            "512"
        );
    });

    it("title editor and sub-item field", () => {
        renderRow();
        expect(openSubitemField()).toHaveAttribute("maxlength", "512");
        fireEvent.click(screen.getByText(item.title));
        expect(screen.getByDisplayValue(item.title)).toHaveAttribute("maxlength", "512");
    });

    it("repeating to-do form", () => {
        render(
            <CssVarsProvider>
                <ModalScheduledTodos
                    categories={[]}
                    schedules={[]}
                    open
                    onAdd={vi.fn()}
                    onClose={vi.fn()}
                    onRemove={vi.fn()}
                    onUpdate={vi.fn()}
                />
            </CssVarsProvider>
        );
        expect(screen.getByPlaceholderText(t.schedule.titlePlaceholder)).toHaveAttribute(
            "maxlength",
            "512"
        );
    });
});

describe.each([
    [
        "add field",
        (save: () => Promise<boolean>) => {
            renderSection(save);
            return screen.getByPlaceholderText(t.addItemPlaceholder) as HTMLInputElement;
        },
    ],
    [
        "sub-item field",
        (save: () => Promise<boolean>) => {
            renderRow({ onAddSubitem: save });
            return openSubitemField();
        },
    ],
])("the %s", (_name, mount) => {
    /** A save that answers when the test says so. */
    const slowSave = () => {
        const answers: ((ok: boolean) => void)[] = [];
        const save = vi.fn(() => new Promise<boolean>((resolve) => answers.push(resolve)));
        const answer = (n: number, ok: boolean) => act(async () => answers[n](ok));
        return { save, answer };
    };

    it("empties at once and sends every Enter", async () => {
        const { save, answer } = slowSave();
        const field = mount(save);
        type(field, "call Sam");
        enter(field);
        expect(field.value).toBe("");
        type(field, "buy milk");
        enter(field);
        expect(save).toHaveBeenCalledTimes(2);
        await answer(0, true);
        await answer(1, true);
        expect(field.value).toBe("");
    });

    it("never joins what is typed after Enter with the sent text", async () => {
        const { save, answer } = slowSave();
        const field = mount(save);
        type(field, "call Sam");
        enter(field);
        type(field, "buy milk");
        expect(field.value).toBe("buy milk");
        await answer(0, true);
        expect(field.value).toBe("buy milk");
    });

    it("puts a refused text back into the empty field", async () => {
        const { save, answer } = slowSave();
        const field = mount(save);
        type(field, "call Sam");
        enter(field);
        await answer(0, false);
        expect(field.value).toBe("call Sam");
    });

    it("puts a refused text in front of what was typed since", async () => {
        const { save, answer } = slowSave();
        const field = mount(save);
        type(field, "call Sam");
        enter(field);
        type(field, "buy milk");
        await answer(0, false);
        expect(field.value).toBe("call Sam buy milk");
    });

    it("keeps the order when two sends are refused", async () => {
        const { save, answer } = slowSave();
        const field = mount(save);
        type(field, "call Sam");
        enter(field);
        type(field, "buy milk");
        enter(field);
        type(field, "water");
        await answer(0, false);
        await answer(1, false);
        expect(field.value).toBe("call Sam buy milk water");
    });
});

describe("the title editor", () => {
    const edit = async (ok: boolean) => {
        const onTitleCommit = vi.fn().mockResolvedValue(ok);
        renderRow({ onTitleCommit });
        fireEvent.click(screen.getByText(item.title));
        const field = screen.getByDisplayValue(item.title);
        type(field, "ship it today");
        await act(async () => {
            fireEvent.blur(field);
        });
        expect(onTitleCommit).toHaveBeenCalledWith(88, "ship it today");
    };

    it("opens again with the typed text when the save is refused, without taking focus", async () => {
        await edit(false);
        await waitFor(() => expect(screen.getByDisplayValue("ship it today")).toBeInTheDocument());
        expect(screen.getByDisplayValue("ship it today")).not.toHaveFocus();
    });

    it("Escape then restores the saved title", async () => {
        await edit(false);
        const field = screen.getByDisplayValue("ship it today");
        fireEvent.keyDown(field, { key: "Escape" });
        fireEvent.blur(field);
        expect(screen.getByText(item.title)).toBeInTheDocument();
    });

    it("closes when the save succeeded", async () => {
        await edit(true);
        expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    });
});

describe("edges", () => {
    it("leaves a link that would not fit to the browser's own paste", () => {
        renderSection(vi.fn());
        const field = screen.getByPlaceholderText(t.addItemPlaceholder) as HTMLInputElement;
        const typed = "a".repeat(500);
        type(field, typed);
        field.setSelectionRange(0, 4);
        const notPrevented = fireEvent.paste(field, {
            clipboardData: { getData: () => "https://example.com/a-long-path" },
        });
        expect(notPrevented).toBe(true);
        expect(field.value).toBe(typed);
    });

    it("drops an older refusal once a newer title was committed", async () => {
        const answers: ((ok: boolean) => void)[] = [];
        renderRow({
            onTitleCommit: () => new Promise<boolean>((resolve) => answers.push(resolve)),
        });
        const commit = async (from: string, to: string) => {
            fireEvent.click(screen.getByText(from));
            const field = screen.getByDisplayValue(from);
            type(field, to);
            await act(async () => {
                fireEvent.blur(field);
            });
        };
        await commit(item.title, "first try");
        await commit("first try", "second try");
        await act(async () => answers[0](false));
        expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
        expect(screen.getByText("second try")).toBeInTheDocument();
    });
});
