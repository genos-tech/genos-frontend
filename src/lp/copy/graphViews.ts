import type { Lang } from "../lpLang";

/** The task graph block of /features-guide. The view names are the app's own (`tasks.diagram`). */
type GraphView = "lineMap" | "runway" | "workload" | "graph";

export const GRAPH_VIEWS_COPY: Record<
    Lang,
    {
        kicker: string;
        title: string;
        views: Record<GraphView, { label: string; line: string }>;
        link: string;
    }
> = {
    en: {
        kicker: "Task graph",
        title: "One plan, four views",
        views: {
            lineMap: { label: "Line map", line: "See what one date moves." },
            runway: { label: "Runway", line: "What can slip, and what can't." },
            workload: { label: "Workload", line: "See who carries what." },
            graph: { label: "Graph", line: "See what waits on what." },
        },
        link: "How the task graph works",
    },
    ja: {
        kicker: "タスクグラフ",
        title: "ひとつの計画を、4つのビューで",
        views: {
            lineMap: { label: "ラインマップ", line: "締切を1つ動かすと、何が変わるか。" },
            runway: { label: "ランウェイ", line: "遅れてもよいタスクと、遅らせられないタスク。" },
            workload: { label: "作業量", line: "誰が、何を持っているか。" },
            graph: { label: "グラフ", line: "どのタスクが、何を待っているか。" },
        },
        link: "タスクグラフの使い方",
    },
};
