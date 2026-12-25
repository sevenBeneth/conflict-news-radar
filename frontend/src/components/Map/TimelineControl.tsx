"use client";
import { useState } from "react";
import { Clock, ChevronUp } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";

export default function TimelineControl() {
  const {timelineHours, setTimelineHours} = useAppStore();
  const [open,setOpen] = useState(false);
  const preset = (days:number) => <button key={days} aria-pressed={days*24===timelineHours}
    className="flex-1 rounded border border-border py-1 text-center hover:border-accent-cyan aria-pressed:bg-accent-cyan/10 aria-pressed:text-accent-cyan"
    onClick={e=>{e.stopPropagation(); setTimelineHours(days*24);}}>{days} 天</button>;
  return <div className="panel-glass w-[204px] cursor-pointer rounded-md p-1.5 text-center text-xs text-text-secondary shadow-panel"
    onClick={()=>setOpen(v=>!v)}>
    <button aria-expanded={open} className="relative flex w-full items-center justify-center py-1 text-text-primary">
      <Clock size={14} className="absolute left-2 text-accent-cyan"/>近 {timelineHours/24} 天
      <ChevronUp size={14} className={`absolute right-2 transition-transform ${open?'rotate-180':''}`}/>
    </button>
    <div className="mt-1 flex gap-1">{[1,3,7].map(preset)}</div>
    <div className="map-fold" data-open={open}><div>
      <div className="mt-1 flex gap-1">{[14,30].map(preset)}</div>
      <input className="mt-2 w-full accent-accent-cyan" type="range" min={1} max={30} step={1} aria-label="最近天数"
        value={timelineHours/24} onClick={e=>e.stopPropagation()} onChange={e=>setTimelineHours(Number(e.target.value)*24)} />
    </div></div>
  </div>;
}
