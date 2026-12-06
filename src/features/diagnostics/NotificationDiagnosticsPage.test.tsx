// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import NotificationDiagnosticsPage from "./NotificationDiagnosticsPage";

afterEach(() => vi.unstubAllGlobals());

describe("NotificationDiagnosticsPage", () => {
    it("prints the fields, and Ask permission calls requestPermission inside the tap", async () => {
        const requestPermission = vi.fn((cb?: (a: string) => void) => {
            cb?.("denied");
            return Promise.resolve("denied");
        });
        vi.stubGlobal(
            "Notification",
            Object.assign(function () {}, { permission: "default", requestPermission })
        );
        render(<NotificationDiagnosticsPage />);
        await waitFor(() =>
            expect(screen.getByTestId("diag-report").textContent).toContain("userAgent")
        );
        const text = screen.getByTestId("diag-report").textContent ?? "";
        for (const f of [
            "display-mode standalone",
            "navigator.standalone",
            "isSecureContext",
            "Notification.permission: default",
            "PushManager in window",
            "storage flags",
        ]) {
            expect(text).toContain(f);
        }
        fireEvent.click(screen.getByText("Ask permission now"));
        // Synchronous: both forms were called before any await could run.
        expect(requestPermission).toHaveBeenCalledTimes(2);
        await waitFor(() =>
            expect(screen.getByTestId("diag-report").textContent).toContain(
                'promise form answered "denied"'
            )
        );
        expect(screen.getByTestId("diag-report").textContent).toContain("callback form answered");
    });

    it("does not subscribe unless permission is granted", async () => {
        vi.stubGlobal(
            "Notification",
            Object.assign(function () {}, { permission: "default" })
        );
        render(<NotificationDiagnosticsPage />);
        fireEvent.click(screen.getByText("Try to subscribe"));
        await waitFor(() =>
            expect(screen.getByTestId("diag-report").textContent).toContain("subscribe skipped")
        );
    });
});
