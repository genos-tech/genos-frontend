import type { ShotName } from "../kit/shots";
import type { Lang } from "../lpLang";
import type { SegmentKey } from "../segments/types";

/**
 * /use-cases copy, English and Japanese (MIP-1255): four weekly flows taken from the audience pages
 * (`segments/*.ts`), each with a real screenshot from the demo workspace.
 *
 * DRAFT: every sentence below is `TODO(copy)` for Ken's batch read (decision note 613, due 2026-12-20).
 * The Japanese is machine-written and is marked as such in the PR. Truth rules:
 *  - Each step names only what the product does today. The claim table is the findings note on
 *    task 2239 ("Findings: use cases page claims (MIP-1255) 2026-12-06"); a step with no
 *    VERIFIED code path there does not belong here.
 *  - The pictures are the demo workspace's own (a product team's sample data). They show the SAME
 *    screens a research lab, an agency or a student would use; `note` says so on the page.
 *  - Never "use only Genos", never a competitor named, no plan tier or price stated: the plan
 *    page decides who gets what.
 */

export interface UseCaseStep {
    when: string;
    text: string;
}

export interface UseCaseShot {
    name: ShotName;
    /** The dark-mode twin of the picture, when one exists. */
    dark?: ShotName;
    caption: string;
}

export interface UseCase {
    id: string;
    segment: SegmentKey;
    who: string;
    title: string;
    intro: string;
    steps: UseCaseStep[];
    shots: UseCaseShot[];
    more: string;
}

export interface UseCasesCopy {
    title: string;
    lead: string;
    /** Said once, above the flows: where the pictures come from. */
    pictureNote: string;
    cases: UseCase[];
    approvalNote: string;
    ctaTitle: string;
    ctaBody: string;
    ctaPrimary: string;
    ctaSecondary: string;
}

