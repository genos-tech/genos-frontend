import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ViaAppIcon } from "../components/ui/misc/ViaAppIcon";
import { parseViaApp, VIA_APP_NAMES, VIA_APPS } from "../features/tasks/utils/viaSource";

describe("the marks of the AI apps", () => {
    it("draws one picture for every app the server can name", () => {
        const pictures = new Set<string | null>();
        for (const app of VIA_APPS) {
            const { container, unmount } = render(<ViaAppIcon app={app} />);
            expect(container.querySelector(`[data-via-app="${app}"]`)).not.toBeNull();
            expect(container.querySelector('[role="img"]')?.getAttribute("aria-label")).toContain(
                VIA_APP_NAMES[app]
            );
            pictures.add(container.querySelector("img")?.getAttribute("src") ?? null);
            unmount();
        }
        expect(pictures.size).toBe(VIA_APPS.length);
    });

    it("draws nothing for a name it does not know", () => {
        expect(parseViaApp("gemini")).toBeNull();
        expect(parseViaApp("Cursor")).toBeNull();
    });
});
