"use client";

import { RotateCcw } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";

const SEVERITY_OPTIONS = ["", "critical", "high", "medium", "low"];

/** 严重程度取值的中文显示映射（仅用于显示，数据值与逻辑判定保持英文原值） */
const SEVERITY_ZH: Record<string, string> = {
  critical: "致命",
  high: "高危",
  medium: "中等",
  low: "低危",
};

export default function FilterPanel() {
  const { filters, setFilter, resetFilters, news, conflicts, timelineHours, setTimelineHours } = useAppStore();

  return (
    <div className="h-full overflow-y-auto p-3 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <span className="font-mono text-[9px] text-text-secondary tracking-widest">
          数据筛选
        </span>
        <button
          onClick={() => { resetFilters(); setTimelineHours(720); }}
          className="flex items-center gap-1 text-text-muted hover:text-accent-orange transition-colors font-mono text-xs"
        >
          <RotateCcw className="w-2.5 h-2.5" />
          重置
        </button>
      </div>

      <FilterGroup label="关键词">
        <input type="search" aria-label="搜索报道和事件" value={filters.keyword}
          onChange={e => setFilter("keyword", e.target.value)} placeholder="地区、标题、摘要或来源"
          className="w-full rounded border border-border bg-background px-2 py-2 text-sm focus:border-accent-cyan" />
        <p className="text-xs text-text-secondary">多个词用空格隔开，同时筛选地图和底栏。与资料库共用关键词。</p>
      </FilterGroup>
      {/* Region */}
      <FilterGroup label="地区">
        <select
          value={filters.region}
          onChange={(e) => setFilter("region", e.target.value)}
          className="w-full bg-background-tertiary border border-border rounded px-2 py-1.5 font-mono text-xs text-text-primary focus:outline-none focus:border-accent-blue/50"
        >
          {["", ...Array.from(new Set([...news, ...conflicts].map(row=>row.country).filter((x): x is string => !!x)))].map((r) => (
            <option key={r} value={r} className="bg-background-secondary">
              {r || "全部地区"}
            </option>
          ))}
        </select>
      </FilterGroup>

      {/* Severity */}
      <FilterGroup label="事件严重程度">
        <div className="grid grid-cols-2 gap-1">
          {SEVERITY_OPTIONS.map((s) => (
            <button
              key={s}
              onClick={() => setFilter("severity", s)}
              className={`px-2 py-1 rounded font-mono text-[9px] border transition-colors ${
                filters.severity === s
                  ? "bg-accent-blue/20 border-accent-blue/50 text-accent-cyan"
                  : "border-border text-text-muted hover:border-border-bright hover:text-text-secondary"
              }`}
            >
              {s ? SEVERITY_ZH[s] ?? s : "全部"}
            </button>
          ))}
        </div>
      </FilterGroup>

      <FilterGroup label="报道和事件时间">
        <select aria-label="时间范围" value={timelineHours} onChange={e=>setTimelineHours(Number(e.target.value))} className="w-full rounded border border-border bg-background p-2 text-sm">
          {[1,3,7,14,30].map(days=><option key={days} value={days*24}>近 {days} 天</option>)}
        </select>
      </FilterGroup>
    </div>
  );
}

function FilterGroup({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <label className="font-mono text-xs text-text-muted tracking-widest block">
        {label}
      </label>
      {children}
    </div>
  );
}
