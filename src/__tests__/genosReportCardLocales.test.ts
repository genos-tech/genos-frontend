/**
 * The rich report card's own chrome (`inbox.report.*`, MIP-1208) in all seven locales.
 * Non-English catalogs are `DeepPartial<Messages>` and fall back to English, so a locale that
 * forgot a key type-checks and quietly shows English. These read the raw catalogs.
 */
import { describe, expect, it } from "vitest";

import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";

const CATALOGS = { en, ja, es, fr, zh, ar, hi } as const;
const KEYS = Object.keys(en.inbox.report) as Array<keyof typeof en.inbox.report>;

describe("inbox.report", () => {
    it("has the keys the card reads", () => {
        expect(KEYS.sort()).toEqual(
            [
                "answerFailed",
                "answerGone",
                "answerNotImportant",
                "answerNotImportantNamed",
                "answerNotImportantTip",
                "answerOnIt",
                "answerOnItNamed",
                "answerOnItTip",
                "answerQuietedNotImportant",
                "answerQuietedOnIt",
                "answerRecordingOff",
                "answerUndo",
                "answerUndoFailed",
                "answerUndoNamed",
                "answersFor",
                "daysLate",
                "emptyBody",
                "emptyTitle",
                "showLess",
                "showMore",
                "statComments",
                "statItems",
                "statQuieted",
                "statUnchanged",
                "statTidyDates",
                "statTidyNoPlace",
                "statTidyQuiet",
                "statTidySame",
                "statTidyStatus",
                "tidyDeeper",
                "tidyDeeperBody",
                "tidyDeeperCancel",
                "tidyDeeperCost",
                "tidyDeeperOpen",
                "tidyNotSame",
                "tidyNotSameDone",
                "tidyNotSameNamed",
                "tidyNotSameTip",
                "tidyPair",
                "tidySameWork",
                "tidyUndoNamed",
                "tidyFixSet",
                "tidyFixBack",
                "tidyFixPut",
                "tidyFixDoneStatus",
                "tidyFixDonePut",
                "tidyFixUndone",
                "tidyFixUndoNamed",
                "tidyFixAskStatus",
                "tidyFixAskPut",
                "tidyFixCancel",
                "tidyFixChanged",
                "tidyFixUndoChanged",
                "tidyFixArchived",
                "tidyFixMembers",
                "tidyFixViewOnly",
                "tidyReview",
                "tidyReviewNamed",
                "tidySameTitle",
                "tidyKeep",
                "tidyReject",
                "tidyLinkChip",
                "tidySwap",
                "tidyMarkSame",
                "tidyLinkTwo",
                "tidyComments",
                "tidySubTasks",
                "tidyMoveSubTasks",
                "tidyMoveWaiting",
                "tidyMoveBlockers",
                "tidyMovePrs",
                "tidyCommentBoth",
                "tidyTheirs",
                "tidyLinkOtherProject",
                "tidyLinkFinished",
                "tidyLinkHidden",
                "tidyLinkLoop",
                "tidyFreed",
                "tidySameReading",
                "tidySameUnread",
                "tidyMarked",
                "tidyLinked",
                "tidyCloseIt",
                "tidyMoveIt",
                "tidyWontDo",
                "tidyKeepAs",
                "tidyKeepOpen",
                "tidyChoosePlace",
                "tidyMoveTask",
                "tidyMoveStart",
                "tidyMoveDue",
                "tidyMoveMilestone",
                "tidyMoveOther",
                "tidyPickTask",
                "tidyPickDue",
                "tidyPickMilestone",
                "tidyPickOther",
                "tidyCompare",
                "tidyDifferent",
                "tidyMovedNone",
                "tidyDateDone",
                "tidyDateStill",
                "tidyKeptNote",
                "tidyKeptOff",
                "tidyAskStatus",
                "tidyAskBelow",
                "tidyAskDate",
                "tidyPlacesMove",
                "tidyPlacesChoose",
                "tidyPlacesSearch",
                "tidyPlacesNone",
                "tidyPlacesMilestone",
                "tidyPlacesEmpty",
                "tidyPlacesMore",
                "tidyPlacesFailed",
                "tidyDateTitle",
                "tidyDateField",
                "tidyDateSave",
            ].sort()
        );
    });

    it.each(Object.keys(CATALOGS) as Array<keyof typeof CATALOGS>)(
        "%s has every key",
        (locale) => {
            const block = CATALOGS[locale].inbox?.report as Record<string, string> | undefined;
            for (const key of KEYS) {
                expect(block?.[key], `${locale}.${key}`).toBeTruthy();
            }
            // The placeholders the card fills in.
            expect(block?.showMore).toContain("{count}");
            expect(block?.daysLate).toContain("{days}");
            // A tidy report's pair names both tasks (MIP-4097), and its cost the most (MIP-4159).
            for (const key of ["tidyPair", "tidyNotSameNamed", "tidyUndoNamed"]) {
                expect(block?.[key], `${locale}.${key}`).toContain("{task}");
                expect(block?.[key], `${locale}.${key}`).toContain("{other}");
            }
            expect(block?.tidyDeeperCost).toContain("{max}");
            expect(block?.tidyDeeperCost).not.toMatch(/\{(from|to)\}/);
            // Each answer of a tidy line says the status, day or task it is about (MIP-4100).
            for (const [key, slot] of [
                ["tidyKeepAs", "{status}"],
                ["tidyAskStatus", "{status}"],
                ["tidyAskBelow", "{n}"],
                ["tidyAskDate", "{date}"],
                ["tidyMoveTask", "{date}"],
                ["tidyMoveStart", "{date}"],
                ["tidyMoveDue", "{date}"],
                ["tidyMoveMilestone", "{date}"],
                ["tidyMoveOther", "{date}"],
                ["tidyMoveOther", "{task}"],
                ["tidyPickOther", "{task}"],
                ["tidyDateDone", "{date}"],
                ["tidyDateStill", "{date}"],
            ]) {
                expect(block?.[key], `${locale}.${key}`).toContain(slot);
            }
            // The answer buttons name the task they act on (MIP-1211).
            for (const key of [
                "answersFor",
                "answerOnItNamed",
                "answerNotImportantNamed",
                "answerUndoNamed",
            ]) {
                expect(block?.[key], `${locale}.${key}`).toContain("{task}");
            }
            if (locale === "ar")
                for (const key of KEYS) expect(block?.[key]).not.toBe(en.inbox.report[key]);
        }
    );
});
