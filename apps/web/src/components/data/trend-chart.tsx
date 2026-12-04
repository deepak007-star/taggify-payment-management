"use client";

import { LineChart } from "@mui/x-charts/LineChart";
import { formatINR, type MonthlyTrendRow } from "@taggify/shared";
import { useReducedMotion } from "@/hooks/use-media-query";
import { chartSx } from "./bar-chart";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(2, 4)}`;
const axisFmt = (v: number) => (v >= 10000000 ? `${(v / 10000000).toFixed(1)}Cr` : v >= 100000 ? `${(v / 100000).toFixed(1)}L` : v >= 1000 ? `${Math.round(v / 1000)}k` : String(v));

/** Booked (campaign value by campaign date) vs received (payments by payment date), month by month. */
export function TrendChart({ data, height = 260 }: { data: MonthlyTrendRow[]; height?: number }) {
  const reduced = useReducedMotion();
  return (
    <LineChart
      height={height}
      margin={{ left: 4, right: 12, top: 12, bottom: 4 }}
      skipAnimation={reduced}
      xAxis={[{ scaleType: "point", data: data.map((d) => monthLabel(d.month)), tickLabelStyle: { fontSize: 11 } }]}
      yAxis={[{ valueFormatter: axisFmt, tickLabelStyle: { fontSize: 11 }, width: 44 }]}
      series={[
        { label: "Booked", data: data.map((d) => Number(d.booked)), color: "var(--muted-foreground)", area: true, curve: "monotoneX", showMark: false, valueFormatter: (v) => formatINR(v ?? 0) },
        { label: "Received", data: data.map((d) => Number(d.received)), color: "var(--brand)", area: true, curve: "monotoneX", showMark: false, valueFormatter: (v) => formatINR(v ?? 0) },
      ]}
      grid={{ horizontal: true }}
      sx={{ ...chartSx, "& .MuiAreaElement-root": { fillOpacity: 0.12 }, "& .MuiLineElement-root": { strokeWidth: 2 } }}
    />
  );
}
