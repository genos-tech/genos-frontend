import { ReactNode } from "react";

import { useInFlight } from "../../../services/pending/inFlightStore";
import { Spinner } from "../feedback/Skeleton";

/** `children` (a file's icon), or a spinner while the file at `url` is being fetched (MIP-4239). */
export const DownloadingIcon = ({ url, children }: { url: string; children: ReactNode }) =>
    useInFlight(`download:${url}`) ? <Spinner /> : <>{children}</>;
