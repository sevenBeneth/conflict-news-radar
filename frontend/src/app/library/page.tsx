"use client";
import { useAppStore } from "@/store/useAppStore";
import { matchesKeywords } from "@/lib/reportFilter";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, Search } from "lucide-react";

type Source = { chunkId: string; title: string; text: string; url: string; source: string; publishedAt: string };
type LibraryData = { version: string; documents: number; sources: Source[] };

export default function Library() {
  const [data, setData] = useState<LibraryData | null>(null);
  const [error, setError] = useState(false);
  const query = useAppStore(s => s.filters.keyword);
  const setFilter = useAppStore(s => s.setFilter);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  function setQuery(value: string) {
    setFilter("keyword", value);
    setPage(1);
  }
  useEffect(() => {
    const controller = new AbortController();
    fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:4000"}/ai/library`, { signal: controller.signal, cache: "no-store" })
      .then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(setData).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, []);
  const articles = new Map<string, Source>();
  for (const row of data?.sources ?? []) {
    const key = row.url || row.chunkId;
    const previous = articles.get(key);
    if (previous) previous.text += " " + row.text;
    else articles.set(key, { ...row });
  }
  const matches = Array.from(articles.values()).filter(s => matchesKeywords(query, s.title, s.text, s.source))
    .sort((a,b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  const pages = Math.max(1, Math.ceil(matches.length / size));
  const start = (page - 1) * size;
  return <main className="library-enter h-[100dvh] overflow-y-auto bg-background text-text-primary">
    <div className="mx-auto flex h-full min-h-[440px] max-w-4xl flex-col px-5 sm:px-10">
      <nav className="flex items-center justify-between border-b border-border py-3 text-sm text-accent-cyan">
        <Link href="/" className="hover:underline">← 返回雷达地图</Link>
        <span className="text-text-secondary">地区冲突资讯雷达 / 新闻资料库</span>
      </nav>
      <h1 className="mt-4 text-2xl font-semibold tracking-wide">新闻资料库</h1>
      <p className="mt-2 text-sm leading-6 text-text-secondary">资料库收录近六个月的报道，地图显示近 30 天。两处共用关键词，多个词用空格隔开。</p>
      {error && <p role="alert" className="mt-6">无法读取资料，请检查后端连接。<button className="ml-3 text-accent-cyan" onClick={() => location.reload()}>重试</button></p>}
      {!data && !error && <p role="status" className="mt-6">正在读取资料…</p>}
      {data && <>
        <label className="mt-3 flex items-center gap-3 rounded-md border border-border bg-background-panel px-4 py-3 focus-within:border-accent-cyan">
          <Search size={17} className="text-accent-cyan" />
          <input type="search" aria-label="搜索本地新闻" placeholder="搜索地区、报道标题、摘要或来源" value={query} onChange={e => setQuery(e.target.value)} className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
        </label>
        <div className="flex flex-wrap justify-between gap-2 border-b border-border py-4 text-xs text-text-secondary">
          <span aria-live="polite">共 {articles.size} 篇 · 匹配 {matches.length} 篇{matches.length > 0 && ` · 当前 ${start + 1}–${Math.min(start + size, matches.length)}`}</span>{query && <button className="text-accent-cyan" onClick={() => setQuery("")}>清除关键词 ×</button>}
        </div>
        <section key={`${page}:${size}:${query}`} tabIndex={0} aria-label="新闻列表" className="library-list min-h-0 flex-1 overflow-y-scroll overscroll-contain pr-4">
        {!data.sources.length ? <p className="py-8">资料库为空，请先导入新闻摘要。</p> : !matches.length && <p className="py-8">没有匹配的报道。<button className="ml-3 text-accent-cyan" onClick={() => setQuery("")}>清空搜索</button></p>}
        {matches.slice(start, start + size).map(s => <article key={s.chunkId} className="border-b border-border py-6">
          <div className="flex flex-wrap items-center gap-3 text-xs text-text-secondary"><span className="text-accent-cyan">{s.source}</span><time dateTime={s.publishedAt}>{new Date(s.publishedAt).toLocaleString("zh-CN", { hour12: false })}</time></div>
          <h2 className="my-2 text-lg font-semibold leading-7">{s.title}</h2>
          <p className="break-words text-sm leading-7 text-text-secondary">{s.text.startsWith(s.title) ? s.text.slice(s.title.length).replace(/^[。\s]+/, "") : s.text}</p>
          {/^https?:\/\//.test(s.url) && <a href={s.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm text-accent-cyan hover:underline">查看原文 <ArrowUpRight size={15} /></a>}
        </article>)}
        </section>
        <nav aria-label="新闻分页" className="library-pager flex flex-wrap items-center justify-center gap-2 border-t border-border py-3 text-xs sm:gap-4">
          <select aria-label="每页篇数" value={size} onChange={e => { setSize(Number(e.target.value)); setPage(1); }}>
            {[10,20,50].map(n => <option key={n} value={n}>每页 {n} 篇</option>)}
          </select>
          <button disabled={page <= 1} onClick={() => setPage(page - 1)}>上一页</button>
          <select aria-label="跳转页码" value={page} onChange={e => setPage(Number(e.target.value))}>
            {Array.from({length: pages}, (_, i) => <option key={i} value={i+1}>{i+1} / {pages}</option>)}
          </select>
          <button disabled={page >= pages} onClick={() => setPage(page + 1)}>下一页</button>
        </nav>
      </>}
    </div>
  </main>;
}
