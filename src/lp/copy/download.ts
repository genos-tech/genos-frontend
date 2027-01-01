import type { Lang } from "../lpLang";

/**
 * /download copy, English and Japanese (MIP-3503).
 *
 * DRAFT: Ken has not approved these words. The page is behind a switch that is off
 * (`seo/desktopDownload.ts`); it is not turned on before the approval. The Japanese is
 * machine-written.
 *
 * Truth rules:
 *  - Only what the app does (genos-desktop's README). Notifications and calls are not named:
 *    they have not been tried on a signed build.
 *  - macOS 13 or later is what the app's Electron version needs; raise it with Electron.
 *  - No price, plan or "free" claim.
 */

export interface DownloadCopy {
    title: string;
    lead: string;
    appleSilicon: string;
    intel: string;
    requirement: string;
    /** The link to the iPhone app, shown only once it is public (`seo/iosApp.ts`). */
    iphone: string;
    whichTitle: string;
    which: string;
    installTitle: string;
    steps: string[];
    addsTitle: string;
    adds: string[];
    updatesTitle: string;
    updates: string;
    moreTitle: string;
    privacy: string;
    support: string;
}

export const DOWNLOAD_COPY: Record<Lang, DownloadCopy> = {
    en: {
        title: "Genos for Mac",
        lead: "Genos in a window of its own, with quick capture from any app.",
        appleSilicon: "Download for Apple silicon",
        intel: "Download for Intel",
        requirement: "Needs macOS 13 Ventura or later.",
        iphone: "Genos for iPhone is on the App Store",
        whichTitle: "Which Mac do I have?",
        which: "Open the Apple menu and choose About This Mac. “Chip: Apple …” is Apple silicon. “Processor: … Intel …” is Intel.",
        installTitle: "Install",
        steps: [
            "Open the downloaded file.",
            "Drag Genos onto Applications.",
            "Open Genos from Applications and sign in.",
        ],
        addsTitle: "What the app adds",
        adds: [
            "Quick capture: press Cmd+Option+G in any app and save a to-do or a note.",
            "A menu bar icon.",
            "A choice to start Genos when you log in.",
        ],
        updatesTitle: "Updates",
        updates: "The app gets new versions by itself and installs them when you restart it.",
        moreTitle: "Other pages",
        privacy: "Privacy Policy",
        support: "Support",
    },
    ja: {
        title: "Mac版 Genos",
        lead: "Genosを専用のウィンドウで。どのアプリからでもクイックキャプチャできます。",
        appleSilicon: "Appleシリコン版をダウンロード",
        intel: "Intel版をダウンロード",
        requirement: "macOS 13 Ventura 以降が必要です。",
        iphone: "iPhone版はApp Storeにあります",
        whichTitle: "自分のMacはどちら？",
        which: "Appleメニューの「このMacについて」を開きます。「チップ：Apple …」ならAppleシリコン版、「プロセッサ：… Intel …」ならIntel版です。",
        installTitle: "インストール",
        steps: [
            "ダウンロードしたファイルを開きます。",
            "Genosを「アプリケーション」にドラッグします。",
            "「アプリケーション」からGenosを開いて、サインインします。",
        ],
        addsTitle: "アプリでできること",
        adds: [
            "クイックキャプチャ：どのアプリからでも Cmd+Option+G を押して、To-Doやノートを保存できます。",
            "メニューバーのアイコン。",
            "ログイン時にGenosを起動する設定。",
        ],
        updatesTitle: "アップデート",
        updates: "新しいバージョンは自動で取得され、アプリの再起動時にインストールされます。",
        moreTitle: "関連ページ",
        privacy: "プライバシーポリシー",
        support: "サポート",
    },
};
