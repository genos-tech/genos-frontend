import { Link } from "react-router-dom";

import { CONTACT_EMAIL } from "./kit/links";
import { LpShell } from "./kit/LpShell";
import { PROCESSORS } from "./privacyProcessors";
import { IN_FORCE_ON_EN, IN_FORCE_ON_JA } from "./reportTextsDates";
import { PRIVACY_META } from "./seo/pageMeta";
import { useDocumentMeta } from "./useDocumentMeta";

/**
 * `/privacy` — プライバシーポリシー (privacy policy).
 *
 * Same conventions as `/legal` (LegalPage.tsx): a public, auth-free
 * legal document deliberately NOT run through the app i18n — the
 * wording must not drift per-locale. Japanese is the operative text
 * (個人情報保護法 audience); an English summary follows. Both are
 * written from the one `PROCESSORS` table (privacyProcessors.ts), so a processor cannot
 * be added to one language and forgotten in the other.
 *
 * Every claim is grounded in the code on `main` (see genos-docs
 * `operations/THIRD_PARTY_REVIEW.md` for what each processor receives).
 * Update this page — and that document — when a processor is added or
 * removed, or when a deletion or retention behaviour changes.
 *
 * MIP-1792 (2026-11-21): the statements the personal-data review
 * contradicted were rewritten to describe what the code does today:
 * deletion (Team Notes kept, provider-side revoke, what stays), analytics
 * (device fields sent in the app, IP discarded in PostHog, consent first),
 * the Google Cloud Storage cost reports, embeddings on Vertex, the export.
 * The wording is a draft for Ken's re-read; counsel's text is still pending.
 *
 * Ken approved on 2026-11-29: the retention periods paragraph (MIP-2289; they match
 * `origin/services/retention.py` in genos-api; the 7-year billing redaction is not scheduled, so
 * it is not stated) and the paid-plan sentence on account deletion (MIP-2287, also in the
 * deletion dialog).
 *
 * Ken approved on 2026-11-29: the English Cloudflare Turnstile sentence (MIP-2698, in
 * privacyProcessors.ts); its Japanese is a translation of it.
 * The sentences after it about delivering the web app and API through Cloudflare (MIP-3087) are
 * approved by Ken and counsel on 2026-12-11.
 * Ken approved on 2026-12-23 (not yet seen by counsel): the sentence on visits through tagged
 * links (MIP-3441), here, on /cookies and in the consent banner; the Japanese is a translation.
 * Ken approved on 2026-12-23 (not yet seen by counsel): the sentence in the AI-app call log
 * paragraph on what teammates see when your app changes a task (MIP-3466), here and in the home
 * FAQ; the Japanese is a translation.
 *
 * This text is rendered to users, so nothing here is a placeholder. What
 * could NOT be stated as fact is left OUT of the page and listed for the
 * owner (legal sign-off) in the pull request instead:
 *
 * TODO(owner): legal review of the whole text; the Japanese was drafted
 *   by an AI assistant, not by a lawyer or native legal writer.
 * TODO(owner): the "AI アプリの呼び出しログ" / "AI-app call log" paragraph
 *   (MIP-2007, decision D2 of MIP-1998) is a DRAFT for counsel; the Japanese
 *   needs a native legal reader. It must merge before the log is switched on.
 * The "last updated" date under the title (`LAST_UPDATED_JA` / `_EN`, approved by
 * Ken on 2026-12-24, MIP-3663) is the day of the newest change to the text:
 * move it with every such change.
 * TODO(owner): hosting region, vendor retention, signed DPAs,
 *   compliance regimes: not stated because not verified.
 * Decided (owner): MIP-767 Stripe keeps the customer email (needed for
 *   receipts and Checkout); Stripe customer and billing history are kept
 *   at account deletion (2026-11-02, MIP-874).
 *
 * Ken approved on 2026-12-24: the sentence on when a chat draft left by a connected app is
 * deleted (MIP-3522). Ken approved on 2026-12-27: the Sign in with Apple entry (MIP-3968). The
 * same day: the paragraph on the iPhone app's question before AI, Apple in the sign-in and
 * account-deletion lines, the AI-use count in the English "What we collect", and the app in the
 * GIPHY line. Reports, blocks and the check before sending (MIP-3634). The same day: the Genos
 * for Mac paragraph (MIP-3503).
 *
 * Ken approved on 2027-01-02 (not yet seen by counsel): the section on connected AI apps
 * (MIP-4307) and its last four paragraphs (MIP-4318).
 * Its facts are those of genos-api: the consent page and the tools of `origin/views/public/mcp`,
 * `services/mcp_connections.py` (disconnecting), `services/credential_revocation.py` (password
 * reset), `services/account_deletion.py`, `services/housekeeping_prune.py` (the 90 days),
 * `views/common/mcp_connection_views.py` and `security_event_views.py` (what a team sees). Change it when one of them changes.
 * Its last four paragraphs (MIP-4318): what an AI app opened
 * or changed, and what else that record holds (`services/member_events.py`, 180 days;
 * `services/item_activity.py`, the daily counts, 365 days; the switch in `views/common/user_views.py`),
 * and the notices of what an app did (`services/mcp_notice.py`, `services/ai_app_switches.py` for
 * which are on by default, `services/ai_app_notice_retention.py`, 90 days). The two periods are
 * applied daily by `prune_member_memory` and `prune_ai_app_notices`.
 */

