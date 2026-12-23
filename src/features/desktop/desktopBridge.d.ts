import type { SignInAnswer, SignInQuestion } from "./appSignIn";
import type { CaptureAnswer, CaptureRequest } from "./saveCapture";

declare global {
    interface Window {
        /**
         * Set by the Genos desktop app only; a browser never has it. An app older than a function
         * does not have that one.
         */
        genosDesktop?: {
            onCapture(handler: (request: CaptureRequest) => Promise<CaptureAnswer>): () => void;
            onSignIn?(handler: (question: SignInQuestion) => Promise<SignInAnswer>): () => void;
            connectAccount?(
                provider: "google" | "github",
                request: (params: Record<string, string>) => Promise<string | null>
            ): Promise<"opened" | "unavailable" | "failed">;
            /** The number on the app's Dock icon. */
            setUnread?(count: number): void;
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
