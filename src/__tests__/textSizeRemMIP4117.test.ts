/**
 * Text follows the browser's text size (MIP-4117): a size of its own is written `rem(px)` or with
 * a `type()` level, never in px. Icon sizes may stay px; emoji, avatar initials and words inside a
 * drawing that grows as a whole are listed below.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..");

/** Px sizes that are meant: how many per file, and why they do not grow. */
const ALLOWED: Record<string, number> = {
    // Emoji and one-letter glyphs in a box of their own size.
    "components/editors/EmojiSuggestion.tsx": 1,
    "components/layout/SettingsModal.tsx": 1,
    "components/layout/schedules/SchedulesUpgradePrompt.tsx": 1,
    "components/ui/emoji/EmojiReaction.tsx": 2,
    "components/ui/emoji/TaskCommentEmojiReaction.tsx": 2,
    "features/genos/skills/SkillIconField.tsx": 1,
    "features/huddle/SignalControls.tsx": 2,
    "features/huddle/SignalMarks.tsx": 2,
    "features/inbox/components/GenosReportCard.tsx": 1,
    "features/inbox/components/ReportChatIcon.tsx": 1,
    "features/integrations/components/ConnectionsSection.tsx": 1,
    // Icons held in a variable, which the scan can not tell from text.
    "features/huddle/HuddlePeople.tsx": 1,
    "features/inbox/components/AnswerStatus.tsx": 2,
    // Avatar initials, sized to their circle.
    "components/ui/avatars/MDMAvatar.tsx": 1,
    "features/admin/components/modals/ModalProjectProfile.tsx": 1,
    "features/admin/components/modals/ModalTeamProfile.tsx": 1,
    "features/admin/components/modals/ModalUserProfile.tsx": 2,
    "features/chat/components/modals/ModalGMProfile.tsx": 1,
    "features/tasks/components/sidebar/projects_subs/MilestonesListItem.tsx": 1,
    // Words inside a drawing that grows as a whole (textSizeDrawingsMIP4117).
    "features/tasks/components/dashboard/TaskVelocityChart.tsx": 1,
    "features/tasks/diagram/views/lineMap/DueHandle.tsx": 1,
    "features/tasks/diagram/views/lineMap/LineMapLinkUi.tsx": 1,
    "features/tasks/diagram/views/lineMap/LineMapSvg.tsx": 4,
    "features/tasks/diagram/views/lineMap/MoveMark.tsx": 1,
    "features/tasks/diagram/views/projectLineMap/ProjectLineMapSvg.tsx": 3,
    "lp/quickstart/QuickStartDiagram.tsx": 4,
};

const isPx = (n: ts.Node): boolean => {
    if (ts.isNumericLiteral(n)) return Number(n.text) > 3;
    if (ts.isStringLiteralLike(n)) return /^\s*[\d.]+(px)?\s*$/.test(n.text);
    if (ts.isConditionalExpression(n)) return isPx(n.whenTrue) || isPx(n.whenFalse);
    if (ts.isJsxExpression(n) || ts.isParenthesizedExpression(n) || ts.isAsExpression(n))
        return !!n.expression && isPx(n.expression);
    if (ts.isObjectLiteralExpression(n))
        return n.properties.some((p) => ts.isPropertyAssignment(p) && isPx(p.initializer));
    return false;
};

/** An icon's size: on an icon element, or aimed at one by a selector. */
const onIcon = (node: ts.Node, icons: Set<string>): boolean => {
    for (let p = node.parent; p; p = p.parent) {
        if (ts.isPropertyAssignment(p) && /svg|icon/i.test(p.name.getText())) return true;
        if (ts.isVariableDeclaration(p)) return /icon/i.test(p.name.getText());
        if (ts.isJsxOpeningElement(p) || ts.isJsxSelfClosingElement(p)) {
            const tag = p.tagName.getText();
            return icons.has(tag) || /^svg$|(Icon|Rounded|Outlined)$/.test(tag);
        }
    }
    return false;
};

const pxTextSizes = (file: string, source: string): number[] => {
    const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const icons = new Set<string>();
    for (const s of sf.statements) {
        if (!ts.isImportDeclaration(s) || !s.importClause) continue;
        if (!/icons|lucide/i.test(s.moduleSpecifier.getText())) continue;
        if (s.importClause.name) icons.add(s.importClause.name.text);
        const named = s.importClause.namedBindings;
        if (named && ts.isNamedImports(named))
            named.elements.forEach((e) => icons.add(e.name.text));
    }
    const lines: number[] = [];
    const visit = (n: ts.Node) => {
        const value =
            ts.isPropertyAssignment(n) && /^["']?(fontSize|font-size)["']?$/.test(n.name.getText())
                ? n.initializer
                : ts.isJsxAttribute(n) && n.name.getText() === "fontSize"
                  ? n.initializer
                  : undefined;
        if (value && isPx(value) && !onIcon(n, icons))
            lines.push(sf.getLineAndCharacterOfPosition(n.getStart()).line + 1);
        ts.forEachChild(n, visit);
    };
    visit(sf);
    return lines;
};

describe("text sizes follow the browser", () => {
    it("tells text from icons, however the size is written", () => {
        const source = [
            'import CheckIcon from "@mui/icons-material/Check";',
            "const a = <span style={{ fontSize: 12 }}>a</span>;",
            'const b = <Box sx={{ fontSize: { xs: "12px", md: rem(14) } }} />;',
            "const c = <CheckIcon sx={{ fontSize: 16 }} />;",
            'const d = <Box sx={{ "& svg": { fontSize: 16 } }} />;',
            "const e = <Box sx={{ fontSize: rem(13) }} />;",
        ].join("\n");
        expect(pxTextSizes("sample.tsx", source)).toEqual([2, 3]);
    });

    it("no new px size on text", () => {
        const found: string[] = [];
        for (const file of readdirSync(SRC, { recursive: true, encoding: "utf8" })) {
            const name = file.replace(/\\/g, "/");
            if (!/\.tsx?$/.test(name) || name.startsWith("__tests__")) continue;
            const source = readFileSync(join(SRC, file), "utf8");
            if (!source.includes("fontSize") && !source.includes("font-size")) continue;
            const lines = pxTextSizes(name, source);
            if (lines.length > (ALLOWED[name] ?? 0))
                found.push(`${name}: px text size at line ${lines.join(", ")}: write rem(px)`);
        }
        expect(found).toEqual([]);
    }, 60_000);

    // 16px keeps an iPhone from zooming into a field; lp.css sets the landing page's own base.
    it("no new px size in a style sheet", () => {
        const found = readdirSync(SRC, { recursive: true, encoding: "utf8" })
            .filter((file) => file.endsWith(".css"))
            .flatMap((file) => {
                const css = readFileSync(join(SRC, file), "utf8");
                const sizes = css.match(/(?<![-\w])font(-size)?\s*:[^;{}]*?\d+px/g) ?? [];
                return sizes.map(() => file.replace(/\\/g, "/"));
            })
            .sort();
        expect(found).toEqual([
            "App.css",
            "features/webPart/webPartControls.css",
            "features/webPart/webPartControls.css",
            "lp/kit/lp.css",
        ]);
    });
});
