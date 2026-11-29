import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import {mkdtemp,rm,writeFile,mkdir} from "fs/promises";
import {writeFileSync} from "fs";
import os from "os";
import path from "path";
import {randomUUID} from "crypto";
import axios,{AxiosError} from "axios";
import {AnswerTasks,taskRetentionMs} from "./answer-tasks";
import {taskRouter} from "../routes/answer-tasks";
import {answer} from "./answer";
import {buildKnowledge} from "./knowledge";

test("task HTTP integration: real input, retrieval, storage, simulated model and timing faults",async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'cnr-task-'));const oldDir=process.env.RAG_DATA_DIR;const oldKey=process.env.DEEPSEEK_API_KEY;const adapter=axios.defaults.adapter;
 const evidence:any[]=[];process.env.RAG_DATA_DIR=dir;process.env.DEEPSEEK_API_KEY='test-not-secret';
 const owner='a'.repeat(64), other='b'.repeat(64);let modelCalls=0;
 const pending=new Map<string,(value:any)=>void>();
 let mode='ok';
 const runner:typeof answer=async(input,options)=>{
   if(input.query.startsWith('延迟'))return new Promise(resolve=>pending.set(input.query,resolve));
   return answer(input,options);
 };
 const store=new AnswerTasks(path.join(dir,'tasks'),runner);const app=express();app.use(express.json());app.use('/ai/tasks',taskRouter(store,100));
 const server=app.listen(0,'127.0.0.1');await new Promise<void>(resolve=>server.once('listening',resolve));
 const address=server.address();assert.ok(address&&typeof address!=='string');const base=`http://127.0.0.1:${address.port}/ai/tasks`;
 const request=async(method:string,url='',body?:unknown,token=owner)=>{
   const r=await fetch(base+url,{method,headers:{'Content-Type':'application/json','X-Client-Token':token},body:body===undefined?undefined:JSON.stringify(body)});
   return {status:r.status,data:await r.json() as any};
 };
 const create=async(query='测试港口为何停航')=>request('POST','',{id:randomUUID(),query});
 const wait=async(id:string)=>{for(let i=0;i<100;i++){const r=await request('GET','/'+id);if(!['running','queued'].includes(r.data.state))return r.data;await new Promise(resolve=>setTimeout(resolve,10));}throw new Error('task did not settle');};
 const check=async(name:string,fn:()=>Promise<void>)=>t.test(name,async()=>{const start=Date.now();try{await fn();evidence.push({name,passed:true,elapsedMs:Date.now()-start});}catch(e){evidence.push({name,passed:false,error:(e as Error).message});throw e;}});
 let completed:any;
 try{
  await buildKnowledge([{id:'fixture',title:'测试港口停航',text:'测试港口因风暴暂停航运，恢复日期尚未公布。',source:'自编测试材料',url:'https://example.org/fixture',publishedAt:'2026-11-29T00:00:00Z',permission:'自编'}]);
  axios.defaults.adapter=async config=>{
    modelCalls++;if(mode==='timeout')throw new AxiosError('timeout','ECONNABORTED');if(mode==='network')throw new AxiosError('offline','ECONNREFUSED');
    return {status:200,statusText:'OK',headers:{},config,data:{choices:[{message:{content:mode==='invalid'?'invalid JSON':JSON.stringify({status:'answered',answer:'港口因风暴暂停航运。[S1]',citations:['S1'],follow_up:''})}}],usage:{total_tokens:100,prompt_tokens:80,completion_tokens:20}}};
  };
  await check('E01 正常提问经过检索和校验后完成',async()=>{const r=await create();assert.equal(r.status,202);completed=await wait(r.data.id);assert.equal(completed.state,'succeeded');assert.equal(completed.result.sources[0].id,'fixture');});
  await check('E02 空问题与反向日期由后端拒绝',async()=>{for(const body of [{query:''},{query:'港口',context:{from:'2026-12-02',to:'2026-12-01'}}])assert.equal((await request('POST','',{id:randomUUID(),...body})).status,400);});
  await check('E03 重复提交同一编号不重复调用',async()=>{const before=modelCalls;const id=randomUUID();const body={id,query:'测试港口停航'};const [a,b]=await Promise.all([request('POST','',body),request('POST','',body)]);assert.equal(a.data.id,b.data.id);await wait(id);assert.equal(modelCalls-before,1);});
  await check('E04 同一编号不同问题返回冲突',async()=>{assert.equal((await request('POST','',{id:completed.id,query:'更换问题'})).status,409);});
  await check('E05 不同任务反序返回仍保持输入结果对应',async()=>{const a=await create('延迟A'),b=await create('延迟B');assert.equal((await request('GET','/'+a.data.id)).data.state,'running');pending.get('延迟B')!({...completed.result,response:'B'});const br=await wait(b.data.id);pending.get('延迟A')!({...completed.result,response:'A'});const ar=await wait(a.data.id);assert.equal(br.input.query,'延迟B');assert.equal(br.result.response,'B');assert.equal(ar.result.response,'A');});
  await check('E06 取消后迟到结果不可覆盖取消状态',async()=>{const a=await create('延迟取消');await request('POST','/'+a.data.id+'/cancel',{});pending.get('延迟取消')!({...completed.result,response:'late'});await new Promise(resolve=>setTimeout(resolve,20));const r=(await request('GET','/'+a.data.id)).data;assert.equal(r.state,'cancelled');assert.equal(r.result,undefined);});
  await check('E07 模型超时明确失败且可新任务重试',async()=>{mode='timeout';const a=await create();assert.equal((await wait(a.data.id)).error.code,'MODEL_TIMEOUT');mode='ok';const b=await create();assert.equal((await wait(b.data.id)).state,'succeeded');assert.notEqual(a.data.id,b.data.id);});
  await check('E08 网络异常与无效输出均不能保存假答案',async()=>{for(const fault of ['network','invalid']){mode=fault;const a=await create();assert.equal((await wait(a.data.id)).state,'failed');assert.equal((await request('POST','/'+a.data.id+'/save',{text:'fake'})).status,409);}mode='ok';});
  await check('E09 空检索提供无AI降级且不收费调用',async()=>{const before=modelCalls;const a=await request('POST','',{id:randomUUID(),query:'测试港口',context:{region:'不存在'}});const r=await wait(a.data.id);assert.equal(r.result.status,'insufficient_evidence');assert.equal(r.result.calls,0);assert.equal(modelCalls,before);});
  await check('E10 编辑保存幂等且重新加载后恢复',async()=>{const url='/'+completed.id+'/save';const a=await request('POST',url,{text:'人工核验后笔记'}),b=await request('POST',url,{text:'人工核验后笔记'});assert.equal(a.data.saved.savedAt,b.data.saved.savedAt);assert.equal(a.data.saved.humanEdited,true);const restored=new AnswerTasks(path.join(dir,'tasks'),runner);assert.equal(restored.get(owner,completed.id).saved?.text,'人工核验后笔记');});
  await check('E11 其他访问标识不能读取或修改任务',async()=>{assert.equal((await request('GET','/'+completed.id,undefined,other)).status,404);assert.equal((await request('POST','/'+completed.id+'/save',{text:'overwrite'},other)).status,404);assert.equal((await request('GET','',undefined,'')).status,401);});
  await check('E12 重启将未完成任务标记为中断',async()=>{const folder=path.join(dir,'restart');await mkdir(folder);const id=randomUUID();await writeFile(path.join(folder,id+'.json'),JSON.stringify({id,owner,input:{query:'unfinished'},state:'running',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()}));const restored=new AnswerTasks(folder,runner);assert.equal(restored.get(owner,id).error?.code,'INTERRUPTED');});
  await check('E13 删除任务后不可恢复或重复保存',async()=>{const a=await create();await wait(a.data.id);assert.equal((await request('POST','/'+a.data.id+'/delete',{})).status,200);assert.equal((await request('GET','/'+a.data.id)).status,404);});
  await check('E14 七天保留期清理完成任务',async()=>{store.cleanup(Date.now()+taskRetentionMs+1000);assert.equal(store.list(owner).length,0);});
 }finally{
  axios.defaults.adapter=adapter;if(oldDir===undefined)delete process.env.RAG_DATA_DIR;else process.env.RAG_DATA_DIR=oldDir;if(oldKey===undefined)delete process.env.DEEPSEEK_API_KEY;else process.env.DEEPSEEK_API_KEY=oldKey;
  server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));
  const out=path.resolve(__dirname,'../../data/experiment8');await mkdir(out,{recursive:true});writeFileSync(path.join(out,'integration-tests.json'),JSON.stringify({testedAt:new Date().toISOString(),simulation:'model responses and timing faults simulated; HTTP, retrieval, validation and file storage real',cases:evidence},null,2));
  await rm(dir,{recursive:true,force:true});
 }
});
