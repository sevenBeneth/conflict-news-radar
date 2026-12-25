"use client";

import { useCallback, useRef, type ElementType } from "react";
import { ChevronLeft, ChevronRight, MessageSquare, SlidersHorizontal, BarChart2 } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import type { PanelTab } from "@/types";
import { cn } from "@/lib/utils";
import ResizeHandle from "@/components/ui/ResizeHandle";
import AIChat from "./AIChat";
import FilterPanel from "./FilterPanel";
import StatsPanel from "./StatsPanel";

const TABS: { id: PanelTab; label: string; icon: ElementType }[] = [
  { id: "ai", label: "AI", icon: MessageSquare },
  { id: "filter", label: "筛选", icon: SlidersHorizontal },
  { id: "stats", label: "统计", icon: BarChart2 },
];

/** 折叠后的宽度（仅剩切换按钮的竖条） */
const COLLAPSED_W = 52;

export default function RightPanel() {
  const {
    activePanel,
    setActivePanel,
    rightPanelOpen: open,
    setRightPanelOpen: setOpen,
    rightPanelWidth,
    setRightPanelWidth,
  } = useAppStore();

  /**
   * 拖动起点宽度。
   *
   * 用 ref 记录 pointerdown 那一刻的宽度，配合手柄给的回调计算绝对宽度
   * （而不是每次 move 都做增量累加）。这样即使某次 pointermove 事件丢失，
   * 也不会产生累积误差导致面板"越拖越偏"。
   */
  const startWidthRef = useRef(rightPanelWidth);

  const handleDragStart = useCallback(() => {
    startWidthRef.current = rightPanelWidth;
  }, [rightPanelWidth]);

  /**
   * 手柄在面板**左边缘**：向左拖（delta 为负）应使面板变宽，
   * 因此新宽度 = 起点宽度 - 位移。
   */
  const handleDrag = useCallback(
    (delta: number) => {
      setRightPanelWidth(startWidthRef.current - delta);
    },
    [setRightPanelWidth]
  );

  /** 键盘微调：右方向键加宽，左方向键变窄（与手柄方向语义一致） */
  const handleNudge = useCallback(
    (delta: number) => {
      setRightPanelWidth(rightPanelWidth + delta);
    },
    [rightPanelWidth, setRightPanelWidth]
  );

  return (
    <aside className="relative z-10 flex shrink-0 border-l border-border bg-background-secondary"
      style={{ width: open ? rightPanelWidth + COLLAPSED_W : COLLAPSED_W, maxWidth: "90vw" }}>
      {open && <ResizeHandle orientation="vertical" label="右侧面板宽度" onDragStart={handleDragStart}
        onDrag={handleDrag} onNudge={handleNudge} />}
      <div id="radar-panel" hidden={!open} className="min-w-0 flex-1 overflow-y-auto">
        <div className="h-full min-h-[420px]" hidden={activePanel !== "ai"}><AIChat /></div>
        {activePanel === "filter" && <FilterPanel />}
        {activePanel === "stats" && <StatsPanel />}
      </div>
      <nav aria-label="地图工具" className="flex w-[52px] shrink-0 flex-col items-center gap-2 overflow-y-auto border-l border-border py-2">
        <button aria-expanded={open} aria-controls="radar-panel" aria-label={open ? "收起侧栏" : "展开侧栏"}
          onClick={() => setOpen(!open)} className="flex h-9 w-10 shrink-0 items-center justify-center rounded border border-accent-cyan/40 bg-accent-cyan/10 text-accent-cyan hover:bg-accent-cyan/20">
          {open ? <ChevronRight size={20}/> : <ChevronLeft size={20}/>}
        </button>
        {TABS.map(({id,label,icon:Icon}) => <button key={id} aria-pressed={open && activePanel === id}
          onClick={() => { setActivePanel(id); setOpen(!open || id !== activePanel); }}
          className={cn("flex w-full flex-col items-center gap-1.5 border-l-2 py-3 text-xs transition-colors",
            open && activePanel === id ? "border-accent-cyan bg-accent-cyan/10 text-accent-cyan" : "border-transparent text-text-secondary hover:bg-background-panel hover:text-text-primary")}>
          <Icon size={17}/>{label}
        </button>)}
      </nav>
    </aside>
  );
}
