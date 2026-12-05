import { describe, expect, it } from "vitest";

import { formatUnread } from "../features/channel/utils/formatUnread";

describe("formatUnread", () => {
    it.each([
        [0, "0"],
        [42, "42"],
        [99, "99"],
        [100, "99+"],
        [150, "99+"],
    ])("%i unread reads %s", (count, text) => {
        expect(formatUnread(count)).toBe(text);
    });
});