const UPDATED_ON_JA = "2027年1月2日";
const UPDATED_ON_EN = "January 2, 2027";
const LAST_UPDATED_JA = `最終更新日：${UPDATED_ON_JA}（通報、ブロック、送信前の確認についての記載は、${IN_FORCE_ON_JA}から適用します）`;
const LAST_UPDATED_EN = `Last updated: ${UPDATED_ON_EN} (what it says about reports, blocks and the check before sending applies from ${IN_FORCE_ON_EN})`;

// Connected AI apps (MIP-4307). Each paragraph is a lead-in and its text, and each Japanese text is
// one string, as above.
const CONNECTED_APPS_JA: [lead: string, text: string][] = [
    [
        "",
        "ChatGPT や Claude などの AI アプリを Genos に接続できます。接続したアプリは、あなたが選んだチームで、あなたとして Genos を使います。サインインして接続するときは、アプリが求める許可を Genos が表示します。「あなたが見られる内容を読む」（必ず含まれます）、「変更を行う」（外せます）、「削除と、アクセスできる人の変更を許可する」（チェックを入れない限りオフです）の 3 つです。",
    ],
    [
        "アプリが受け取る内容",
        "：アプリが Genos に求めた内容を、あなたが許可した範囲で受け取ります。読み取りの許可では、選んだチームであなたが見られるものすべてが対象になり得ます。たとえば、チャットのメッセージ（ダイレクトメッセージを含みます）、タスク、ノート、To-Do、ファイル名と画像、チームのメンバーの名前とメールアドレスです。Google カレンダーや GitHub を連携している場合は、選んだチームにかかわらず、あなたのカレンダーの予定と、あなたのアカウントで見られるプルリクエストも読み取れます。変更の許可があると、あなたとして作成や変更もできます。3 つ目の許可があると、削除や、アクセスできる人の変更もできます。",
    ],
    [
        "受け取る事業者",
        "：アプリを運営する事業者です（例：ChatGPT は OpenAI、Claude は Anthropic）。アプリに渡った内容は、当サービスではなく、その事業者の利用規約とプライバシーポリシーに従って扱われます。当サービスは、その扱いを管理できません。",
    ],
    [
        "チームの中で見える内容",
        "：選んだチームのオーナーと編集者は、あなたがアプリを接続したこと、許可した内容、最後に使われた日時を確認でき（オーナーはメールアドレスも確認できます）、役割に応じて、そのチームへのアプリのアクセスを終了できます。チームのオーナーは、接続に関するセキュリティの記録（IP アドレスとブラウザの情報を含みます）も確認できます。",
    ],
    [
        "接続をやめる",
        "：「設定 → Developer → 接続済みアプリ」で「取り消す」を押します。アプリのトークンは削除され、次のリクエストから拒否されます。アプリがすでに受け取った内容はその事業者に残ります。アプリが書き込んだ内容は Genos に残りますが、未送信のチャットの下書きは削除されます。パスワードを再設定した場合や、アカウントを削除した場合も、すべての接続が終了します。API キーで接続したアプリは、「設定 → Developer → APIキー」でそのキーを取り消すと使えなくなります。",
    ],
    [
        "当サービスが保存する内容",
        "：リクエストを確認し、接続の一覧を表示するために、アプリの名前と登録されたアドレス、許可した内容、チーム、最後に使われた日時を保存します。この記録は、接続を解除してから 90 日後、またはアカウントを削除したときに削除されます。AI アプリの呼び出しログとセキュリティの記録については、第 5 項をご覧ください。",
    ],
    [
        "開いた・変更した項目の記録",
        "：接続した AI アプリが開いた、または変更した項目（タスク、ノート、マイルストーン、プロジェクト、チャットやスレッド）を Genos が記録し、ブリーフィングなどのまとめや、あなたにとって重要なタスクの推定に使います。記録するのは、項目の種類と ID、開いたか変更したか、日時と回数、チーム、アプリの名前（API キーの場合は、API キーであることのみ）です。タイトルや本文、アプリが送った内容や受け取った内容は記録しません。",
    ],
    [
        "",
        "この記録には、AI アプリを使っていない場合も含め、あなたが行った次の変更（AI アプリや Genos のアシスタントがあなたに代わって行ったものを含みます）も残ります：タスクの共同作業者や依存関係の追加・削除、To-Do の編集・削除、ノートの共有とその解除。残るのは、変更の種類と経路、日時と回数、チーム、項目と相手の方（依存関係の場合は相手のタスク）の ID で、タイトルや本文は含みません。",
    ],
    [
        "",
        "この記録と、ワークスペースに保存されている履歴から、タスクごとの 1 日あたりの活動件数（数のみ）も作成します。記録は 180 日後、件数は 365 日後に削除されます。どちらもほかのメンバーやチームのオーナーには表示されませんが、あなたが接続した AI アプリはあなたとして読み取れます。アカウントを削除したときにも削除され、データのエクスポートに含まれます（件数は、現在あなたが開けるタスクの分のみです）。記録は初期設定でオンです。記録と件数は、「設定 → Genos → Genosが記憶していること」で削除できます。同じ画面の「自分の作業を記録する」をオフにすると、記録と件数に加えて、あなたが設定した重要度（タスクに付けた印と、調整した内容）も直ちにすべて削除され、以後は記録されません。",
    ],
    [
        "アプリの操作のお知らせ",
        "：接続した AI アプリがあなたに代わって行った操作の一部（作成、ステータスの変更、削除など）は、Genos がご本人だけにお知らせします。プッシュ通知をオンにしている場合は、プッシュ通知も送ります。お知らせには、アプリの名前、操作の内容、対象の項目（最大 5 件。タイトルを含むことがあります）が表示されます。初期設定でお知らせするのは、影響の大きいものだけです。たとえば、コメント・ノート・マイルストーン・To-Do の削除、ノートを開ける人やプロジェクトのメンバーの変更、10 件以上のタスクの一括ステータス変更、拒否されたリクエストの急増、新しいアプリの接続や API キーの作成です。「設定 → 通知」の「AI アプリの操作」で、種類ごとに、またはまとめてオン・オフできます。ただし、公開された場所で見つかった API キーを無効にしたときのお知らせは、この設定にかかわらず届きます。お知らせは 90 日後に削除されます。アカウントを削除したときにも削除され、データのエクスポートに含まれます。",
    ],
];
const CONNECTED_APPS_EN: [lead: string, text: string][] = [
    [
        "",
        "You can connect an AI app, such as ChatGPT or Claude, to Genos. It then uses Genos as you, in the teams you choose. When you connect with a sign-in, Genos shows what the app asks to do: “Read what you can see” (always part of it), “Make changes” (you can untick it) and “Allow deleting and changing who has access” (off unless you tick it).",
    ],
    [
        "What the app receives:",
        " what it asks Genos for, within what you allowed. With read access that can be anything you can see in those teams, such as chat messages (including direct messages), tasks, notes, to-dos, file names and pictures, and your teammates’ names and email addresses. If you connected Google Calendar or GitHub, it can also read your calendar events and the pull requests your account can see, whichever teams you chose. With change access it can also create and change things as you. With the third permission it can also delete things and change who has access.",
    ],
    [
        "Who receives it:",
        " the company that runs the app (for example OpenAI for ChatGPT, Anthropic for Claude). What the app has received is handled under that company’s terms and privacy policy, not ours, and we do not control it.",
    ],
    [
        "Who in your team sees it:",
        " the owner and editors of a team you chose can see that you connected the app, what you allowed and when it was last used (the owner also sees your email address), and can end the app’s access to that team, as their role allows. The team’s owner can also read security log entries about the connection, with the IP address and browser.",
    ],
    [
        "Ending it:",
        " Settings → Developer → Connected apps → Revoke. The app’s tokens are deleted and it is refused from its next request. What it already received stays with that company. What it wrote stays in Genos, except chat drafts you have not sent, which are deleted. Resetting your password or deleting your account also ends every connection. An app you connected with an API key is ended by revoking that key under Settings → Developer → API keys.",
    ],
    [
        "What we keep:",
        " to check each request and to show you your connections, we keep the app’s name and registered address, what you allowed, the teams and when it was last used. This record is deleted 90 days after you disconnect the app, or when you delete your account. The AI-app call log and the security records are described under Retention & deletion.",
    ],
    [
        "What your AI apps opened or changed:",
        " Genos notes which items your connected AI apps open or change (tasks, notes, milestones, projects, chats and threads), so that summaries such as your briefing can include them and Genos can estimate which tasks matter to you. An entry holds the kind of item and its ID, whether it was opened or changed, when and how many times, the team and the app’s name (for an API key, only that it was a key). It holds no title or text, and nothing the app sent or received.",
    ],
    [
        "",
        "Whether or not you use an AI app, the same record also keeps these changes made by you, or for you by an AI app or the Genos assistant: task collaborators and dependencies added or removed, to-dos edited or deleted, and notes shared or unshared. For these it keeps the kind of change, how it was made, when and how many times, the team, and the IDs of the item and of the other person (for a dependency, the other task), never a title or text.",
    ],
    [
        "",
        "From this record and the history saved in your workspace, Genos also keeps a daily count of activity on each task (numbers only). The record is deleted after 180 days and the counts after 365. Neither is shown to your teammates or team owners; an AI app you connected can read them as you. Both are deleted when you delete your account and are included if you export your data (the counts only for tasks you can still open). Recording is on by default. You can delete both under Settings → Genos → What Genos remembers. Turning off “Note my activity” there deletes both at once, together with the importance settings you made (marks on tasks and adjustments), and records nothing more.",
    ],
    [
        "Notices of what your apps did:",
        " Genos tells you, and only you, about some of what a connected AI app does for you (such as creating something, changing a status or deleting), and sends a push notification too if you have them on. A notice names the app, what it did and up to five of the items, sometimes with their titles. By default you are told only about higher-risk actions, for example deleting a comment, note, milestone or to-do, changing who can open a note or who is in a project, changing the status of ten or more tasks at once, a burst of refused requests, and a new app or API key. Under Settings → Notifications → What my AI apps do you can turn each kind on or off, or all of them together. The one exception is the notice that an API key of yours was found in public and revoked: it is always sent. Notices are deleted after 90 days, or when you delete your account, and are included if you export your data.",
    ],
];

