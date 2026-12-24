/**
 * MIP-3712: the note import and folder export dialogs say what they do in each language:
 * a button names the action, the zip file is a file, and a count follows its own label.
 */
import { describe, expect, it } from "vitest";

import { ar } from "../i18n/locales/ar";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { zh } from "../i18n/locales/zh";

// A locale catalog is typed as partial: these two dialogs are complete in every one.
const notesOf = (locale: typeof ar) => ({
    importMd: locale.notes!.importMd!,
    exportZip: locale.notes!.exportZip!,
});
const dialogs = (locale: typeof ar) => JSON.stringify(notesOf(locale));

describe("ar", () => {
    it("the buttons and headings name the action", () => {
        const { importMd, exportZip } = notesOf(ar);
        expect(importMd.importButton).toBe("استيراد");
        expect(importMd.importFolderButton).toBe("استيراد المجلد");
        expect(importMd.titleLabel).toBe("عنوان الملاحظة");
        expect(importMd.stopButton).toBe("إيقاف");
        expect(exportZip.heading).toBe("تصدير المجلد");
        expect(exportZip.exportButton).toBe("تصدير");
        expect(exportZip.stop).toBe("إيقاف");
        expect(importMd.resultDone).toBe("تم");
        expect(exportZip.done).toBe("تم");
    });
    it("the zip is a zip file", () => {
        expect(notesOf(ar).exportZip.resultCancelled).toContain("zip");
    });
});

describe("zh", () => {
    it("imports and exports files, not goods", () => {
        expect(notesOf(zh).importMd.importButton).toBe("导入");
        expect(notesOf(zh).exportZip.exportButton).toBe("导出");
        expect(dialogs(zh)).not.toMatch(/进口|出口|票据|拉链/);
    });
    it("the hint says the images are saved next to the files", () => {
        expect(notesOf(zh).exportZip.hint).toContain("图片保存在文件旁边");
    });
});

describe("es and fr", () => {
    it("the folder button imports a folder", () => {
        expect(notesOf(es).importMd.importFolderButton).toBe("Importar carpeta");
        expect(notesOf(fr).importMd.importFolderButton).toBe("Importer le dossier");
    });
    it("the zip is a zip file, not a fastener", () => {
        expect(dialogs(es)).not.toMatch(/cremallera/i);
        expect(dialogs(fr)).not.toMatch(/fermeture éclair/i);
    });
});

describe("hi", () => {
    it("the stop buttons ask to stop, and progress reads done out of total", () => {
        expect(notesOf(hi).importMd.stopButton).toBe("रोकें");
        expect(notesOf(hi).exportZip.stop).toBe("रोकें");
        expect(notesOf(hi).importMd.importingLabel).toMatch(/^\{total\} में से \{done\}/);
        expect(notesOf(hi).exportZip.progress).toMatch(/^\{total\} में से \{done\}/);
    });
});
