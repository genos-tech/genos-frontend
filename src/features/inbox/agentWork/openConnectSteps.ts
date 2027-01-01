import { requestOpenSettings } from "../../../components/layout/settingsEvents";

/** Where "Connect Claude" leads: Settings, "Connect your AI". MIP-4187 will give a new person
 *  first steps of their own; this is the one place to change then. */
export const openConnectSteps = () => requestOpenSettings("developer");
