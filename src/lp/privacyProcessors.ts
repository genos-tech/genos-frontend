/**
 * The third parties the privacy page (PrivacyPage.tsx) says user data is
 * sent to, with what each receives. Kept out of the component file so the
 * test can import it (react-refresh wants component-only exports there).
 */

type Processor = {
    /** Shown in bold, identical in both languages. */
    name: string;
    /** What it is used for and what it receives (Japanese, operative). */
    ja: string;
    /** The same, in English. */
    en: string;
};

/**
 * Every third party the code sends user data to, with what it receives.
 * Source: genos-docs `operations/THIRD_PARTY_REVIEW.md` (checked in the
 * code on `main`). Exported for the test, which pins that both languages
 * render every row. Production facts (EMBEDDING_PROVIDER=vertex, the cost
 * reports in Cloud Storage) were read from the variable and job names on
 * 2026-11-21, not from the values.
 */
export const PROCESSORS: Processor[] = [
    {
        name: "Railway",
        ja: "ホスティング・データ保管。本サービスの本番環境は Railway 上で稼働しており、アカウント情報やコンテンツなど、サービスのデータは主にここに保存されます。AI 機能は Google の Vertex AI を呼び出して処理します（下記の Google を参照）。AI 利用料の集計ページは Google Cloud Storage に保存していました（下記を参照）。",
        en: "Hosting and storage. Production runs on Railway, and service data, including account details and your content, is mainly stored there. AI features call Google Vertex AI (see Google below). AI cost reports were kept in Google Cloud Storage (see below).",
    },
    {
        name: "Google Cloud Storage",
        ja: "AI 利用料の集計ページを毎日保存します。以前のページには利用者の ID が含まれていましたが、現在のページは利用量と費用の合計のみで、利用者単位の集計は保存しません。バケットには 400 日で削除する保存期間ルールを設定する手順が用意されていますが、このルールの適用と、以前のページの削除は、作業が完了するまで反映されていない場合があります。",
        en: "Stores the daily AI cost reports. Earlier pages included user IDs; current pages hold usage and cost totals only, with no per-user breakdown. A lifecycle rule that deletes pages after 400 days, and a purge of the earlier pages, have been prepared and take effect only once applied to the bucket.",
    },
    {
        name: "Google（Gemini）",
        ja: "AI 機能（検索・要約・エージェント）。質問と会話、および回答に必要な範囲で取得したワークスペースの内容（メッセージ、タスク、ノート、カレンダーの予定など）が送信されます。本番環境では、検索用の索引（埋め込み）の作成も Google Cloud（Vertex AI）で行っており、索引化されるテキスト（メッセージ、タスク、ノートなど）と検索語が送信されます。",
        en: "AI features (search, summaries, agent). Your question and conversation, plus the workspace content retrieved to answer it (messages, tasks, notes, calendar events and similar), are sent. In production, the search index (embeddings) is also built on Google Cloud (Vertex AI): the text that is indexed (messages, tasks, notes and similar) and the search terms are sent.",
    },
    {
        name: "Anthropic（Claude）",
        ja: "設定により、AI 機能で Google の代わりに利用されます。送信される内容は Google（Gemini）と同じです。",
        en: "Used for the AI features instead of Google when configured. It receives the same content as Google (Gemini).",
    },
    {
        name: "OpenAI",
        ja: "設定により選択された場合のみ利用されます。その場合、検索用の埋め込み（インデックス化されるテキストと検索語）や AI 機能の処理内容が送信されます。本番環境では、2026 年 11 月 21 日時点で検索用の埋め込みには使用していません。",
        en: "Used only when it is configured. Then the text indexed for search and the search terms, or the content of AI requests, are sent. In production, it was not used for search embeddings as of 21 November 2026.",
    },
    {
        name: "Cohere",
        ja: "検索結果の並べ替え（リランキング）に Cohere を設定した場合のみ利用されます。検索語と、候補の題名・抜粋が送信されます。",
        en: "Used only when it is configured for re-ranking search results. The search query and each candidate's title and a short excerpt are sent.",
    },
    {
        name: "Tavily",
        ja: "AI のウェブ検索機能。AI が作成した検索クエリがそのまま送信されます。",
        en: "The AI's web-search feature. The search query written by the AI is sent as is.",
    },
    {
        name: "Stripe",
        ja: "決済・請求。メールアドレス、ユーザー名、内部 ID、プランが送信されます。チームの課金では、チームの請求担当者（チームのオーナー）のメールアドレスとチーム名が送信されます（チーム用の別のメールアドレスは送信しません）。クレジットカード番号は Stripe のページで直接入力され、当サービスのサーバーには届きません。アカウントを削除しても、Stripe 上の顧客情報と請求履歴は削除されず、保持されます。",
        en: "Payments and billing. Your email address, username, internal IDs and plan are sent. For team billing, the email address of the billing owner (the team owner) and the team name are sent; no separate team email address is sent. Card numbers are entered on Stripe's own page and never reach our servers. Deleting your account does not delete your customer record or billing history at Stripe; they are kept.",
    },
    {
        name: "Resend",
        ja: "メール送信（確認・パスワード再設定・招待・通知）。宛先アドレス、件名、本文が送信されます。通知メールの本文には、メッセージやタスクなどの内容の抜粋が含まれることがあります。",
        en: "Email delivery (verification, password reset, invitations, notifications). The recipient address, subject and body are sent. Notification emails can include excerpts of messages, tasks and similar content.",
    },
    {
        name: "PostHog",
        ja: "プロダクト分析。同意していただいた場合にのみ送信します。送信するのは、ユーザー ID、チーム ID、役割（ロール）、閲覧したページのパス（クエリ文字列を除く）、デモ体験の開始・完了・失敗のイベント、マーケティングページでクリックしたボタン（例:「デモを試す」）、サインアップ、ページの言語、およびアクセス元（アクセスしたリンクに含まれる utm_source・utm_medium・utm_campaign・utm_content・utm_term の値と、参照元ウェブサイトのドメインのみ）です。アプリ内では、タスクやノートを作成した、メッセージを送信した、Genos に質問した、AI エージェントの質問に回答した、AI アプリを接続した、という事実も送信します（タイトルや本文は送信しません）。アプリ内では、これに加えてブラウザの種類、OS、端末の種類、画面と表示領域のサイズ、ユーザーエージェント、ページのタイトルも送信します（マーケティングページでは送信しません）。IP アドレスは、PostHog で保存しないよう設定しています。ただし、通信の際に接続元の IP アドレスが PostHog のサーバーに届きます。サインイン前はランダムなブラウザ ID に、サインイン後はユーザー ID に紐づきます（匿名ではありません）。チーム名は送信しません。クリックの自動取得とセッション録画は行っていません。「設定 → 一般 → プライバシーと分析」またはマーケティングページ下部のリンクから、そのブラウザでの送信を停止できます。アカウントを削除しても、PostHog 上の情報は自動では削除されません。",
        en: "Product analytics, sent only with your consent. What is sent: your user ID, team ID, role, the path of the pages you view (without query strings), demo started / completed / failed events, which button you click on our marketing pages (for example \"Try the demo\"), the moment you sign up, in the app, that you created a task or note, sent a message, asked Genos, answered an AI agent's question or connected an AI app (never titles or text), the language of the page, and the marketing source of your visit (the utm_source, utm_medium, utm_campaign, utm_content and utm_term values in the link you arrived by, and the website you came from, domain only). In the app, the browser, operating system, device type, screen and viewport size, user agent and page title are also sent (not on our marketing pages). IP addresses are set not to be stored by PostHog, but the connecting IP address still reaches PostHog's servers with each request. Before you sign in, this is tied to a random browser ID, and once you sign in it is tied to your user ID (not anonymous). The team name is not sent. Click auto-capture and session recording are not used. You can stop it for that browser in Settings > General > Privacy & analytics, or from the link at the bottom of our marketing pages. Deleting your account does not automatically delete your data in PostHog.",
    },
    {
        name: "GIPHY",
        ja: "GIF ピッカー。入力した検索語が当サービスのサーバーから GIPHY に送信されます。表示される GIF は GIPHY の配信サーバーからお使いのブラウザやアプリが直接読み込むため、その際に IP アドレスやブラウザ・端末の情報が GIPHY に届きます。",
        en: "The GIF picker. The search term you type is sent from our server to GIPHY. GIFs are loaded by your browser or the iPhone app directly from GIPHY's servers, so your IP address and browser or device details reach GIPHY when one is shown.",
    },
    {
        name: "Google（サインイン・カレンダー）",
        ja: "Google アカウントでのサインインでは、基本プロフィールとメールアドレスを受け取ります。「カレンダー連携」を有効にした場合は、お客様のカレンダーの予定を読み取り、機能の利用に応じて作成・更新する予定（タイトル・日時・参加者）を Google に送信します。連携を解除または削除すると、保存しているトークンを削除し、Google 側の許可も取り消します。",
        en: "Signing in with Google gives us your basic profile and email address. If you connect your calendar, we read your calendar events and send the events we create or update through the features you use (title, time, attendees) to Google. If you disconnect or delete your account, we delete the token we store and also revoke the access at Google.",
    },
    {
        name: "Apple（サインイン）",
        ja: "Apple でサインイン：Apple からはアカウントの識別子と、初回の登録時にお名前とメールアドレス（メールを非公開にした場合は Apple の中継用アドレス）を受け取ります。アカウントを削除すると、保存しているトークンを削除し、Apple 側でも無効にします。",
        en: "Sign in with Apple: Apple gives us an identifier for your account and, when you first sign up, your name and email address (or a private relay address if you hide your email). If you delete your account, we delete the token we keep and revoke it at Apple.",
    },
    {
        name: "GitHub",
        ja: "GitHub アカウントでのサインインでは、ユーザー情報とメールアドレスを受け取ります。「GitHub 連携」を有効にした場合は、ご自身が選んだリポジトリ（個人アカウントまたは所属する組織のもの）に Genos の GitHub App をインストールしていただきます。この App は、それらのリポジトリのプルリクエスト、コメント、レビュー、チェック、コミットステータス、Issue を読み取ることができます。コードを読み取ることはできず、GitHub 上の内容を変更することもできません。当サービスは、インストール情報（インストール番号、アカウントまたは組織の名前、対象リポジトリの名前）と、お客様のアクセストークンを暗号化して保存します。トークンは数時間で失効し、同じく暗号化して保存する、より長く有効な更新用トークンで更新されます。組織の場合は、連携を許可してよいかを判断するため、お客様がその組織の有効なメンバー（初回の連携では管理者）であるかを GitHub に確認しますが、その結果は保存しません。選んだリポジトリのイベント（プルリクエストの作成・マージ・コメント、チェックの完了など）は GitHub から当サービスに送信され、関連づけたタスクの更新に使用します。連携を解除すると、保存しているトークンを削除し、GitHub 側の認可も取り消します。インストールした方は、GitHub の設定からいつでも App をリポジトリから外すことができ、その時点ですべてのアクセスが止まります。",
        en: "Signing in with GitHub gives us your user details and email address. If you connect GitHub, you install the Genos GitHub App on the repositories you choose (your own account or an organization you belong to). The App can read pull requests, their comments and reviews, checks, commit statuses and issues of those repositories. It cannot read your code, and it cannot change anything on GitHub. We store the installation (its number, the account or organization name, and the names of the repositories it covers) and an access token for you, encrypted; the token expires after a few hours and is renewed with a longer-lived refresh token that we also store encrypted. For an organization, we also ask GitHub whether you are an active member (and, for the first connection, an administrator) of it, to decide whether you may connect it; we do not keep the answer. GitHub sends us events (pull requests opened, merged or commented, checks finished) for the repositories you chose, and we use them to update the tasks linked to those pull requests. If you disconnect, we delete the tokens we store and revoke the authorization at GitHub; whoever installed the App can remove it from the repositories in GitHub's settings at any time, which stops all access at once.",
    },
    {
        name: "ブラウザ提供元のプッシュ通知サービス（Apple・Google・Mozilla）",
        ja: "プッシュ通知の配信。通知内容（送信者名とメッセージの抜粋を含む）は暗号化されて送信されます。",
        en: "Delivery of push notifications by the browser vendor's push service (Apple, Google, Mozilla). The notification content, which includes the sender's name and a message excerpt, is sent encrypted.",
    },
    {
        name: "Apple（iPhone アプリの通知）",
        ja: "Genos の iPhone アプリへの通知の配信（Apple Push Notification service）。Apple には、端末の通知用トークン、アプリのアイコンに表示する件数、通知をまとめるための識別子、固定の文（「新しい通知があります」）が送られます。送信者名、場所、メッセージの冒頭、タップで開く画面の情報は、お使いの iPhone で作成した鍵（その iPhone と当サービスのサーバーだけが持ちます）で暗号化して送るため、Apple は読めません。トークンと鍵は、サインアウトするかサインインの有効期限が切れるまで、当サービスのサーバーに保存します。",
        en: "Delivery of notifications to the Genos iPhone app, through Apple Push Notification service. Apple receives your device's notification token, the number shown on the app icon, identifiers that group notifications, and a fixed sentence (\"You have a new notification\"). The sender's name, the place, the start of the message and what a tap opens are encrypted with a key made on your iPhone and held only by that iPhone and our server, so Apple cannot read them. We keep the token and the key on our server until you sign out or the sign-in expires.",
    },
    {
        name: "Cloudflare",
        ja: "新規登録・サインイン・パスワード再設定のフォームを自動化された不正利用から守るため、Cloudflare Turnstile を利用しています。これらのフォームを使用すると、人による操作かどうかを判定するために、IP アドレス、ブラウザの情報、ページの使われ方などの技術的な情報が、お使いのブラウザから Cloudflare に送られます。また、本サービスのウェブアプリおよび API の配信と保護にも Cloudflare を利用しています。本サービスのウェブサイトおよび API への通信（お使いのブラウザ、連携したアプリケーションおよび外部サービスからのもの）は Cloudflare のネットワークを経由するため、IP アドレスやブラウザの情報などの技術的な情報と、これらの通信で送受信される内容（メッセージ、タスク、ノート、ファイルなど）を Cloudflare が取り扱います。",
        en: "To keep automated abuse off our sign-up, sign-in and password-reset forms, we use Cloudflare Turnstile. When you use one of these forms, Cloudflare receives technical information from your browser, such as your IP address, browser details and how the page is used, to judge whether you are a person. We also use Cloudflare to deliver and protect the Genos web app and API. Requests to the Genos website and API, from your browser, connected apps and integrations, pass through Cloudflare's network, so Cloudflare processes technical information, such as your IP address and browser details, and the content sent and received in those requests (messages, tasks, notes, files and similar).",
    },
    {
        // Huddles (MIP-3534): this wording was approved on 2026-12-24, and the reactions and raised
        // hands on 2026-12-26 (MIP-4006), and who started it and the month's minutes on 2026-12-27
        // (MIP-4083). Do not reword it without a new approval. It is published when huddles are switched on, not before.
        name: "LiveKit",
        ja: "ハドル（チャット内の音声・ビデオ通話）の中継。ハドルに参加すると、音声と、ご自身でオンにした場合のカメラの映像および共有した画面、ならびに送ったリアクションと挙手が、LiveKit のサーバーを経由して他の参加者に届きます。その際、IP アドレス、ブラウザや端末の技術的な情報、参加者と通話を区別するためのランダムな ID も LiveKit に届きます。氏名、メールアドレス、チャットの名前を ID や通話名として送ることはありません。通常は近くのサーバーが使われますが、米国を含む日本国外で処理されることがあります。当サービスはハドルの録音・録画を行いません。誰がいつどのハドルを開始し、また参加したかを当サービスで記録し、90 日後に削除します。また、プランごとの月間上限を適用するため、各利用者が開始したハドルで当月に使われた合計時間を記録します。過去の月の合計は、翌月以降にいずれかのハドルが利用された時点で削除します。",
        en: "Carries huddles (audio and video calls in a chat). When you join a huddle, your voice, and your camera picture and shared screen if you turn them on, and the reactions and raised hands you send, reach the other participants through LiveKit's servers. LiveKit also receives your IP address, technical details of your browser and device, and random IDs that tell participants and calls apart. We do not send your name, your email address or the chat's name as an ID or call name. A server near you is normally used, but the call may be processed outside Japan, including in the United States. We do not record huddles. We keep a record of who started and who joined which huddle and when, and delete it after 90 days. To apply each plan's monthly limit, we also keep the total time used this month in the huddles each person started. The total of a past month is deleted once any huddle is used in a later month.",
    },
];
