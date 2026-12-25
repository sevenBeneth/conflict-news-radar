"use client";
import {useEffect} from "react";
import {combatReport, matchesRecord} from '@/lib/reportFilter';
import {useMap} from "react-leaflet";
import L from "leaflet";
import {useAppStore} from "@/store/useAppStore";
import type {NewsEvent,ConflictEvent} from "@/types";
import {bindHoverPopup} from "./markerHover";

type Item = {time:number; record:NewsEvent|ConflictEvent};
function add(parent:HTMLElement,tag:string,text:string){
  const child=document.createElement(tag);
  child.textContent=text;
  parent.append(child);
  return child;
}
function details(items:Item[]){
  const root=document.createElement('div');
  root.className='place-history';
  const first=items[0].record;
  add(root,'strong',`${first.country || '报道地点'} · ${items.length} 条${items.length>1?' · 最新在前':''}`);
  const list=add(root,'section','');
  list.tabIndex=0;
  L.DomEvent.disableScrollPropagation(list);
  L.DomEvent.disableClickPropagation(list);
  for (const {record:r,time} of items){
    const card=add(list,'article','');
    const news='headline' in r;
    const date=new Date(time).toLocaleDateString('zh-CN');
    add(card,'small',`${date} · ${news?(combatReport(r)?'交战相关报道':'报道'):'独立冲突事件'} · ${r.source || '未注明媒体'}`);
    add(card,'h3',news?r.headline:`${r.location || r.country} · ${r.event_type} · ${r.severity}`);
    add(card,'p',(news?r.summary:r.description) || '');
    if(!news && r.fatalities) add(card,'span',`死亡人数 ${r.fatalities}`);
    if(news && r.url && /^https?:\/\//i.test(r.url)){
      const link=add(card,'a','查看原文 ↗') as HTMLAnchorElement;
      link.href=r.url; link.target='_blank'; link.rel='noopener noreferrer';
    }
  }
  return root;
}
export default function NewsLayer(){
  const map=useMap();
  const {news,conflicts,filters,layers,timelineHours}=useAppStore();
  useEffect(()=>{
    const group=L.layerGroup().addTo(map);
    const places=new Map<string,Item[]>();
    const now=Date.now();
    const records=[...(layers.news ? news : layers.conflicts ? news.filter(combatReport) : []),...(layers.conflicts?conflicts:[])];
    for(const r of records){
      if(r.latitude==null||r.longitude==null||!matchesRecord(r,filters,timelineHours,now))continue;
      const time=Date.parse(('headline' in r?r.published_at:r.event_date)||r.timestamp);
      const key=`${r.latitude.toFixed(4)},${r.longitude.toFixed(4)}`;
      const rows=places.get(key)||[];
      rows.push({time,record:r});places.set(key,rows);
    }
    for(const rows of places.values()){
      rows.sort((a,b)=>b.time-a.time);
      const r=rows[0].record;
      const conflict=rows.some(x=>'severity' in x.record);
      const combat=layers.conflicts && rows.some(x=>'headline' in x.record && combatReport(x.record));
      const label=conflict?'冲突':layers.news?'新闻':'报道';
      const badge=conflict||combat?'<span class="combat-badge">▲</span>':'';
      const icon=L.divIcon({className:'',iconSize:[56,20],iconAnchor:[28,10],html:`<div class="place-count ${conflict?'has-conflict':''}">${badge}${label} ${rows.length}</div>`});
      const marker=L.marker([r.latitude!,r.longitude!],{icon,title:`${r.country || label} · ${rows.length} 条${conflict?" · 含独立冲突事件":combat?" · 含交战相关报道":""}`});
      bindHoverPopup(marker,details(rows));
      marker.addTo(group);
    }
    return ()=>{group.remove()};
  },[map,news,conflicts,filters,layers,timelineHours]);
  return null;
}