const leadParagraphs = (paragraphs: [lead: string, text: string][]) =>
    paragraphs.map(([lead, text]) => (
        <p key={text}>
            {lead && <b>{lead}</b>}
            {text}
        </p>
    ));

// Approved by Ken on 2026-12-24 (MIP-3663). The two periods are those of
// `prune_housekeeping` in genos-api (sets `skill_report_notes`, `skill_reports`). In one string so
// that no line break adds a space to the Japanese.
const SKILL_REPORTS_JA =
    "：スキルを公開すると、Genos にサインインしているすべての方が、公開した版のタイトル、説明、タグ、本文を閲覧・実行・コピーできるようになり、作成者として公開ハンドルと表示名（設定した場合）が表示されます。メールアドレスとチーム名は表示されません。公開はいつでも中止できます。ほかの方がすでに作成したコピーは、その方の手元に残ります。アカウントを削除すると、公開していたスキルは削除されます。スキル（公開されたもの、またはチームで共有されたもの）を報告すると、報告した方、対象のスキルと版、理由、記入したコメント（1,000 文字まで）を保存します。Genos の運営者が、報告と対象のスキルの本文を読んで判断します。作成者には、誰が報告したかを伝えません。コメントは対応を終えてから 90 日後に、報告のそのほかの記録は 1 年後に削除します。対応を待っている報告は、対応が終わるまで保存します。";

