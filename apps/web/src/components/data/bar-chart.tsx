"use client";

/** MUI X Charts (Community) bar wrapper; charts are only imported from components/data. */
import { BarChart as MuiBarChart } from "@mui/x-charts/BarChart";
import { formatINR } from "@taggify/shared";
import { useReducedMotion } from "@/hooks/use-media-query";

const axisFmt = (v: number) => (v >= 10000000 ? `${(v / 10000000).toFixed(1)}Cr` : v >= 100000 ? `${(v / 100000).toFixed(1)}L` : v >= 1000 ? `${Math.round(v / 1000)}k` : String(v));

export type BarDatum = { label: string; value: number; secondary?: number };

export function HorizontalBarChart({
  data,
  seriesLabel = "Value",
  secondaryLabel,
  height,
}: {
  data: BarDatum[];
  seriesLabel?: string;
  secondaryLabel?: string;
  height?: number;
}) {
  const reduced = useReducedMotion();
  if (data.length === 0) return null;
  const hasSecondary = secondaryLabel !== undefined && data.some((d) => d.secondary !== undefined);
  return (
    <MuiBarChart
      layout="horizontal"
      height={height ?? Math.max(220, data.length * (hasSecondary ? 44 : 32) + 56)}
      margin={{ left: 4, right: 12, top: 4, bottom: 28 }}
      skipAnimation={reduced}
      hideLegend={!hasSecondary}
      yAxis={[{ scaleType: "band", data: data.map((d) => d.label), width: 120, tickLabelStyle: { fontSize: 12 } }]}
      xAxis={[{ valueFormatter: axisFmt, tickLabelStyle: { fontSize: 11 } }]}
      series={[
        { label: seriesLabel, data: data.map((d) => d.value), color: "var(--brand)", valueFormatter: (v) => formatINR(v ?? 0) },
        ...(hasSecondary ? [{ label: secondaryLabel, data: data.map((d) => d.secondary ?? 0), color: "var(--warning)", valueFormatter: (v: number | null) => formatINR(v ?? 0) }] : []),
      ]}
      borderRadius={4}
      grid={{ vertical: true }}
      sx={chartSx}
    />
  );
}

export const chartSx = {
  fontFamily: "var(--font-sans)",
  "& .MuiChartsAxis-line, & .MuiChartsAxis-tick": { stroke: "var(--border)" },
  "& .MuiChartsAxis-tickLabel": { fill: "var(--muted-foreground)" },
  "& .MuiChartsGrid-line": { stroke: "var(--border)", strokeDasharray: "3 3" },
  "& .MuiChartsLegend-root": { fontSize: 12 },
};
