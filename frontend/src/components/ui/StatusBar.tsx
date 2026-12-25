"use client";
import {useAppStore} from "@/store/useAppStore";
export default function StatusBar(){
  const {connected,news}=useAppStore();
  return <footer className="flex h-7 shrink-0 items-center gap-4 border-t border-border bg-background-secondary px-4 text-xs text-text-secondary">
    <span className={connected?"text-accent-green":"text-accent-orange"}>{connected?"已连接":"正在重连"}</span>
    <span>近30天 · {news.length} 篇报道</span>
    <span className="ml-auto truncate">{Array.from(new Set(news.map(n=>n.source).filter(Boolean))).join(" · ")}</span>
  </footer>;
}
