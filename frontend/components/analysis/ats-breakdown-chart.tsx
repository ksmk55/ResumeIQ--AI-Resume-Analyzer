"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ScoreBreakdownItem } from "@/types";

const SHORT_LABELS: Record<ScoreBreakdownItem["category"], string> = {
  structure: "Structure",
  completeness: "Complete",
  keywords: "Keywords",
  skills: "Skills",
  experience: "Experience",
  education: "Education",
  formatting: "Formatting",
  readability: "Clarity",
};

export function AtsBreakdownChart({ items }: { items: ScoreBreakdownItem[] }) {
  const chartData = items.map((item) => ({
    name: SHORT_LABELS[item.category] ?? item.label,
    fullLabel: item.label,
    percentage: Math.round((item.score / item.maxScore) * 100),
    raw: `${item.score}/${item.maxScore}`,
  }));

  return (
    <div className="h-[260px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart data={chartData} margin={{ top: 10, right: 12, left: -12, bottom: 12 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis
            dataKey="name"
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            axisLine={{ stroke: "var(--border)" }}
            tickLine={false}
            interval={0}
            angle={-25}
            textAnchor="end"
            height={52}
          />
          <YAxis
            width={36}
            domain={[0, 100]}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            axisLine={{ stroke: "var(--border)" }}
            tickLine={false}
          />
          <Tooltip
            formatter={(value) => [`${value}%`, "Category Score"]}
            contentStyle={{
              backgroundColor: "var(--card)",
              borderColor: "var(--border)",
              borderRadius: "12px",
              color: "var(--foreground)",
              fontSize: "12px",
            }}
          />
          <Bar dataKey="percentage" fill="#3b82f6" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