const WHAT_WE_COLLECT_EN =
    "Account details (email, username, team; if you sign in with Google, GitHub or Apple, or connect Google or GitHub, the basic profile and whatever access you grant, such as calendar or repositories), the content you create (messages, tasks, notes, files), Stripe customer/plan references (card numbers never touch our servers), product analytics (PostHog — sent only with your consent, and you can change it in Settings → General → Privacy & analytics), and cookies/browser storage: a sign-in cookie that JavaScript cannot read, and, only with consent, the analytics identifier. No advertising cookies. We also keep the data that plan limits are measured by, such as the number of AI uses. When a page is opened through one of our tagged links, our server also notes the page, the link's tag and whether the visitor looks like a bot, with no cookie, IP address or account.";

// Reports and blocks (MIP-3634). The Japanese is the approved text, word for word; the English
// follows it. Each in one string, so that no line break adds a space to the Japanese.
const REPORTS_COLLECTED_JA =
    "：通報すると、通報した人、通報された人と内容、理由、補足、通報された内容の写しを保存します。写しに含まれるのは、本文、ファイルの名前（ファイルそのものは含みません）、リンクです。人を通報した場合は、その人の名前、役職、ステータス、自己紹介、プロフィール画像の保存場所を保存します。ブロックすると、誰をいつブロックしたかを保存します。また、メッセージやコメントが送信される前に、詐欺ページへのリンク、危険な種類のファイル、リストに定めた語句が含まれていないかを、当サービスのサーバーで確認します。保存するのは送信を止めた回数のみで、本文は保存しません。";
const REPORTS_COLLECTED_EN =
    "when you report something, we store who reported it, who and what was reported, the reason, your note and a copy of the reported item: its text, the names of its files (not the files) and its links. When you report a person, we store their name, job title, status, “about me” text and where their profile picture is stored. When you block someone, we store whom you blocked and when. Before a message or comment is sent, our server checks it for links to scam pages, dangerous types of files and listed words. We store only how often something was stopped, not the text.";

const REPORTS_USE_JA =
    "通報の内容は、通報への対応、利用者の安全の確保、法令上の義務の履行のためにのみ利用します。AI 機能が通報の内容を読み取ることはありません。";
const REPORTS_USE_EN =
    "We use reports only to answer them, to keep people safe and to meet legal duties. The AI features do not read them.";

const REPORTS_READERS_JA =
    "チームが対応する通報とその写しは、チームのオーナーと編集者が確認します。Genos サポートは、利用規約第 13 条のとおり、Genos サポートが対応する通報を確認します。通報された本人が見ることはできません。警察その他の公的機関にコンテンツやアカウントの情報を提供するのは、法令により義務づけられている場合、または認められている場合に限ります。人の生命を守るために必要な場合がその例です。";
const REPORTS_READERS_EN =
    "Your team's owner and editors see the reports the team answers, with the copy. Genos support sees the reports it answers, as Article 13 of the Terms explains. The reported person cannot see them. We give content or account data to the police or another authority only when the law requires or allows it, for example when it is needed to protect someone's life.";

const REPORTS_KEPT_JA =
    "通報された内容の写しと補足は対応の完了から 90 日後、通報のその他の記録は対応の完了から 1 年後に削除されます。対応が終わっていない通報は、対応が終わるまで保存します。ブロックの記録は、解除するまで、またはどちらかのアカウントが削除されるまで保存します。チーム全体が削除された場合は、そのチームの通報も削除されます。";
const REPORTS_KEPT_EN =
    "The copy and the note in a report are deleted 90 days after the report was answered, and the rest of the report one year after it was answered. A report that is not answered yet is kept until it is. A block is kept until you undo it, or until one of the two accounts is deleted. If a whole team is deleted, its reports are deleted too.";

