import { afterEach, describe, expect, it, vi } from "vitest";

import { openAppUrl } from "../services/notifications/openAppUrl";
import { inAppPath } from "../utils/inAppPath";

const ELSEWHERE = [
    "//host/x",
    "/.//host",
    "/\\host",
    "/\t/host",
    "/a/..//host",
    "https://host/x",
    "javascript:alert(1)",
];

describe("inAppPath", () => {
    it.each(["/workspace/tasks?x=1#y", "/", "/a//b"])("keeps %s", (href) => {
        expect(inAppPath(href)).toBe(href);
    });
    it.each([...ELSEWHERE, "", null, undefined])("refuses %j", (href) => {
        expect(inAppPath(href)).toBeNull();
    });
});

describe("openAppUrl", () => {
    const real = window.location;
    afterEach(() => vi.unstubAllGlobals());
    it("goes to paths of this app only", () => {
        const assign = vi.fn();
        vi.stubGlobal("location", { origin: real.origin, href: real.href, assign });
        openAppUrl("/workspace/todo/2026-08-16/item/42");
        openAppUrl("https://other.example/workspace/inbox");
        ["/.//host", "https://other.example//host"].forEach(openAppUrl);
        expect(assign.mock.calls.map(([to]) => to)).toEqual([
            "/workspace/todo/2026-08-16/item/42",
            "/workspace/inbox",
        ]);
    });
});
