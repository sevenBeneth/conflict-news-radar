"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import axios from "axios";
import {Bot,Send,NotebookPen,ChevronLeft,Search,SlidersHorizontal,Save,BookOpen} from "lucide-react";
type Source={citationId:string;title:string;text:string;url:string;source:string};
type Task={id:string;input:{query:string;context?:{region?:string;from?:string;to?:string}};state:string;createdAt:string;updatedAt:string;error?:{code:string;message:string};result?:{response:string;status:string;follow_up:string;sources:Source[];citations:string[]};saved?:{text:string;savedAt:string;humanEdited:boolean}};
const active=(t:Task)=>t.state==="queued"||t.state==="running";
const statuses:Record<string,string>={queued:"等待处理",running:"处理中",succeeded:"已完成",failed:"失败",cancelled:"已取消"};
const answers:Record<string,string>={answered:"请结合来源核验后使用",insufficient_evidence:"资料不足，请调整条件或人工查阅",needs_clarification:"需要补充信息",out_of_scope:"超出新闻问答范围"};
const base=process.env.NEXT_PUBLIC_BACKEND_URL||"http://localhost:4000";
const field="w-full rounded border border-border bg-background-tertiary p-2 text-xs text-text-primary";
export default function NewsTasks(){
  const [token,setToken]=useState("");const [tasks,setTasks]=useState<Task[]>([]);
  const [query,setQuery]=useState("");const [region,setRegion]=useState("");const [from,setFrom]=useState("");const [to,setTo]=useState("");
  const [error,setError]=useState("");const [sending,setSending]=useState(false);
  const lock=useRef(false);const retryRequest=useRef<{id:string;query:string;context:any}|null>(null);
  const [drafts,setDrafts]=useState<Record<string,string>>({});
  const [busy,setBusy]=useState<Record<string,boolean>>({});
  const [view,setView]=useState<"ask"|"notes">("ask");
  const [selected,setSelected]=useState("");
  const [search,setSearch]=useState("");
  const [editing,setEditing]=useState(false);
  const [showFilters,setShowFilters]=useState(false);
  const feed=useRef<HTMLDivElement>(null);
  const syncVersion=useRef(0);
  useEffect(()=>{
    try{
      const key="cnr-news-client-v1";let value=localStorage.getItem(key);
      if(!value||!/^[0-9a-f]{64}$/.test(value)){value=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,"0")).join("");localStorage.setItem(key,value);}
      setToken(value);
    }catch{setError("浏览器未允许本地存储，无法保存任务访问标识。请允许后刷新。");}
  },[]);
  useEffect(()=>{
    if(!token)return;let stopped=false;let timer:ReturnType<typeof setTimeout>;
    const controller=new AbortController();
    async function poll(){
      const version=syncVersion.current;
      try{
        const {data}=await axios.get<{tasks:Task[]}>(`${base}/ai/tasks`,{headers:{"X-Client-Token":token},signal:controller.signal,timeout:10000});
        if(!stopped&&version===syncVersion.current)setTasks(data.tasks);
      }catch(e){if(!stopped&&!axios.isCancel(e))setError("暂时无法同步任务，请检查连接；恢复后会自动刷新，原任务不会重复提交。");}
      finally{if(!stopped)timer=setTimeout(poll,2000);}
    }
    void poll();return()=>{stopped=true;controller.abort();clearTimeout(timer);};
  },[token]);
  const merge=(task:Task)=>{syncVersion.current++;setTasks(old=>[task,...old.filter(t=>t.id!==task.id)].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)));};
  async function submit(){
    if(lock.current||!token||!query.trim()||(from&&to&&from>to))return;
    lock.current=true;setSending(true);setError("");
    const input={query:query.trim(),context:{region,from:from?new Date(`${from}T00:00:00`).toISOString():"",to:to?new Date(`${to}T23:59:59.999`).toISOString():""}};
    const last=retryRequest.current;
    const body=last&&last.query===input.query&&JSON.stringify(last.context)===JSON.stringify(input.context)?last:{id:crypto.randomUUID(),...input};
    retryRequest.current=body;
    try{
      const {data}=await axios.post<Task>(`${base}/ai/tasks`,body,{headers:{"X-Client-Token":token},timeout:10000});
      merge(data);feed.current?.scrollTo(0,0);retryRequest.current=null;setQuery("");
    }catch(e){setError(axios.isAxiosError(e)?e.response?.data?.error||"提交结果尚未确认，请稍后再次发送同一问题，系统会核对原任务。":"提交失败，请重试。");}
    finally{lock.current=false;setSending(false);}
  }
  async function action(t:Task,verb:"cancel"|"save"|"delete"){
    if(busy[t.id])return;setBusy(old=>({...old,[t.id]:true}));setError("");
    try{
      const {data}=await axios.post<Task>(`${base}/ai/tasks/${t.id}/${verb}`,verb==="save"?{text:drafts[t.id]??t.saved?.text??t.result?.response}:{},{headers:{"X-Client-Token":token},timeout:10000});
      syncVersion.current++;
      if(verb==="delete"){setTasks(old=>old.filter(x=>x.id!==t.id));setDrafts(old=>{const next={...old};delete next[t.id];return next;});}
      else {
        merge(data);
        if(verb==="save") {
          setDrafts(old=>{const next={...old};delete next[t.id];return next;});
          setEditing(false);
        }
      }
    }catch(e){setError(axios.isAxiosError(e)?e.response?.data?.error||"操作结果尚未确认，请等待任务同步后核对，再执行操作。":"操作失败，请重试。");}
    finally{setBusy(old=>({...old,[t.id]:false}));}
  }
  const textFor=(t:Task)=>drafts[t.id]??t.saved?.text??t.result?.response??"";
  const dirty=(t:Task)=>drafts[t.id]!==undefined && drafts[t.id]!==t.saved?.text;
  const notes=tasks.filter(t=>t.saved || dirty(t)).sort((a,b)=>(b.saved?.savedAt??b.createdAt).localeCompare(a.saved?.savedAt??a.createdAt));
  const filtered=notes.filter(t=>[t.input.query,textFor(t)].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  const current=tasks.find(t=>t.id===selected);
  function openNote(t:Task){
    setSelected(t.id);setView("notes");setEditing(!t.saved || dirty(t));
    if(!t.saved && drafts[t.id]===undefined) setDrafts(old=>({...old,[t.id]:textFor(t)}));
  }
  const stamp=(t:Task)=>new Date(t.saved?.savedAt??t.createdAt).toLocaleString("zh-CN",{month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false});
  return <section className="flex h-full min-h-0 flex-col text-text-primary">
    <nav aria-label="新闻工作区" className="grid shrink-0 grid-cols-2 border-b border-border text-sm font-medium">
      <button aria-pressed={view==="ask"} onClick={()=>setView("ask")} className="workspace-tab"><Bot size={16}/>新闻问答</button>
      <button aria-pressed={view==="notes"} onClick={()=>setView("notes")} className="workspace-tab"><NotebookPen size={15}/>笔记<span className="font-mono text-xs">{notes.length}</span></button>
    </nav>
    {error&&<p role="alert" className="px-3 py-2 text-xs text-amber-400">{error}</p>}
    {view==="notes" && (current ? <div className="flex min-h-0 flex-1 flex-col px-3">
      <div className="flex shrink-0 items-center justify-between py-3 text-xs">
        <button className="flex items-center text-accent-cyan" onClick={()=>setSelected("")}><ChevronLeft size={15}/>全部笔记</button>
        <span className={dirty(current)?"text-amber-400":"text-text-secondary"}>{dirty(current)?"未保存":"已保存 · "+stamp(current)}</span>
      </div>
      <h3 className="mb-3 line-clamp-2 shrink-0 break-words text-sm font-semibold leading-6" title={current.input.query}>{current.input.query}</h3>
      {editing ? <textarea key={current.id} aria-label={`笔记 ${current.input.query}`} readOnly={busy[current.id]} maxLength={10000}
        className="library-list min-h-0 w-full flex-1 resize-none rounded-md border border-border bg-background-panel p-3 text-sm leading-7 outline-none focus:border-accent-cyan/60"
        value={textFor(current)} onChange={e=>{const value=e.target.value;setDrafts(old=>({...old,[current.id]:value}));}}/>
        : <div key={current.id} tabIndex={0} className="library-list min-h-0 flex-1 overflow-y-auto border-t border-border py-3 pr-2 text-sm leading-7">
          <p className="whitespace-pre-wrap break-words">{textFor(current)}</p>
          {!!current.result?.sources.length && <details className="mt-5 border-t border-border pt-2 text-xs text-text-secondary"><summary className="cursor-pointer">报道来源 · {current.result.sources.length}</summary>
            {current.result.sources.map(src=><p key={src.citationId} className="mt-2 leading-5">{src.source} · {/^https?:[/][/]/i.test(src.url)?<a href={src.url} className="text-accent-cyan" target="_blank" rel="noopener noreferrer">{src.title} ↗</a>:src.title}</p>)}
          </details>}
        </div>}
      <footer className="flex shrink-0 items-center justify-between gap-2 py-3 text-xs">
        {editing?<><button onClick={()=>setEditing(false)} className="text-text-secondary">预览</button><span className="text-text-muted">{textFor(current).length}/10000</span>
          <button disabled={busy[current.id]||!textFor(current).trim()||textFor(current).length>10000} onClick={()=>void action(current,"save")} className="flex items-center gap-1 rounded bg-accent-blue px-3 py-2 text-white disabled:opacity-40"><Save size={14}/>{busy[current.id]?"保存中…":"保存笔记"}</button></>
          : <><span className="text-text-secondary">{textFor(current).length} 字</span><button onClick={()=>setEditing(true)} className="flex items-center gap-1 rounded border border-accent-cyan/40 px-3 py-2 text-accent-cyan"><NotebookPen size={14}/>编辑笔记</button></>}
      </footer>
    </div> : <div className="flex min-h-0 flex-1 flex-col">
      <label className="m-3 flex items-center gap-2 rounded border border-border bg-background-panel px-2 py-2 text-text-secondary focus-within:border-accent-cyan"><Search size={15}/><input type="search" aria-label="搜索笔记" placeholder="搜索标题或正文" value={search} onChange={e=>setSearch(e.target.value)} className="min-w-0 flex-1 bg-transparent text-xs outline-none"/></label>
      <div className="library-list min-h-0 flex-1 overflow-y-auto px-3">
        {filtered.map(t=><button key={t.id} className="block w-full border-b border-border py-3 text-left hover:bg-background-panel" onClick={()=>openNote(t)}>
          <span className="flex justify-between text-xs text-text-secondary"><span className={dirty(t)?"text-amber-400":"text-accent-cyan"}>{dirty(t)?"草稿":"已保存"}</span>{stamp(t)}</span>
          <strong className="my-1 line-clamp-2 break-words text-sm leading-6">{t.input.query}</strong><span className="line-clamp-3 break-words text-xs leading-5 text-text-secondary">{textFor(t)}</span>
        </button>)}
        {!filtered.length&&<div className="pt-10 text-center text-xs leading-6 text-text-secondary"><BookOpen className="mx-auto mb-3" size={22}/>{notes.length?"没有匹配的笔记":"还没有笔记"}<button className="mx-auto block text-accent-cyan" onClick={()=>notes.length?setSearch(""):setView("ask")}>{notes.length?"清空搜索":"从新闻问答中添加"}</button></div>}
      </div>
    </div>)}
    <div className={view==="ask"?"flex min-h-0 flex-1 flex-col":"hidden"}>
    <div ref={feed} className="library-list min-h-0 flex-1 overflow-y-auto p-3 space-y-4" aria-live="polite">
      {!tasks.length&&<p className="text-xs text-text-secondary">输入问题，可按地区和报道日期筛选；也可先在新闻资料库查阅来源。</p>}
      {tasks.map(t=><article key={t.id} className="rounded border border-border bg-background-panel p-3 space-y-2">
        <h3 className="text-sm font-semibold">{t.input.query}</h3><p className="text-xs text-accent-cyan">{statuses[t.state]||t.state}</p>
        {active(t)&&<p className="text-xs">正在检索资料并生成回答，可以继续提交其他问题或取消。</p>}
        {t.error&&<p role="alert" className="text-xs text-amber-400">{t.error.message}</p>}
        {t.result&&<><p className="text-xs leading-6 whitespace-pre-wrap">{t.result.response}</p>
          <p className="text-xs text-amber-400">{answers[t.result.status]||"请人工核验"}</p>
          {t.result.follow_up&&<p className="text-xs">请补充：{t.result.follow_up}</p>}
          {t.result.sources.map(s=><details key={s.citationId} className="text-xs border-t border-border pt-2"><summary className="cursor-pointer">[{s.citationId}] {s.title} {t.result?.citations.includes(s.citationId)?"· 已引用":"· 相关资料"}</summary><p className="py-2 leading-5">{s.text}</p><p>{s.source}</p>{/^https?:\/\//.test(s.url)&&<a href={s.url} target="_blank" rel="noopener noreferrer" className="text-accent-cyan underline">查看来源</a>}</details>)}
        </>}
        <div className="flex flex-wrap gap-3 text-xs">
          {active(t)?<button disabled={busy[t.id]} onClick={()=>void action(t,"cancel")} className="text-amber-400">取消任务</button>:<>
            <button disabled={busy[t.id]} onClick={()=>{setQuery(t.input.query);setRegion(t.input.context?.region||"");setFrom(t.input.context?.from?new Date(t.input.context.from).toLocaleDateString('sv-SE'):"");setTo(t.input.context?.to?new Date(t.input.context.to).toLocaleDateString('sv-SE'):"");setError("问题已填入输入框，可修改后发送；将创建新任务。");}} className="text-accent-cyan">修改／重新生成</button>
            {t.result&&<button disabled={busy[t.id]} onClick={()=>openNote(t)} className="text-accent-cyan">{dirty(t)?"继续编辑":t.saved?"查看笔记":"添加笔记"}</button>}
            <button disabled={busy[t.id]} onClick={()=>{if((!t.saved&&!dirty(t))||window.confirm("删除任务将同时删除关联笔记，确定删除？"))void action(t,"delete");}} className="text-text-secondary">删除任务</button>
          </>}
          <Link href="/library" className="text-text-secondary underline">打开新闻资料库</Link>
        </div>
      </article>)}
    </div>
    <form className="max-h-[60%] shrink-0 space-y-2 overflow-y-auto border-t border-border p-3" onSubmit={e=>{e.preventDefault();void submit();}}>
      <button type="button" aria-expanded={showFilters} onClick={()=>setShowFilters(v=>!v)} className="flex w-full items-center gap-2 text-xs text-text-secondary hover:text-accent-cyan"><SlidersHorizontal size={13}/>{showFilters?"收起筛选":"地区与日期"}{(region||from||to)&&<span className="text-accent-cyan">已筛选</span>}<span className="ml-auto">{showFilters?"−":"＋"}</span></button>
      {showFilters&&<div className="space-y-2">
      <input aria-label="地区筛选" className={field} placeholder="地区（可选）" value={region} onChange={e=>setRegion(e.target.value)}/>
      <div className="grid grid-cols-2 gap-2 text-xs"><label>开始日期<input type="date" className={field} value={from} onChange={e=>setFrom(e.target.value)}/></label><label>结束日期<input type="date" className={field} value={to} onChange={e=>setTo(e.target.value)}/></label></div>
      </div>}
      {from&&to&&from>to&&<p role="alert" className="text-xs text-red-400">开始日期不能晚于结束日期。</p>}
      <textarea aria-label="新闻问题" placeholder="输入地区、时间与想了解的问题…" className={field} rows={2} maxLength={2000} value={query} onChange={e=>setQuery(e.target.value)}/>
      <button disabled={!token||sending||!query.trim()||Boolean(from&&to&&from>to)} className="w-full rounded bg-accent-blue py-2 text-xs disabled:opacity-40 flex justify-center gap-2"><Send size={14}/>{sending?"正在提交…":"发送问题"}</button>
    </form>
    </div>
  </section>;
}
