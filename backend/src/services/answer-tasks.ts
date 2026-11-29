import { mkdirSync, readdirSync, readFileSync, writeFileSync, renameSync, unlinkSync } from "fs";
import path from "path";
import { answer, AnswerInput, AnswerError } from "./answer";
import { dataDir } from "./knowledge";
import { parseAnswerInput } from "./answer-input";

export type TaskState = "queued" | "running" | "succeeded" | "failed" | "cancelled";
export interface AnswerTask {
  id:string; owner:string; input:AnswerInput; state:TaskState; createdAt:string; updatedAt:string;
  result?:Awaited<ReturnType<typeof answer>>; error?:{code:string;message:string};
  saved?:{text:string; savedAt:string; humanEdited:boolean};
}
export class TaskError extends Error { constructor(public status:number,public code:string,message:string){super(message);} }
export const taskRetentionMs = 7*24*60*60*1000;
const active = (s:TaskState)=>s==="queued"||s==="running";
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type Runner = (input:AnswerInput, options:{signal:AbortSignal})=>Promise<Awaited<ReturnType<typeof answer>>>;
// Single-process local deployment. The random owner token is a capability, not an account.
export class AnswerTasks {
  private rows=new Map<string,AnswerTask>();
  private controllers=new Map<string,AbortController>();
  constructor(private directory=path.join(dataDir(),"answer-tasks"),private runner:Runner=answer){
    mkdirSync(directory,{recursive:true});
    for(const f of readdirSync(directory).filter(f=>f.endsWith('.json'))){
      const row=JSON.parse(readFileSync(path.join(directory,f),'utf8')) as AnswerTask;
      if(!idPattern.test(row.id)) throw new Error('Invalid stored task');
      this.rows.set(row.id,row);
      if(active(row.state)) this.change(row,{state:'failed',error:{code:'INTERRUPTED',message:'服务重启中断了任务，请重新生成。'}});
    }
    this.cleanup();
  }
  private persist(row:AnswerTask){
    const file=path.join(this.directory,`${row.id}.json`);
    writeFileSync(`${file}.tmp`,JSON.stringify(row,null,2),{mode:0o600});renameSync(`${file}.tmp`,file);
  }
  private change(row:AnswerTask,changes:Partial<AnswerTask>){
    const next={...row,...changes,updatedAt:new Date().toISOString()};
    this.persist(next);Object.assign(row,next);return row;
  }
  private public(row:AnswerTask){const {owner,...data}=row;return structuredClone(data);}
  private owned(owner:string,id:string){
    this.cleanup();const row=this.rows.get(id);
    if(!row || row.owner!==owner) throw new TaskError(404,'NOT_FOUND','任务不存在或已超过7天保留期，请重新提问。');
    return row;
  }
  cleanup(now=Date.now()){
    for(const [id,row] of this.rows){
      if(!active(row.state)&&now-Date.parse(row.updatedAt)>taskRetentionMs){
        unlinkSync(path.join(this.directory,`${id}.json`));this.rows.delete(id);
      }
    }
  }
  list(owner:string){this.cleanup();return [...this.rows.values()].filter(r=>r.owner===owner).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).map(r=>this.public(r));}
  get(owner:string,id:string){return this.public(this.owned(owner,id));}
  create(owner:string,id:string,raw:unknown){
    if(!idPattern.test(id)) throw new TaskError(400,'INVALID_ID','任务编号必须为UUID。');
    let input:AnswerInput;
    try{input=parseAnswerInput(raw);}catch(e){throw new TaskError(400,'INVALID_INPUT',(e as Error).message);}
    // Freeze server-selected config, excluding client-controlled experiment switches.
    input={query:input.query,context:input.context};this.cleanup();
    const old=this.rows.get(id);
    if(old){
      if(old.owner!==owner)throw new TaskError(404,'NOT_FOUND','任务不存在。');
      if(JSON.stringify(old.input)!==JSON.stringify(input))throw new TaskError(409,'ID_CONFLICT','同一任务编号不能用于不同问题，请新建任务。');
      return this.public(old);
    }
    if([...this.rows.values()].filter(r=>active(r.state)).length>=4)throw new TaskError(429,'BUSY','当前任务较多，请稍后再试。');
    if(this.rows.size>=1000)throw new TaskError(429,'STORAGE_LIMIT','任务存储已满，请清理历史任务。');
    const now=new Date().toISOString();
    const row:AnswerTask={id,owner,input,state:'queued',createdAt:now,updatedAt:now};
    this.persist(row);this.rows.set(id,row);
    queueMicrotask(()=>{void this.execute(row);});return this.public(row);
  }
  private async execute(row:AnswerTask){
    if(row.state!=='queued')return;
    const controller=new AbortController();this.controllers.set(row.id,controller);
    try{
      this.change(row,{state:'running'});
      const result=await this.runner(row.input,{signal:controller.signal});
      if((row.state as TaskState)==='running'&&!controller.signal.aborted)this.change(row,{state:'succeeded',result});
    }catch(e){
      if((row.state as TaskState)==='running'){
        const code=e instanceof AnswerError ? (e.status===504?'MODEL_TIMEOUT':e.status===503?'UNAVAILABLE':'INVALID_OR_UNAVAILABLE_RESULT'):'TASK_FAILED';
        this.change(row,{state:'failed',error:{code,message:'本次未能生成可靠回答。可重试、修改问题，或人工查阅新闻来源。'}});
      }
    }finally{this.controllers.delete(row.id);}
  }
  cancel(owner:string,id:string){
    const row=this.owned(owner,id);
    if(active(row.state)){this.change(row,{state:'cancelled'});this.controllers.get(id)?.abort();}
    return this.public(row);
  }
  save(owner:string,id:string,text:unknown){
    const row=this.owned(owner,id);
    if(row.state!=='succeeded')throw new TaskError(409,'NOT_READY','只有已完成任务可以保存。');
    if(typeof text!=='string'||!text.trim()||text.length>10000)throw new TaskError(400,'INVALID_TEXT','笔记须为1—10000字。');
    if(row.saved?.text===text.trim())return this.public(row);
    this.change(row,{saved:{text:text.trim(),savedAt:new Date().toISOString(),humanEdited:text.trim()!==row.result?.response}});
    return this.public(row);
  }
  remove(owner:string,id:string){
    const row=this.owned(owner,id);
    if(active(row.state))throw new TaskError(409,'STILL_RUNNING','请先取消运行，再删除任务。');
    unlinkSync(path.join(this.directory,`${id}.json`));this.rows.delete(id);
  }
}
