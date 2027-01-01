import type { SignInAnswer, SignInQuestion } from "./appSignIn";
import type { CaptureAnswer, CaptureRequest } from "./saveCapture";

declare global {
    interface Window {
        /**
         * Set by the Genos desktop app only; a browser never has it. An app older than a function
         * does not have that one.
         */
        genosDesktop?: {
            /** Whether a passkey request of the page gets a sheet. Only a signed Mac app has one. */
            passkeys?: boolean;
            onCapture(handler: (request: CaptureRequest) => Promise<CaptureAnswer>): () => void;
            onSignIn?(handler: (question: SignInQuestion) => Promise<SignInAnswer>): () => void;
            connectAccount?(
                provider: "google" | "github",
                request: (params: Record<string, string>) => Promise<string | null>
            ): Promise<"opened" | "unavailable" | "failed">;
            /** The number on the app's Dock icon. */
            setUnread?(count: number): void;
            /**
             * Says how to open a path of the workspace (a link from another program) without
             * loading the app again. The handler answers false when the app should load it.
             */
            onOpen?(handler: (path: string) => boolean): () => void;
            /** Brings the app's window forward. */
            showWindow?(): void;
            /**
             * Raises a notification with the sound the person chose in the app (`tag` as in a
             * browser). An app without it leaves that to the page.
             */
            notify?(
                notification: { title: string; body?: string; icon?: string; tag?: string },
                onClick?: () => void
            ): void;
        };
    }
}
