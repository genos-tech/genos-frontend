import { useNavigate } from "react-router-dom";

import { useAuth } from "../../context/authState";
import { clearSignedOutSession } from "../../utils/clearSignedOutSession";

const base_url = import.meta.env.VITE_API_BASE_URL;

/**
 * Sign-out, shared by the desktop sidebar and the mobile account sheet.
 *
 * Extracted so the two entry points can't drift. What is cleared in the browser is
 * `clearSignedOutSession`.
 */
export const useSignOut = () => {
    const { setAccessToken } = useAuth();
    const navigate = useNavigate();

    return async (): Promise<void> => {
        try {
            const response = await fetch(`${base_url}/user/signout/`, {
                method: "POST",
                credentials: "include",
            });

            if (!response.ok) {
                console.error("Logout failed");
                return;
            }

            // After the server has confirmed the sign-out, and never allowed to fail it.
            await clearSignedOutSession();

            setAccessToken(null);
            // The sign-in form, as before: `/` is the home page for signed-out visitors now.
            navigate("/signin");
        } catch (error) {
            console.error("Error logging out:", error);
        }
    };
};
