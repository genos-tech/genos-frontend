/** What a connected AI app keeps, and who sees it (MIP-4209). */
export const aiFacts = {
    title: "What it keeps, who sees it, how to undo",
    keepsQ: "What does it keep?",
    keepsA: "What the app writes into Genos, such as tasks, comments and notes. Genos does not receive your conversation with the app. The app is asked not to write passwords or keys, but Genos does not check.",
    seesQ: "Who can see it?",
    seesA: "Whoever could see it if you had written it. Everyone who can open a project sees its tasks; only members can open a private project. My Notes are private to you.",
    mixQ: "Can two clients' work mix?",
    mixA: "The app can read everything you can see in the teams you allow, not just one project. If it must never see two clients together, give each client its own team and allow only one.",
    undoQ: "How do I correct, delete or stop it?",
    undoA: "Edit a task or note like any other. Earlier versions are kept for a while, so to erase something use Delete permanently. To stop new writing, go to Settings → Developer → Connected apps, choose Change and untick Make changes. Revoke disconnects the app; what it wrote stays.",
};
