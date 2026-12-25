"use client";
import {useAppStore} from "@/store/useAppStore";
export default function StatsPanel(){
  const {news,conflicts}=useAppStore();
  function chart(field:"country"|"source") {
    const counts=new Map<string,number>();
    for(const n of news){const key=n[field] || "未定位"; counts.set(key,(counts.get(key)||0)+1);}
    return [...counts].sort((a,b)=>b[1]-a[1]).map(([name,n])=><div key={name} className="my-3">
      <div className="flex justify-between"><span>{name}</span><span>{n}</span></div>
      <div className="mt-1 h-1 bg-background"><div className="h-full bg-accent-cyan" style={{width:`${100*n/news.length}%`}}/></div>
    </div>);
  }
  return <div className="h-full overflow-auto p-4 text-xs leading-6 text-text-secondary">
    <h2 className="text-base text-text-primary">近 30 天报道统计</h2>
    <p className="mt-3">{news.length} 篇报道 · {conflicts.length} 条独立冲突记录</p>
    <p>多家媒体报道同一事件时，分别计入报道数。</p>
    <h3 className="mt-5 text-sm text-text-primary">来源</h3>{chart("source")}
    <h3 className="mt-5 text-sm text-text-primary">报道涉及地点</h3>{chart("country")}
  </div>;
}
