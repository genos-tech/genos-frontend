import { useAppleSignIn } from "../hooks/useAppleSignIn";
import { AppleSignInButton, type AppleSignInButtonProps } from "./AppleSignInButton";

/**
 * The Apple button while the server offers it. Loaded apart from the page: its logo and code are
 * for few people, and the first load of the app has no room for them.
 */
export const AppleSignIn = (props: AppleSignInButtonProps) =>
    useAppleSignIn() ? <AppleSignInButton {...props} /> : null;
