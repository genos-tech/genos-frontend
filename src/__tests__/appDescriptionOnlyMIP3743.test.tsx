import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { TaskPreviewLayout } from "../features/tasks/components/contents/base/TaskPreviewLayout";
import { descriptionOnly } from "../features/webPart/descriptionOnly";
import { enterWebPart } from "../features/webPart/webPart";

// MIP-3743: the phone app's description screen builds the description and nothing else. Hidden
// by CSS, the rest was still built, with its requests, and took many seconds on a phone.

beforeEach(() => sessionStorage.clear());
afterEach(() => {
    delete window.ReactNativeWebView;
    delete document.documentElement.dataset.webPart;
});

const inTheApp = () => {
    window.ReactNativeWebView = { postMessage: () => {} };
};

const Built = ({ name }: { name: string }) => <div data-testid={name}>{name}</div>;

const layout = () => (
    <TaskPreviewLayout
        accent={<Built name="accent" />}
        header={<Built name="header" />}
        isDark={false}
        mainContent={<Built name="main" />}
        tabs={<Built name="tabs" />}
    />
);

describe("the description alone", () => {
    it("builds no header and no tabs", () => {
        inTheApp();
        enterWebPart("description");
        render(layout());
        expect(descriptionOnly()).toBe(true);
        expect(screen.getByTestId("main")).toBeTruthy();
        expect(screen.queryByTestId("header")).toBeNull();
        expect(screen.queryByTestId("tabs")).toBeNull();
        expect(screen.queryByTestId("accent")).toBeNull();
    });

    it.each(["screen", "board", "project", "dashboard"] as const)(
        "builds everything in the %s view",
        (view) => {
            inTheApp();
            enterWebPart(view);
            render(layout());
            for (const name of ["accent", "header", "main", "tabs"])
                expect(screen.getByTestId(name)).toBeTruthy();
        }
    );

    it("is never the case in a browser", () => {
        sessionStorage.setItem("genos-web-part", "description");
        render(layout());
        expect(descriptionOnly()).toBe(false);
        expect(screen.getByTestId("header")).toBeTruthy();
        expect(screen.getByTestId("tabs")).toBeTruthy();
    });
});