const REPORTS_ACCOUNT_JA =
    "あなたが通報していた場合は、その通報からあなたの名前と補足が削除されます。あなたが通報されていた場合は、通報は保存期間が終わるまで残りますが、アカウントの名前は「削除されたユーザー」と表示され、プロフィールの写しは削除されます。通報されたメッセージやノートの写しは、相手の方が引き続き必要とする場合があるため、90 日の期間が終わるまで残ります。ブロックの記録は削除されます。";
const REPORTS_ACCOUNT_EN =
    "If you reported something, your name and your note are removed from the report. If you were reported, the report stays until its time is over, but your account's name shows as “Deleted user” and the copy of your profile is deleted. The copy of a reported message or note stays until its 90 days are over, because the other person may still need it. Block records are deleted.";

const REPORTS_EXPORT_JA =
    "書き出しには、あなたが送った通報（補足を含みます）と、あなたがブロックした人も含まれます。誰かがあなたを通報またはブロックしたかどうかは記載されません。この点についてお問い合わせいただいた場合は、法令で認められる範囲でお答えし、相手の方を保護します。";
const REPORTS_EXPORT_EN =
    "The export also includes the reports you sent, with your note, and the people you blocked. It does not say whether someone reported or blocked you. If you ask us about this, we answer as far as the law allows and protect the other person.";

// Approved by Ken on 2026-12-27 (MIP-3503). One string for the Japanese, as above.
const MAC_APP_JA =
    "：アプリは genosai.dev を専用のウィンドウで表示するため、本ポリシーのその他の内容がそのまま適用されます。お使いの Mac には、サインイン情報（ブラウザと同様に保存し、キーチェーンの鍵で暗号化します）、アプリの設定、クイックキャプチャに入力して未保存のテキストを保存します。アップデートのため、アプリは genosai.dev に新しいバージョンの有無を問い合わせ、GitHub からダウンロードします。ダウンロードページからの入手も GitHub から配信されます。ダウンロードの際、GitHub はお客様の IP アドレスを受け取ります。";

type Section = { heading: string; body: React.ReactNode };

const SectionList = ({
    sections,
    headingLevel,
}: {
    sections: Section[];
    headingLevel: "h2" | "h3";
}) => {
    const Heading = headingLevel;
    return (
        <div className="lp-sections">
            {sections.map((s) => (
                <section key={s.heading}>
                    <Heading>{s.heading}</Heading>
                    <div className="lp-sec-body">{s.body}</div>
                </section>
            ))}
        </div>
    );
};

