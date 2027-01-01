import { afterEach, beforeEach, expect, test } from "vitest";

import {
    clearStoredFilters,
    readStoredFilters,
    writeStoredFilters,
} from "../features/tasks/utils/taskFilterStorage";
import { restoreViewChoices } from "../features/webPart/viewChoices";
import { enterWebPart } from "../features/webPart/webPart";

const filters = {
    status: ["Open"],
    tags: ["ui"],
    priorities: [],
    effortLevels: [],
    milestoneKeys: ["all"],
    sprintKeys: ["all"],
    memberKeys: ["all"],
};

let said: { type: string; key?: string; value?: string | null }[];

beforeEach(() => {
    said = [];
    window.ReactNativeWebView = { postMessage: (m) => said.push(JSON.parse(m)) };
});
afterEach(() => {
    delete window.ReactNativeWebView;
    delete window.genosViewChoices;
    localStorage.clear();
    sessionStorage.clear();
});

test("in the app, a filter set on the board is told to the app, and its removal too", () => {
    enterWebPart("board");
    writeStoredFilters("taskFilters:board:7", filters);
    clearStoredFilters("taskFilters:board:7");
    expect(said).toEqual([
        { type: "view-choice", key: "taskFilters:board:7", value: JSON.stringify(filters) },
        { type: "view-choice", key: "taskFilters:board:7", value: null },
    ]);
});

test("in a browser nothing is told to anybody", () => {
    delete window.ReactNativeWebView;
    writeStoredFilters("taskFilters:board:7", filters);
    expect(said).toEqual([]);
});

test("what the app kept is where the board reads it, and nothing else is taken", () => {
    window.genosViewChoices = {
        "taskFilters:board:7": JSON.stringify(filters),
        "genos.taskStats.teamLoad.u1": "1",
        userId: "somebody-else",
        "taskFilters:board:7x": "{}",
        "genos.taskStats.moreAnalytics.u1": 1,
    };
    restoreViewChoices();
    expect(readStoredFilters("taskFilters:board:7")).toEqual(filters);
    expect(Object.keys(localStorage).sort()).toEqual([
        "genos.taskStats.teamLoad.u1",
        "taskFilters:board:7",
    ]);
});

test("a choice too long to keep takes the older one away", () => {
    enterWebPart("board");
    const many = { ...filters, memberKeys: Array.from({ length: 200 }, () => "x".repeat(36)) };
    writeStoredFilters("taskFilters:board:7", many);
    expect(said).toEqual([{ type: "view-choice", key: "taskFilters:board:7", value: null }]);
});
