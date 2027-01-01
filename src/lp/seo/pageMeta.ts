import type { SeoLang } from "./head";

/**
 * Titles and descriptions for the public pages that carry no copy of their own
 * to take them from (the home, audience, features, demo and plans pages keep
 * theirs next to the page).
 *
 * Every line states what the page IS, taken from the page itself. Nothing here
 * is a claim about the product that the page does not already make, and no
 * headline wording: that is decided on the home page, not here.
 */

type Meta = { title: string; description: string };

/** MIP-1261: the contact form (general, Enterprise enquiry, security, press). */
export const CONTACT_META: Record<SeoLang, Meta> = {
    ja: {
        title: "お問い合わせ | Genos",
        description:
            "Genosへのお問い合わせフォーム。一般的なご質問、Enterprise のお問い合わせ、セキュリティに関するご報告、報道関係。返信はメールでいたします。",
    },
    en: {
        title: "Contact | Genos",
        description:
            "Send Genos a message: a general question, an Enterprise enquiry, a security report or a press enquiry. We reply by email.",
    },
};

export const SECURITY_META: Record<SeoLang, Meta> = {
    ja: {
        title: "セキュリティとデータの扱い | Genos",
        description:
            "データの保存場所、暗号化、サインイン、アクセス権、アカウント削除、報告の方法を、現在の仕組みに基づいて説明します。",
    },
    en: {
        title: "Security and data handling | Genos",
        description:
            "Where Genos keeps your data, how it is encrypted, how sign-in and access work, what account deletion removes, and how to report a problem.",
    },
};

export const SUPPORT_META: Record<SeoLang, Meta> = {
    ja: {
        title: "サポート | Genos",
        description:
            "Genosのサポートへのメールでの連絡方法、お知らせいただきたい内容、連携したAIアプリの接続解除の手順。",
    },
    en: {
        title: "Support | Genos",
        description:
            "How to reach Genos support by email, what to include, and how to disconnect a connected AI app.",
    },
};

/** The Mac app (MIP-3503). A DRAFT like the page's copy (copy/download.ts), behind its switch. */
export const DOWNLOAD_META: Record<SeoLang, Meta> = {
    ja: {
        title: "Mac版 Genos をダウンロード | Genos",
        description:
            "GenosのMacアプリ（Appleシリコン版・Intel版）。専用のウィンドウと、どのアプリからでも使えるクイックキャプチャ。",
    },
    en: {
        title: "Download Genos for Mac | Genos",
        description:
            "The Genos app for Mac, Apple silicon and Intel: a window of its own and quick capture from any app.",
    },
};

/** The help hub (MIP-1259). Says what the page holds, not what the product promises. */
export const DOCS_META: Record<SeoLang, Meta> = {
    ja: {
        title: "ドキュメント | Genos",
        description:
            "Genosのマニュアル。はじめ方、チャット、タスク、ノート、Genos AI、AIアプリとの接続、設定、プラン、困ったときの対処。",
    },
    en: {
        title: "Docs | Genos",
        description:
            "The Genos manual: getting started, chat, tasks, notes, Genos AI, connecting AI apps, settings, plans and fixes for common problems.",
    },
};

/** MIP-2692: the path from "no connection" to the first piece of work in Claude. */
export const QUICK_START_META: Record<SeoLang, Meta> = {
    ja: {
        title: "クイックスタート：Claude で Genos を使う | Genos",
        description:
            "Claude Code、claude.ai、ChatGPT から Genos に接続する手順、/genos:setup がすること、最初に頼んだ仕事がどう記録されるか、スキル、困ったときの対処。",
    },
    en: {
        title: "Quick start: Genos with Claude | Genos",
        description:
            "Connect Claude Code, claude.ai or ChatGPT to Genos, what /genos:setup does, what a first request leaves in Genos, the skills, and fixes for common problems.",
    },
};

/** MIP-1257: dated updates, the public roadmap and the RSS feed. */
export const CHANGELOG_META: Record<SeoLang, Meta> = {
    ja: {
        title: "変更履歴 | Genos",
        description:
            "Genos の最近の変更、ロードマップ（利用可能なものと近日公開のもの）、RSS フィード。",
    },
    en: {
        title: "Changelog | Genos",
        description:
            "Recent changes to Genos, a roadmap of what works today and what is coming, and an RSS feed.",
    },
};

/** MIP-1265: what Genos does for accessibility and which browsers and devices it supports. */
export const ACCESSIBILITY_META: Record<SeoLang, Meta> = {
    ja: {
        title: "アクセシビリティ | Genos",
        description:
            "Genos のアクセシビリティの取り組み、まだできていないこと、対応しているブラウザーと端末。",
    },
    en: {
        title: "Accessibility | Genos",
        description:
            "What Genos does for accessibility, what is not done yet, and which browsers and devices Genos supports.",
    },
};

/** What Genos connects to (MIP-1253): only integrations checked against the code; ChatGPT is planned. */
export const INTEGRATIONS_META: Record<SeoLang, Meta> = {
    ja: {
        title: "連携: Claude・GitHub・Googleカレンダー | Genos",
        description:
            "Genosが今つながるもの: Claude、GitHub、Google カレンダー、REST API、Webhook、MCP。ChatGPT は予定です。",
    },
    en: {
        title: "Integrations: Claude, GitHub, Google Calendar | Genos",
        description:
            "What Genos connects to today: Claude, GitHub, Google Calendar, the REST API, webhooks and MCP. ChatGPT is planned.",
    },
};