const JA_SECTIONS: Section[] = [
    {
        heading: "1. 収集する情報",
        body: (
            <ul>
                <li>
                    <b>アカウント情報</b>
                    ：メールアドレス、ユーザー名、チーム情報。Google、GitHub、Apple
                    でのサインイン、または Google や GitHub
                    との連携を行った場合は、各社から提供される基本プロフィールと、お客様が許可した範囲の情報（例：カレンダー、リポジトリ）。
                </li>
                <li>
                    <b>コンテンツ</b>
                    ：チャットメッセージ、タスク、ノート、アップロードされたファイルなど、サービスの利用にあたって作成されるデータ。
                </li>
                <li>
                    <b>決済情報</b>：決済は Stripe 社が処理します。クレジットカード番号を
                    当サービスのサーバーで保存・処理することはありません（Stripe の顧客 ID
                    とプラン情報のみを保持します）。
                </li>
                <li>
                    <b>利用状況</b>
                    ：機能改善のためのプロダクト分析（PostHog）を行います。分析は、同意していただいた場合にのみ送信します。送信内容は第
                    3
                    項のとおりです。同意は、マーケティングページの同意バナー、またはアプリ内の案内で選択でき、「設定
                    → 一般 → プライバシーと分析」からいつでも変更できます。また、AI
                    利用回数などプラン上限の計測データを保持します。当社のタグ付きリンクからページが開かれた場合は、ページ、リンクのタグ、ボットらしいかどうかを当社のサーバーに記録します（Cookie、IP
                    アドレス、アカウント情報は含みません）。
                </li>
                <li>
                    <b>Cookie 等</b>
                    ：ログイン状態の維持のため、サインインを保つための Cookie（JavaScript
                    からは読み取れない設定です）とブラウザのストレージを使用します。プロダクト分析の識別子は、同意していただいた場合に限り
                    Cookie とブラウザのストレージに保存します。広告目的の Cookie は使用しません。
                </li>
                <li>
                    <b>通報とブロック</b>
                    {REPORTS_COLLECTED_JA}
                </li>
                <li>
                    <b>Mac版Genos</b>
                    {MAC_APP_JA}
                </li>
            </ul>
        ),
    },
    {
        heading: "2. 利用目的",
        body: `サービスの提供・維持、AI 機能（検索・要約・エージェント）の提供、課金処理、サポート対応、不正利用の防止、サービスの改善のために利用します。${REPORTS_USE_JA}`,
    },
    {
        heading: "3. 第三者への提供・処理の委託",
        body: (
            <>
                <p>
                    個人情報を販売したり、広告目的で第三者に提供したりすることはありません。
                    サービスの提供に必要な範囲で、以下の事業者に処理を委託しています。各事業者に送信される情報は次のとおりです：
                </p>
                <ul>
                    {PROCESSORS.map((p) => (
                        <li key={p.name}>
                            <b>{p.name}</b>：{p.ja}
                        </li>
                    ))}
                </ul>
                <p>
                    iPhone アプリでは、アプリで AI
                    機能を初めて使う前に許可を確認します。許可すると、質問と、回答に必要な範囲のワークスペースの内容が
                    Google（Gemini）に送信され、ウェブ検索では検索語が Tavily
                    に送信されます。許可しない場合、アプリの AI
                    機能は使えませんが、ほかの機能はそのまま使えます。選択は「アカウント」の「設定」でいつでも変更でき、そこで
                    AI をオフにすると定期レポートの AI もオフになります。この確認は、AI
                    への依頼についてのものです。検索用の索引は、回答にかかわらず、すべてのコンテンツについて
                    Google の AI で作成します。
                </p>
                <p>
                    利用する事業者は、設定や提供状況により変更されることがあります。変更する場合は、本ページを更新します。事業者の一覧は
                    <Link to="/subprocessors">サブプロセッサー一覧</Link>にもあります。
                </p>
                <p>
                    また、チームの管理者が Webhook
                    を設定した場合、管理者が選択したイベント（チャット、タスクなどの内容）が、管理者の指定した送信先に送信されます。この送信先は当サービスの委託先ではなく、管理者の責任で設定されます。
                </p>
                <p>{REPORTS_READERS_JA}</p>
            </>
        ),
    },
    {
        heading: "4. 接続した AI アプリ",
        body: leadParagraphs(CONNECTED_APPS_JA),
    },
    {
        heading: "5. データの保存と削除",
        body: (
            <>
                <p>
                    データはアカウントが有効な間保存されます。プランによるメッセージ履歴の表示期間は「非表示」であり、データの削除ではありません（アップグレードすると再び表示されます）。
                </p>
                <p>
                    一部の記録は、決められた期間が過ぎると自動で削除されます。タスクの変更履歴は
                    365 日後（AI アプリが書き換えた説明文の、書き換え前の本文は 30
                    日後）、ノートの過去の版は 90 日後、Webhook の配信ログは 30 日後、AI
                    アシスタントへの質問と回答は 180 日後（そのツール出力は 30
                    日後）、セキュリティの記録は最長 365 日後（IP アドレスとブラウザの情報は 90
                    日後）、AI アプリからの通知と AI アプリの呼び出しログは 90
                    日後です。現在のメッセージ、タスク、ノートには、自動の削除期間を設けていません。接続した
                    AI アプリが残したチャットの下書きは、送信または破棄した時点で削除され、遅くとも
                    7 日後には削除されます。
                </p>
                <p>{REPORTS_KEPT_JA}</p>
                <p>
                    <b>AI アプリの呼び出しログ</b>
                    ：接続した AI アプリがあなたに代わって Genos を使うと、Genos は 1
                    回の呼び出しごとに 1
                    件の非公開の記録を保存します。記録するのは、呼び出されたツールの名前、対象となった項目の
                    ID、結果（成功または拒否）、日時、呼び出したアプリです。アプリが送った内容や受け取った内容（引数、検索のキーワード、結果）は保存しません。あなたの
                    API キーで公開 API
                    からデータを読み取った場合も、同じように記録します。この記録を見られるのはご本人のみで、チームのオーナーが見られるのはメンバーごと・アプリごとの件数だけです。AI
                    アプリがタスクを変更すると、そのタスクを開けるチームのメンバーには、あなたの AI
                    アプリによる変更であることが 30
                    分間表示されます。読み取っただけの内容は、ほかの人には表示されません。記録は 90
                    日間保存されたのち削除され、データのエクスポートに含まれます。アカウントを削除すると、記録も削除されます。
                </p>
                <p>
                    <b>公開スキルと報告</b>
                    {SKILL_REPORTS_JA}
                </p>
                <p>
                    <b>アカウントの削除</b>
                    ：アプリ内の「設定 → アカウント →
                    アカウントを削除」から、ご自身で実行できます。実行すると、すべての端末から直ちにサインアウトされ、氏名・メールアドレス・プロフィールが匿名化されます。非公開のノート・To-Do・AI
                    の利用履歴は削除され、API キーは無効化されます。Google・GitHub
                    との連携情報と、Apple
                    でサインインのトークンは当サービスから削除され、各サービス側の許可の取り消しも行います。有料プランは直ちに終了し、利用中の期間の料金は返金されません。お支払いの記録は
                    Stripe
                    が保持します。チームのメンバーと共同で作成した内容（チームのノートを含む）はそのチームに残り、「削除されたユーザー」の名義になります。あなたが最後のメンバーであるチームは閉鎖され、そのチームのデータ（メッセージ、タスク、ノート、ファイルなど）はすべて完全に削除されます。他のメンバーがいるチームのオーナーである場合は、先にオーナー権限を譲渡する必要があります。
                </p>
                <p>{REPORTS_ACCOUNT_JA}</p>
                <p>
                    この操作の対象は当サービス内のデータです。次のものは、この操作では自動的には削除されません。
                </p>
                <ul>
                    <li>
                        第 3 項の事業者にすでに送信された情報。Stripe
                        上の顧客情報と請求履歴を含みます。分析サービス（PostHog）上の情報も、アカウント削除では削除されません。
                    </li>
                    <li>
                        他の人のメッセージ・タスク・ノートなどの中に含まれる、あなたの氏名（メンションや変更履歴の表示など）。
                    </li>
                    <li>
                        セキュリティの監査記録（操作の種類と日時など）。IP
                        アドレスとユーザーエージェントは、削除時に消去されます。
                    </li>
                </ul>
                <p>
                    <b>バックアップ</b>
                    ：データベースとアップロードされたファイルのバックアップを、最長27日間保管します。バックアップはホスティング事業者のスケジュールに従って削除されます。アカウントやデータを削除しても、既存のバックアップからは、そのバックアップが期限切れになるまで削除されません。
                </p>
                <p>
                    サインインできない場合など、アプリ内で削除できない場合は、下記メールアドレスまでご連絡ください。合理的な期間内に対応いたします。
                </p>
            </>
        ),
    },
    {
        heading: "6. 安全管理措置",
        body: "通信の暗号化（TLS）、アクセス制御など、合理的な安全管理措置を講じています。",
    },
    {
        heading: "7. 開示・訂正・利用停止等の請求",
        body: (
            <>
                <p>
                    ご自身が作成したデータは、アプリ内の「設定 → アカウント →
                    データをエクスポート」から JSON
                    ファイルでダウンロードできます。書き出しには、AI
                    への質問と回答、リアクション、添付ファイルの情報（ファイル名など）、タスクの変更履歴、セキュリティの記録、API
                    キーの名前と権限（キーの値は含みません）、連携アプリの情報、AI
                    アプリの呼び出しログなどが含まれます。件数の多い項目は最新分に上限があり、上限を超えた場合は書き出しファイルにその旨が記載されます。他の利用者が作成したチーム内の内容は含まれません。
                </p>
                <p>{REPORTS_EXPORT_JA}</p>
                <p>
                    保有個人データの開示・訂正・利用停止等のご請求は、
                    <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
                    まで。
                </p>
            </>
        ),
    },
    {
        heading: "8. 改定",
        body: "本ポリシーを改定する場合は、本ページで告知します。",
    },
    {
        heading: "9. 事業者情報",
        body: (
            <>
                事業者情報は
                <Link to="/legal">特定商取引法に基づく表記</Link>
                をご覧ください。
            </>
        ),
    },
];

