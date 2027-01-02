import { afterEach, expect, test, vi } from "vitest";

import { followPhoneTextSize } from "../features/webPart/phoneTextSize";

// jsdom does not know the property: the root's inline style is read through this stand-in.
const asked = { value: "" };
const read = CSSStyleDeclaration.prototype.getPropertyValue;
vi.spyOn(CSSStyleDeclaration.prototype, "getPropertyValue").mockImplementation(function (
    this: CSSStyleDeclaration,
    name: string
) {
    return name === "-webkit-text-size-adjust" ? asked.value : read.call(this, name);
});

const root = document.documentElement;
const ask = async (value: string) => {
    asked.value = value;
    root.style.color = root.style.color === "red" ? "blue" : "red";
    await Promise.resolve();
};

let stop = () => {};
afterEach(() => stop());

test("a page nobody asks anything of is left alone", () => {
    stop = followPhoneTextSize();
    expect(root.style.fontSize).toBe("");
    expect(root.hasAttribute("data-genos-text")).toBe(false);
});

test("the asked size sizes the root font, also when it changes", async () => {
    asked.value = "214%";
    stop = followPhoneTextSize();
    expect(root.style.fontSize).toBe("214%");
    expect(root.style.getPropertyValue("--genos-text-scale")).toBe("2.14");
    expect(root.hasAttribute("data-large-text")).toBe(true);
    expect(document.getElementById("genos-phone-text")).not.toBeNull();

    await ask("100%");
    expect(root.style.fontSize).toBe("100%");
    expect(root.hasAttribute("data-large-text")).toBe(false);
});