/** Genos next to Slack, Notion and Jira (MIP-1254): alongside them through Claude, never "alternative". TODO(copy): MIP-1254 */
export const COMPARE_META: Record<SeoLang, Meta> = {
    ja: {
        title: "Slack・Notion・Jira と並べて使う Genos | Genos",
        description:
            "今のツールはそのままに。Claude と各ツールのコネクタで、Slack・Notion・Jira の決定を Genos に書き残す方法と、それぞれの得意なこと。",
    },
    en: {
        title: "Genos next to Slack, Notion and Jira | Genos",
        description:
            "Keep your tools. How Genos works alongside Slack, Notion and Jira through Claude and their own connectors, and what each tool is built for.",
    },
};

/** Moving into Genos (MIP-1260): says what can be imported and what cannot, nothing more. */
export const MIGRATE_META: Record<SeoLang, Meta> = {
    ja: {
        title: "Genosへの移行 | Genos",
        description:
            "Markdown のノートと Slack のエクスポートの取り込み、タスクの作り方、今は取り込めないもの（Notion、Jira、Google ドキュメント）。",
    },
    en: {
        title: "Moving to Genos | Genos",
        description:
            "Importing Markdown notes and a Slack export into Genos, creating tasks, and what has no import yet: Notion, Jira and Google Docs.",
    },
};

/** Four weekly routines with demo screenshots (MIP-1255). Draft wording: Ken reads it in his batch. */
export const USE_CASES_META: Record<SeoLang, Meta> = {
    ja: {
        title: "Genosで過ごす1週間 | Genos",
        description:
            "研究室、プロダクトチーム、代理店、学生。仕事の種類ごとに、Genosを使った1週間の流れをデモワークスペースの画面で紹介します。",
    },
    en: {
        title: "A week in Genos | Genos",
        description:
            "A research lab, a product team, an agency and a student: one weekly routine for each, shown with screenshots of the Genos demo workspace.",
    },
};

/** MIP-1258: who builds Genos, why, how to reach a person, and the press section. */
export const ABOUT_META: Record<SeoLang, Meta> = {
    ja: {
        title: "Genosについて: 開発者・連絡先・プレス素材 | Genos",
        description: "Genosを作る理由と作っている人、連絡先、ロゴ・画面・紹介文などのプレス素材。",
    },
    en: {
        title: "About: who builds Genos, contact and press kit | Genos",
        description:
            "Why Genos exists, who builds it and how to reach a person, with logos, screenshots and ready-made text for the press.",
    },
};

/** English-only reference. */
export const DEVELOPERS_META: Meta = {
    title: "Developers: MCP server, API and webhooks | Genos",
    description:
        "Genos developer reference: the REST API, MCP tools, outbound webhooks and the realtime event stream.",
};

/** The index, in the language the page is shown in. */
export const BLOG_META: Record<"ja" | "en", Meta> = {
    en: {
        title: "Blog | Genos",
        description: "Short, mostly visual posts about what you can do with Genos.",
    },
    ja: {
        title: "ブログ | Genos",
        description:
            "タスク管理、Claude連携、議事録、週報など、Genosでできることを画像つきの短い記事で紹介します。",
    },
};

/** One URL carries both languages; Japanese is the operative text. */
export const PRIVACY_META: Meta = {
    title: "プライバシーポリシー | Privacy Policy | Genos",
    description:
        "Genosのプライバシーポリシー(日本語が正文、英語の要約つき)。 Privacy policy for Genos: the Japanese text is operative, with an English summary.",
};

export const SUBPROCESSORS_META: Meta = {
    title: "サブプロセッサー一覧 | Subprocessors | Genos",
    description:
        "Genosがユーザーデータの処理を委託している事業者の一覧と、各事業者に送信される情報。 Subprocessors that process Genos user data, and what each receives.",
};

export const COOKIES_META: Meta = {
    title: "Cookie と分析のお知らせ | Cookies & analytics | Genos",
    description:
        "Genosがブラウザに保存するもの（Cookie とストレージ）と、分析への同意の扱い。 What Genos stores in your browser, and how analytics consent works.",
};

export const LEGAL_META: Meta = {
    title: "特定商取引法に基づく表記 | Legal disclosure | Genos",
    description:
        "特定商取引法に基づく表記と、解約・返金のご案内(英語の要約つき)。 Disclosure under Japan's Specified Commercial Transactions Act, with an English summary.",
};

/**
 * The terms (approved wording, Ken 2026-11-22). The page shows both languages
 * on one URL, so the served head joins the two (like the privacy page).
 */
export const TERMS_TEXT: Record<SeoLang, Meta> = {
    ja: {
        title: "利用規約 | Genos",
        description:
            "Genos をご利用いただく際の条件です。アカウント、データの取り扱い、禁止事項、プランとお支払い、サービスの変更や終了について定めています。",
    },
    en: {
        title: "Terms of Service | Genos",
        description:
            "The terms for using Genos: your account, how your data is handled, what is not allowed, plans and payment, and how the service may change or end.",
    },
};

export const TERMS_META: Meta = {
    title: "利用規約 | Terms of Service | Genos",
    description: `${TERMS_TEXT.ja.description} ${TERMS_TEXT.en.description}`,
};

export const COMMUNITY_RULES_META: Meta = {
    title: "コミュニティルール | Community Rules | Genos",
    description:
        "Genosで禁止されていることと、問題を見つけたときの通報・ブロックの方法。 What is not allowed in Genos, and how to report or block when you see something.",
};

/** A blog article's own title and excerpt are its meta. */
export const articleMeta = (article: { title: string; excerpt: string }): Meta => ({
    title: `${article.title} | Genos`,
    description: article.excerpt,
});
