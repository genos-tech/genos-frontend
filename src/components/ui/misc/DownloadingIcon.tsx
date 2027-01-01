import { ReactNode } from "react";
import { CircularProgress } from "@mui/joy";

import { useInFlight } from "../../../services/pending/inFlightStore";

/** `children` (a file's icon), or a spinner while the file at `url` is being fetched (MIP-4239). */
export const DownloadingIcon = ({ url, children }: { url: string; children: ReactNode }) =>
    useInFlight(`download:${url}`) ? <CircularProgress size="sm" /> : <>{children}</>;
