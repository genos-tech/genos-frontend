import { requestAppNavigate } from "../../../services/appNavigate";
import { FIRST_STEPS_PATH } from "../../../utils/firstSteps";

/** Where "Connect Claude" leads: the first steps of a new person (MIP-4187). */
export const openConnectSteps = () => requestAppNavigate(FIRST_STEPS_PATH);
