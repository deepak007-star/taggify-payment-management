"use client";

import { PieChart } from "@mui/x-charts/PieChart";
import { useReducedMotion } from "@/hooks/use-media-query";
import { chartSx } from "./bar-chart";

export type DonutSlice = { label: string; value: number; color: string };

/** Status donut; the legend is rendered as text by the caller so colour is never the only cue. */
export function DonutChart({ slices, centerLabel, centerSub, height = 220 }: { slices: DonutSlice[]; centerLabel: string; centerSub?: string; height?: number }) {
  const reduced = useReducedMotion();
  const data = slices.filter((s) => s.value > 0).map((s, id) => ({ id, value: s.value, label: s.label, color: s.color }));
  return (
    <div className="relative">
      <PieChart
        height={height}
        margin={{ left: 0, right: 0, top: 8, bottom: 8 }}
        skipAnimation={reduced}
        hideLegend
        series={[{ data, innerRadius: "68%", outerRadius: "100%", paddingAngle: 2, cornerRadius: 6, highlightScope: { fade: "global", highlight: "item" }, valueFormatter: (item) => `${item.value}` }]}
        sx={chartSx}
      />
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-2xl font-semibold tabular">{centerLabel}</span>
        {centerSub && <span className="text-xs text-muted-foreground">{centerSub}</span>}
      </div>
    </div>
  );
}
