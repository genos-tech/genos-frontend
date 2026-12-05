import type { ReactNode } from "react";
import { Box } from "@mui/joy";

import { Spinner } from "./Skeleton";

/** Dims an image and puts a spinner over it while its replacement uploads. */
export const ImageUploading = ({ active, children }: { active: boolean; children: ReactNode }) => (
    <Box
        aria-busy={active || undefined}
        sx={{ position: "relative", display: "inline-flex", alignSelf: "center" }}
    >
        <Box sx={{ display: "inline-flex", opacity: active ? 0.4 : 1 }}>{children}</Box>
        {active && (
            <Box
                data-testid="image-uploading"
                sx={{
                    position: "absolute",
                    inset: 0,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    pointerEvents: "none",
                }}
            >
                <Spinner size="sm" />
            </Box>
        )}
    </Box>
);