export const USE_CASES_COPY: Record<Lang, UseCasesCopy> = {
    en: {
        title: "A week in Genos",
        lead: "Four weekly routines, one for each kind of work, using only what Genos does today. TODO(copy): MIP-1255",
        pictureNote:
            "Every picture is a screenshot of the Genos demo workspace, which holds the sample data of a product team. For a lab, an agency or a course it shows the same screens, with that sample content.",
        cases: [
            {
                id: "research",
                segment: "research",
                who: "Research lab",
                title: "From last week's experiment to this week's plan",
                intro: "Notes, tasks and the Friday review stay connected, so the reason for the next experiment is never only in someone's memory.",
                steps: [
                    {
                        when: "After the experiment",
                        text: "Write what you did and saw in a shared note.",
                    },
                    {
                        when: "Midweek",
                        text: "Turn what it means for next week into tasks with due dates.",
                    },
                    {
                        when: "Before the Friday review",
                        text: "Ask Genos what you tried, what changed and what is still open. The answer links to the notes and tasks it came from.",
                    },
                    {
                        when: "After the review",
                        text: "Ask Genos to propose the next tasks or a calendar event. Nothing is written until you approve it.",
                    },
                ],
                shots: [
                    {
                        name: "ask",
                        caption:
                            "An answer in Genos, with the tasks and notes it came from as links.",
                    },
                ],
                more: "More for research",
            },
            {
                id: "product",
                segment: "projects",
                who: "Product team",
                title: "From a discussion to a shipped change, with the reason kept",
                intro: "The chat, the decision, the task and the follow-up live in one workspace, so you can see why something was built.",
                steps: [
                    {
                        when: "Monday",
                        text: "Discuss in the project chat, then write the decision in the note of the task it belongs to.",
                    },
                    {
                        when: "Tuesday",
                        text: "Break the work into tasks and set what depends on what.",
                    },
                    {
                        when: "Midweek",
                        text: "Ask Genos which tasks have stalled and what is blocked in the milestone.",
                    },
                    {
                        when: "Any day",
                        text: "When Claude is connected, what it writes carries Claude's mark in the task's activity, so you can tell it from what people did.",
                    },
                ],
                shots: [
                    {
                        name: "task",
                        caption:
                            "A task with its description, comments and the thread it came from.",
                    },
                    {
                        name: "record",
                        dark: "record-dark",
                        caption:
                            "The activity of a task: what Claude created carries Claude's mark.",
                    },
                ],
                more: "More for projects and startups",
            },
            {
                id: "agency",
                segment: "teams",
                who: "Agency or client team",
                title: "From the weekly client meeting to the follow-ups",
                intro: "One weekly meeting is enough to start: its notes become tasks, and the next meeting starts from what is open.",
                steps: [
                    {
                        when: "In the meeting",
                        text: "Write the notes and decisions in one shared note.",
                    },
                    {
                        when: "Right after",
                        text: "Ask Genos to propose the follow-up tasks from the note. You review the list and approve it; nothing is created before that.",
                    },
                    {
                        when: "During the week",
                        text: "Keep tasks, to-dos and calendar entries in one place.",
                    },
                    {
                        when: "Before the next meeting",
                        text: "Ask Genos what is overdue, who has the most open work and what is blocked.",
                    },
                ],
                shots: [
                    {
                        name: "approval",
                        caption:
                            "A change Genos proposes, waiting for you to approve or decline it.",
                    },
                ],
                more: "More for business teams",
            },
            {
                id: "student",
                segment: "students",
                who: "Student",
                title: "From a lecture to the exam, in one course",
                intro: "Start with one course: its notes, assignments and dates side by side.",
                steps: [
                    {
                        when: "At the lecture",
                        text: "Take notes in a note for the course.",
                    },
                    {
                        when: "After it",
                        text: "Put assignments and practice in your to-do list, with dates.",
                    },
                    {
                        when: "During the term",
                        text: "Ask across your notes and assignments, for example what is due this week. Open the original record behind each answer.",
                    },
                    {
                        when: "Before the exam",
                        text: "Ask Genos to summarize a long note, then ask follow-up questions about it.",
                    },
                ],
                shots: [
                    {
                        name: "todo",
                        caption: "Today's to-dos in Genos.",
                    },
                ],
                more: "More for students",
            },
        ],
        approvalNote:
            "Genos AI that changes things, and the Claude connection, are part of the paid plans. Which plan includes what is on the pricing page.",
        ctaTitle: "See it in the demo.",
        ctaBody: "The demo needs no login.",
        ctaPrimary: "Try the demo",
        ctaSecondary: "See pricing",
    },
    ja: {
        title: "Genosで過ごす1週間",
        lead: "仕事の種類ごとに、今のGenosでできることだけを使った4つの週次の流れ。 TODO(copy): MIP-1255",
        pictureNote:
            "画像はすべて、Genosのデモワークスペース（プロダクトチームのサンプルデータ）のスクリーンショットです。研究室・代理店・授業でも同じ画面を使います（中身はサンプルです）。",
        cases: [
            {
                id: "research",
                segment: "research",
                who: "研究室",
                title: "先週の実験から、今週の計画へ",
                intro: "ノート、タスク、金曜のレビューがつながるので、次の実験の理由が誰かの記憶だけに残ることはありません。",
                steps: [
                    {
                        when: "実験のあと",
                        text: "やったことと観察したことを、共有ノートに書きます。",
                    },
                    {
                        when: "週の半ば",
                        text: "来週に向けて分かったことを、期限付きのタスクにします。",
                    },
                    {
                        when: "金曜のレビュー前",
                        text: "何を試し、何が変わり、何が未解決かをGenosに聞きます。回答には元のノートとタスクへのリンクが付きます。",
                    },
                    {
                        when: "レビューのあと",
                        text: "次のタスクや予定をGenosに提案してもらいます。承認するまで何も書き込まれません。",
                    },
                ],
                shots: [
                    {
                        name: "ask",
                        caption: "Genosの回答。出典のタスクとノートがリンクで並びます。",
                    },
                ],
                more: "研究向けの詳細",
            },
            {
                id: "product",
                segment: "projects",
                who: "プロダクトチーム",
                title: "議論からリリースまで、理由を残したまま",
                intro: "チャット、決定、タスク、その後の経過がひとつのワークスペースにあるので、なぜそれを作ったのかが分かります。",
                steps: [
                    {
                        when: "月曜",
                        text: "プロジェクトのチャットで議論し、決定を該当タスクのノートに書きます。",
                    },
                    {
                        when: "火曜",
                        text: "作業をタスクに分け、依存関係を設定します。",
                    },
                    {
                        when: "週の半ば",
                        text: "止まっているタスクと、マイルストーンでブロックされているものをGenosに聞きます。",
                    },
                    {
                        when: "いつでも",
                        text: "Claudeを接続している場合、Claudeが書いたものにはタスクのアクティビティでClaudeのマークが付くので、人の操作と区別できます。",
                    },
                ],
                shots: [
                    {
                        name: "task",
                        caption: "タスクの本文、コメント、元のスレッド。",
                    },
                    {
                        name: "record",
                        dark: "record-dark",
                        caption:
                            "タスクのアクティビティ。Claudeが作成したものにはClaudeのマークが付きます。",
                    },
                ],
                more: "プロジェクト向けの詳細",
            },
            {
                id: "agency",
                segment: "teams",
                who: "代理店・クライアント対応チーム",
                title: "毎週の打ち合わせから、フォローアップまで",
                intro: "最初は週1回の打ち合わせだけで十分です。議事がタスクになり、次の打ち合わせは未完了のものから始まります。",
                steps: [
                    {
                        when: "打ち合わせ中",
                        text: "議事と決定事項をひとつの共有ノートに書きます。",
                    },
                    {
                        when: "終わった直後",
                        text: "ノートからフォローアップのタスクをGenosに提案してもらいます。内容を確認して承認するまで、何も作られません。",
                    },
                    {
                        when: "週の間",
                        text: "タスク、To-Do、予定をひとつの場所で管理します。",
                    },
                    {
                        when: "次の打ち合わせの前",
                        text: "期限切れ、未完了の作業が多い人、ブロックされているものをGenosに聞きます。",
                    },
                ],
                shots: [
                    {
                        name: "approval",
                        caption: "Genosが提案した変更。承認または却下を待っています。",
                    },
                ],
                more: "業務チーム向けの詳細",
            },
            {
                id: "student",
                segment: "students",
                who: "学生",
                title: "講義から試験まで、ひとつの科目で",
                intro: "まず1科目から。ノート、課題、日付を並べて管理します。",
                steps: [
                    {
                        when: "講義中",
                        text: "科目のノートに講義のメモを取ります。",
                    },
                    {
                        when: "講義のあと",
                        text: "課題や練習を、日付つきでTo-Doに入れます。",
                    },
                    {
                        when: "学期中",
                        text: "ノートと課題をまたいで、たとえば今週の締め切りを聞きます。回答の元の記録も開けます。",
                    },
                    {
                        when: "試験の前",
                        text: "長いノートをGenosに要約してもらい、続けて質問します。",
                    },
                ],
                shots: [
                    {
                        name: "todo",
                        caption: "Genosの今日のTo-Do。",
                    },
                ],
                more: "学生向けの詳細",
            },
        ],
        approvalNote:
            "変更を行うGenos AIとClaudeとの接続は、有料プランの機能です。どのプランに何が含まれるかは料金ページをご覧ください。",
        ctaTitle: "デモで試す。",
        ctaBody: "デモはログイン不要です。",
        ctaPrimary: "デモを試す",
        ctaSecondary: "料金を見る",
    },
};
