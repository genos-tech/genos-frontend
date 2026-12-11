import { createContext } from "react";

/** False while the nearest `Toggler`'s list is closed and has not been pointed at or focused.
 *  A closed list stays mounted, so its children read this before asking the server for anything. */
export const TogglerWantedContext = createContext(true);
