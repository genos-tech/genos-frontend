/**
 * The calendar icon of a date field. The browser draws it from the element's `color-scheme`, set
 * here from the app's own theme (the attribute Joy writes on <html>), so it is light on a dark
 * field and dark on a light one, whatever the computer is set to. Never `invert()` it: that
 * turns the light icon black in dark mode (MIP-4102).
 */
export const datePickerSx = {
    "& input": { colorScheme: "light" },
    '[data-joy-color-scheme="dark"] & input': { colorScheme: "dark" },
    "& input::-webkit-calendar-picker-indicator": { cursor: "pointer" },
} as const;
