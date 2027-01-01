// @vitest-environment node
import { describe, expect, it } from "vitest";

import { importMapProblems } from "../../scripts/importMapGuard";

const files = {
    "assets/index-aaaaaaaa.js":
        'import"./dep-SSSSSSSS.js";const d=["assets/page-SSSSSSSS.js","assets/page-SSSSSSSS.css"];' +
        "import(`./page-SSSSSSSS.js`);new Worker(`/assets/work-bbbbbbbb.js`)",
    "assets/dep-bbbbbbbb.js": "export const example = './not-a-file.js';",
    "assets/page-cccccccc.js": 'export*from"./index-aaaaaaaa.js"',
    "assets/page-dddddddd.css": "",
    "assets/work-bbbbbbbb.js": "",
};
const imports = {
    "/assets/dep-SSSSSSSS.js": "/assets/dep-bbbbbbbb.js",
    "/assets/page-SSSSSSSS.js": "/assets/page-cccccccc.js",
    "/assets/page-SSSSSSSS.css": "/assets/page-dddddddd.css",
};

describe("import map guard (scripts/importMapGuard.ts)", () => {
    it("passes when every name resolves to a file of the build", () => {
        expect(importMapProblems(files, imports)).toEqual([]);
    });

    it("names a reference that the map and the files do not answer", () => {
        const { ["/assets/page-SSSSSSSS.css"]: _dropped, ...rest } = imports;
        expect(importMapProblems(files, rest)).toEqual([
            "assets/index-aaaaaaaa.js refers to /assets/page-SSSSSSSS.css, which is not there",
        ]);
    });

    it("names an entry of the map that points at no file", () => {
        expect(
            importMapProblems(files, {
                ...imports,
                "/assets/x-SSSSSSSS.js": "/assets/x-eeeeeeee.js",
            })
        ).toEqual([
            "the map points /assets/x-SSSSSSSS.js at /assets/x-eeeeeeee.js, which is not there",
        ]);
    });
});
