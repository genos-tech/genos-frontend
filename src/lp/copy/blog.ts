import type { Lang } from "../lpLang";

/** The `<h1>` of the blog index, also written into the served HTML (scripts/lpSeo.ts). */
export const BLOG_HEADING: Record<"ja" | "en", string> = {
    en: "What you can do with Genos",
    ja: "Genosでできること",
};

export const BLOG_COPY: Record<
    Lang,
    {
        kicker: string;
        lead: string;
        back: string;
        tryHeading: string;
        tryBody: string;
        tryButton: string;
        more: string;
    }
> = {
    en: {
        kicker: "Blog",
        lead: "When each feature helps you, and what you get from it.",
        back: "Blog",
        tryHeading: "Try Genos",
        tryBody:
            "Chat, tasks, and notes in one connected workspace — with AI that cites its sources. Demo needs no signup.",
        tryButton: "Open genosai.dev",
        more: "More from the blog",
    },
    ja: {
        kicker: "ブログ",
        lead: "それぞれの機能が役立つ場面と、得られること。",
        back: "ブログ",
        tryHeading: "Genosを試す",
        tryBody:
            "チャット・タスク・ノートがつながるワークスペース。AIの回答には出典が付きます。デモは登録なしで使えます。",
        tryButton: "genosai.devを開く",
        more: "ほかの記事",
    },
};