const EN_SECTIONS: Section[] = [
    {
        heading: "What we collect",
        body: (
            <>
                <p>{WHAT_WE_COLLECT_EN}</p>
                <p>
                    <b>Reports and blocks:</b> {REPORTS_COLLECTED_EN}
                </p>
                <p>
                    <b>Genos for Mac.</b> The app shows genosai.dev in a window of its own, so the
                    rest of this policy applies to it. On your Mac it keeps your sign-in (as a
                    browser does, encrypted with a key in your keychain), its settings, and text
                    typed into quick capture that is not saved yet. To update itself, the app asks
                    genosai.dev whether there is a newer version and downloads it from GitHub. The
                    download from our download page also comes from GitHub. GitHub receives your IP
                    address when you download.
                </p>
            </>
        ),
    },
    {
        heading: "How we use it",
        body: `To provide and maintain the service, power the AI features (search, summaries, agent), process billing, respond to support, prevent abuse, and improve the product. ${REPORTS_USE_EN}`,
    },
    {
        heading: "Processors",
        body: (
            <>
                <p>
                    We never sell personal data or share it for advertising. We use the following
                    processors to run the service, and send each of them only what is listed:
                </p>
                <ul>
                    {PROCESSORS.map((p) => (
                        <li key={p.name}>
                            <b>{p.name}</b>: {p.en}
                        </li>
                    ))}
                </ul>
                <p>
                    The iPhone app asks for your permission before you first use an AI feature in
                    it. If you allow it, your question and the workspace content needed to answer
                    it are sent to Google (Gemini), and a web search sends the search words to
                    Tavily. If you do not, the app's AI features stay off and everything else
                    works. You can change your choice at any time under Account, then Settings;
                    turning AI off there also turns it off in your scheduled reports. The question
                    is about what you ask AI to do: the search index is built with Google's AI for
                    all content, whatever you answer.
                </p>
                <p>
                    The providers we use can change with configuration and availability; we will
                    update this page when they do. The list is also on the{" "}
                    <Link to="/subprocessors">Subprocessors</Link> page.
                </p>
                <p>
                    If a team administrator configures a webhook, the events they choose (chat,
                    task and similar content) are sent to the destination they specify. That
                    destination is not our processor; the administrator is responsible for it.
                </p>
                <p>{REPORTS_READERS_EN}</p>
            </>
        ),
    },
    {
        heading: "Connected AI apps",
        body: leadParagraphs(CONNECTED_APPS_EN),
    },
    {
        heading: "Retention & deletion",
        body: (
            <>
                <p>
                    Data is kept while your account is active. Plan-based history windows hide
                    messages, they don't delete them (upgrading restores visibility).
                </p>
                <p>
                    Some records are deleted automatically on a schedule: task change history after
                    365 days (the earlier text of a description that an AI app rewrote, after 30
                    days); earlier versions of notes after 90 days; webhook delivery logs after 30
                    days; AI assistant questions and answers after 180 days, and their tool output
                    after 30 days; security records after up to 365 days (the IP address and
                    browser after 90 days); AI-app notices and the AI-app call log after 90 days.
                    Your current messages, tasks and notes have no automatic deletion period. A
                    chat draft left by a connected app is deleted when you send or discard it, and
                    after 7 days at the latest.
                </p>
                <p>{REPORTS_KEPT_EN}</p>
                <p>
                    <b>AI-app call log:</b> when a connected AI app uses Genos for you, Genos keeps
                    one private record per call: which tool was called, the ids of the items it
                    touched, whether the call succeeded or was refused, when, and which app made
                    it. It never keeps what the app sent or received (no arguments, no search text,
                    no results). It keeps the same record when one of your API keys reads data
                    through the public API. Only you can see your records; a team owner sees only
                    counts per member per app. When your AI app changes a task, teammates who can
                    open the task see for 30 minutes that it was yours. What it only read stays
                    private. Records are kept for 90 days and then deleted, are included if you
                    export your data, and are deleted if you delete your account.
                </p>
                <p>
                    <b>Published skills and reports:</b> when you publish a skill, everyone signed
                    in to Genos can read, run and copy the version you published (its title,
                    description, tags and text), with your public handle and, if you set one, your
                    display name as the author. Your email address and team name are not shown. You
                    can stop sharing it at any time; copies people already made stay theirs. If you
                    delete your account, your published skills are deleted. When you report a skill
                    (a published one or one shared in your team), we store who reported it, the
                    skill and its version, the reason and your note (up to 1,000 characters). The
                    people who run Genos read the report and the skill's text to decide. The author
                    is not told who reported. The note is deleted 90 days after the report is
                    decided and the rest one year after; a report waiting for a decision is kept
                    until then.
                </p>
                <p>
                    <b>Deleting your account:</b> you can do it yourself in the app under Settings
                    → Account → Delete account. Your name, email and profile are anonymized and you
                    are signed out on every device immediately. Your private notes, to-dos and AI
                    history are deleted, your API keys are revoked, and the Google and GitHub
                    connection details and the Apple sign-in token we store are removed; we also
                    revoke the access at Google, GitHub and Apple. Your paid plan ends immediately,
                    and the current period is not refunded. Stripe keeps its record of your
                    payments. Work you did with teammates, including team notes, stays in their
                    workspace, attributed to "Deleted user". A team where you were the last member
                    is closed and all of its data (messages, tasks, notes, files and more) is
                    permanently deleted. If you own a team that still has other members, you must
                    transfer ownership first.
                </p>
                <p>{REPORTS_ACCOUNT_EN}</p>
                <p>
                    Deletion covers the data within the service. The following are not deleted
                    automatically: information already sent to the processors above (including
                    Stripe's customer record and billing history, and the data stored in PostHog,
                    which is not contacted on deletion); your name where other people's messages,
                    tasks or notes mention you; and security audit records (the event and its time;
                    the IP address and user agent are erased at deletion).
                </p>
                <p>
                    <b>Backups:</b> we keep backups of our database and of uploaded files for up to
                    27 days, and they are deleted on our hosting provider's schedule. Deleting your
                    account or data does not remove it from existing backups until they expire.
                </p>
                <p>
                    If you cannot sign in, or cannot delete in the app, email us at the address
                    below — we will act within a reasonable period.
                </p>
            </>
        ),
    },
    {
        heading: "Your requests",
        body: (
            <>
                <p>
                    You can download the data you created in the app under Settings → Account →
                    Export your data. The export includes your AI questions and answers, reactions,
                    attachment details, task change history, security events, API key names and
                    scopes (never the key values), connected apps, and the AI-app call log. Long
                    lists are capped at the newest entries, and the file says so when a cap
                    applies. Content other users created in a team is not included.
                </p>
                <p>{REPORTS_EXPORT_EN}</p>
                <p>
                    Disclosure, correction, or deletion requests:{" "}
                    <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Seller information is
                    on the <Link to="/legal">Legal Notice</Link>.
                </p>
            </>
        ),
    },
];

export default function PrivacyPage() {
    useDocumentMeta(PRIVACY_META);
    return (
        <LpShell active={null}>
            {() => (
                <>
                    <header className="lp-pagehead">
                        <div className="lp-container lp-container--narrow lp-stack-s">
                            <h1 className="lp-title" lang="ja">
                                プライバシーポリシー
                            </h1>
                            <p className="lp-body" lang="en">
                                Privacy policy — the Japanese text is operative; an English summary
                                follows.
                            </p>
                            <p className="lp-small" lang="ja">
                                {LAST_UPDATED_JA}
                            </p>
                            <p className="lp-small" lang="en">
                                {LAST_UPDATED_EN}
                            </p>
                        </div>
                    </header>

                    <div className="lp-container lp-container--narrow lp-pagebody">
                        <article className="lp-prose">
                            <div className="lp-pagesection" lang="ja">
                                <SectionList headingLevel="h2" sections={JA_SECTIONS} />
                            </div>

                            <section className="lp-pagesection" lang="en">
                                <h2>Privacy Policy (English summary)</h2>
                                <SectionList headingLevel="h3" sections={EN_SECTIONS} />
                            </section>
                        </article>
                    </div>
                </>
            )}
        </LpShell>
    );
}
