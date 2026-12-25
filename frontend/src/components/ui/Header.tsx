"use client";

import Link from "next/link";
import { Newspaper, Shield } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { formatTimestamp } from "@/lib/utils";

export default function Header() {
  const { connected, lastUpdate, news, hotspots } =
    useAppStore();

  return (
    <header className="flex-shrink-0 h-14 bg-background-secondary border-b border-border flex items-center px-4 z-50">
      {/* Brand */}
      <div className="flex items-center gap-3 shrink-0">
        <Shield className="w-5 h-5 text-accent-cyan" />
        <div>
          <div className="text-accent-cyan font-mono text-sm font-semibold tracking-wider glow-text-cyan">
            CNR
          </div>
          <div className="text-text-muted font-mono text-[9px] tracking-widest">
            地区冲突资讯雷达
          </div>
        </div>
      </div>

      {/* Stats strip */}
      <div className="items-center gap-4 flex-1 justify-center hidden lg:flex">
        <Stat label="地区报道" value={news.length} color="text-accent-yellow" suffix="近30天" />
        <Stat label="涉及地点" value={new Set(news.map(n=>n.country).filter(Boolean)).size} color="text-accent-cyan" suffix="近30天" />
        <Stat label="新闻来源" value={new Set(news.map(n=>n.source).filter(Boolean)).size} color="text-accent-blue" suffix="家" />
        <Stat label="冲突热点" value={hotspots.length} color="text-accent-red" suffix="持续关注" />
      </div>

      {/* Connection status */}
      <div className="flex items-center gap-3 shrink-0 justify-end ml-auto">
        {lastUpdate && (
          <span className="hidden sm:inline text-text-muted font-mono text-[10px]">
            更新 {formatTimestamp(lastUpdate)}
          </span>
        )}
        <div className="flex items-center gap-2">
          <span
            className={`status-dot ${
              connected ? "bg-accent-green" : "bg-accent-red"
            }`}
          />
          <span
            className={`font-mono text-[10px] ${
              connected ? "text-accent-green" : "text-accent-red"
            }`}
          >
            {connected ? "在线" : "离线"}
          </span>
        </div>
        <Link href="/library" className="flex items-center gap-1.5 rounded border border-border px-2 py-1.5 text-xs text-accent-cyan hover:bg-accent-cyan/10">
          <Newspaper className="h-4 w-4" />新闻资料库
        </Link>
      </div>
    </header>
  );
}

function Stat({
  label,
  value,
  color,
  suffix,
}: {
  label: string;
  value: number;
  color: string;
  suffix: string;
}) {
  return (
    <div className="flex items-center gap-2 border-l border-border pl-6 first:border-l-0 first:pl-0">
      <div>
        <div className="text-text-muted font-mono text-[9px] tracking-widest">
          {label}
        </div>
        <div className={`${color} font-mono text-lg font-bold leading-none`}>
          {(value ?? 0).toLocaleString()}
        </div>
        <div className="text-text-muted font-mono text-[8px] tracking-wider">
          {suffix}
        </div>
      </div>
    </div>
  );
}
