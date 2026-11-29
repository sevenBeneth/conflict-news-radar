"use client";
import {useEffect,useState} from "react";
type Source={chunkId:string;title:string;text:string;url:string;source:string;publishedAt:string};
export default function Library(){
  const [data,setData]=useState<{version:string;sources:Source[]}|null>(null);
  const [error,setError]=useState("");
  useEffect(()=>{const controller=new AbortController();
    fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL||"http://localhost:4000"}/ai/library`,{signal:controller.signal})
      .then(r=>{if(!r.ok)throw new Error();return r.json();}).then(setData)
      .catch(e=>{if(e.name!=="AbortError")setError("暂时无法读取本地资料。请检查后端连接后刷新，或返回主界面。");});
    return()=>controller.abort();},[]);
  return <main className="mx-auto max-w-4xl p-8 text-text-primary space-y-6">
    <h1 className="text-2xl font-bold">本地新闻资料</h1>
    <p>这里展示已入库的报道摘要，可直接核验原文，不调用模型。资料有时间范围，不代表实时新闻。</p>
    <a href="/" className="underline">返回主界面</a>
    {error&&<p role="alert">{error}</p>}
    {!data&&!error&&<p>正在读取资料…</p>}
    {data&&<p>资料版本：{data.version} · {data.sources.length} 个片段</p>}
    {data?.sources.map(s=><article key={s.chunkId} className="border border-border rounded p-4 space-y-2">
      <h2 className="font-bold">{s.title}</h2><p>{s.source} · {s.publishedAt}</p><p>{s.text}</p>
      {/^https?:\/\//.test(s.url)&&<a href={s.url} target="_blank" rel="noopener noreferrer" className="underline">打开来源原文</a>}
    </article>)}
    {data&&!data.sources.length&&<p>当前知识库为空，请先导入资料。</p>}
  </main>;
}
