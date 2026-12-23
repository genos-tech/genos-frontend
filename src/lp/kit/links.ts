/** Where the marketing pages send people. One place, so a moved form or a new
 *  address changes once. */
export const APP_URL = "https://genosai.dev";
/** Where "Try the demo" goes: the sign-in form, which holds the demo button. `/` is the home page for a
 *  signed-out visitor now (MIP-1747), so a demo link to `/` would loop back to the page it is on (MIP-1774). */
export const DEMO_URL = `${APP_URL}/signin`;
export const SIGNUP_URL = "https://genosai.dev/signup";
export const CONTACT_EMAIL = "genos.support@genosai.dev";
export const FEEDBACK_FORM_URL =
    "https://docs.google.com/forms/d/e/1FAIpQLSeOlcGhTldzM8mhLkKU3h9hw0eKetSPnV9FQ8z4NhJ6Qi3ziw/viewform?usp=publish-editor";
export const FOUNDER_URL = "https://www.linkedin.com/in/kentaro-kamiya-jp/";
/** Genos's own accounts (MIP-1267). `index.html` lists the same two as the Organization's `sameAs`. */
export const X_URL = "https://x.com/genosaidev";
export const LINKEDIN_URL = "https://www.linkedin.com/company/genosaidev/";
