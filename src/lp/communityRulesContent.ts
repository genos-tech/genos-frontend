/**
 * The words of the Community Rules (`/community-rules`), and nothing else (MIP-3634).
 *
 * The Japanese is the text the lawyer read, word for word; the English follows it. The rules are part
 * of the terms (Article 1) and explain Article 4 in plain words, so a change here is a change of the
 * terms: it needs the same approval and notice. `CommunityRulesPage.tsx` only lays this out.
 */
import { IN_FORCE_ON_EN, IN_FORCE_ON_JA } from "./reportTextsDates";

export type CommunityRulesText = {
    title: string;
    /** From when they count. */
    inForce: string;
    intro: string;
    dontHeading: string;
    dont: string[];
    ai: string;
    /** A bold start and what follows it. `{email}` is the support address. */
    after: { start: string; text: string }[];
};

export const COMMUNITY_RULES_JA: CommunityRulesText = {
    title: "コミュニティルール",
    inForce: `このルールは、${IN_FORCE_ON_JA}から適用します。`,
    intro: "Genos は、一緒に仕事を進めるための場所です。このルールは、ここで書くもの、送るもの、共有するもののすべてに適用されます。",
    dontHeading: "しないでください",
    dont: [
        "嫌がらせやいじめ。",
        "脅すこと、暴力を呼びかけること。",
        "出自、宗教、障害、性別、ジェンダー、性的指向など、その人の属性を理由に攻撃すること。",
        "性的なコンテンツの共有。本人の同意がない性的な画像は、AI で作ったものも含め、決して共有しないでください。18 歳未満の人に関する性的なものは、どのようなものでも決して共有しないでください。",
        "自宅の住所、健康に関する情報、私的な写真など、他の人の私的な情報を、正当な権利なく共有すること。",
        "スパム、詐欺、危険なファイルを送ること、他の人になりすますこと。",
        "うそだと知りながら通報すること。",
    ],
    ai: "Genos の AI アシスタントで作るものにも、同じルールが適用されます。",
    after: [
        {
            start: "問題を見つけたら。",
            text: "メッセージ、コメント、ノートのメニューを開き、「通報する」を選んでください。チームのオーナーと編集者が確認します。24 時間以内に対応がない場合、オーナーや編集者に関する通報の場合、脅迫、属性を理由にした攻撃（ヘイト）や性的なコンテンツに関する通報の場合、またはあなたが Genos サポートを選んだ場合は、Genos サポートが確認します。あなたが通報したことを、相手には知らせません。相手のプロフィールから、その人をブロックすることもできます。ブロックしたことも、相手には知らせません。",
        },
        {
            start: "その後の対応。",
            text: "コンテンツが削除されることがあります。その人がチームから外されることがあります。重大な場合は、アカウントを閉鎖します。",
        },
        {
            start: "判断に納得できないとき、アカウントをお持ちでないとき。",
            text: "{email} までメールでご連絡ください。",
        },
        {
            start: "今まさに誰かに危険が迫っているとき。",
            text: "まず、お住まいの地域の緊急通報番号に連絡してください。",
        },
    ],
};

export const COMMUNITY_RULES_EN: CommunityRulesText = {
    title: "Community Rules",
    inForce: `These rules apply from ${IN_FORCE_ON_EN}.`,
    intro: "Genos is a place to work together. These rules are for everything you write, send or share here.",
    dontHeading: "Please don't",
    dont: [
        "Harass or bully anyone.",
        "Threaten anyone, or call for violence.",
        "Attack people for who they are, such as their origin, religion, disability, sex, gender or sexual orientation.",
        "Share sexual content. Never share sexual pictures of a person without their consent, also when they are made with AI. Never share anything sexual about a person under 18.",
        "Share someone's private information without a right to, such as a home address, health details or a private picture.",
        "Send spam, scams or dangerous files, or pretend to be someone else.",
        "Send a report you know is false.",
    ],
    ai: "The same rules count for what you make with the Genos AI assistant.",
    after: [
        {
            start: "If you see something.",
            text: "Open the menu of the message, comment or note and choose “Report”. Your team's owner and editors look at it. Genos support looks at it when they have not answered within 24 hours, when it is about an owner or editor, when it is about threats, attacks on a person for who they are (hate) or sexual content, or when you choose Genos support. We don't tell the person that you reported them. You can also block a person from their profile. We don't tell them that either.",
        },
        {
            start: "What can happen.",
            text: "The content can be deleted. The person can be removed from the team. In serious cases we close the account.",
        },
        {
            start: "You disagree with a decision, or you have no account.",
            text: "Write to {email}.",
        },
        {
            start: "Someone is in danger right now.",
            text: "Call your local emergency number first.",
        },
    ],
};
