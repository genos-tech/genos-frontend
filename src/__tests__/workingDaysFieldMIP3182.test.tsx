import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { WorkingDaysField } from "../features/admin/components/WorkingDaysField";
import { I18nProvider } from "../i18n";

// MIP-3182: the project profile's week of seven toggles.
const show = (value: number[] | undefined, canEdit = true) => {
    const onSave = vi.fn().mockResolvedValue(true);
    render(
        <CssVarsProvider>
            <I18nProvider>
                <WorkingDaysField canEdit={canEdit} value={value} onSave={onSave} />
            </I18nProvider>
        </CssVarsProvider>
    );
    return onSave;
};
const day = (name: string) => screen.getByRole("button", { name });
const pressed = () => screen.getAllByRole("button", { pressed: true }).map((b) => b.textContent);

describe("WorkingDaysField", () => {
    it("shows Monday to Friday when the project has none set", () => {
        show(undefined);
        expect(pressed()).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri"]);
        expect(day("Sunday").getAttribute("aria-pressed")).toBe("false");
    });

    it("saves the days with the pressed one added or removed", async () => {
        const onSave = show([1, 2]);
        fireEvent.click(day("Saturday"));
        expect(onSave).toHaveBeenLastCalledWith([1, 2, 6], expect.any(Function));
        await vi.waitFor(() => expect(day("Monday").getAttribute("aria-disabled")).toBeNull());
        fireEvent.click(day("Monday"));
        expect(onSave).toHaveBeenLastCalledWith([2], expect.any(Function));
    });

    it("keeps the last day on", () => {
        const onSave = show([7]);
        fireEvent.click(day("Sunday"));
        expect(onSave).not.toHaveBeenCalled();
    });

    it("cannot be changed by someone who may not edit the project", () => {
        const onSave = show([1], false);
        fireEvent.click(day("Tuesday"));
        expect(onSave).not.toHaveBeenCalled();
    });
});
