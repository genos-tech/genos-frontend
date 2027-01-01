import axios from "axios";

const url = (): string =>
    `${(import.meta.env.VITE_API_BASE_URL as string).replace(/\/$/, "")}/user/signin/providers/`;

/**
 * Whether the server offers Sign in with Apple on the web (MIP-3967). False for a server without
 * the route, or one that cannot be asked: no button then.
 */
export const fetchAppleSignIn = async (): Promise<boolean> => {
    try {
        const res = await axios.get<{ apple?: unknown }>(url(), { timeout: 8000 });
        return res.data?.apple === true;
    } catch {
        return false;
    }
};
