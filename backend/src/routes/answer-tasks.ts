import { Router } from "express";
import rateLimit from "express-rate-limit";
import { AnswerTasks,TaskError } from "../services/answer-tasks";
export function taskRouter(store=new AnswerTasks(), createLimit=10){
  const router=Router();
  router.use((req,res,next)=>{
    const owner=req.header('X-Client-Token');
    if(!owner||!/^[0-9a-f]{64}$/.test(owner)){res.status(401).json({code:'CLIENT_REQUIRED',error:'缺少本机访问标识，请刷新页面重试。'});return;}
    res.locals.owner=owner;next();
  });
  const handle=(fn:(req:any,res:any)=>void)=>(req:any,res:any,next:any)=>{try{fn(req,res);}catch(e){if(e instanceof TaskError)res.status(e.status).json({code:e.code,error:e.message});else next(e);}};
  router.get('/',handle((_req,res)=>res.json({tasks:store.list(res.locals.owner)})));
  router.post('/',rateLimit({windowMs:60000,limit:createLimit,message:{code:'RATE_LIMIT',error:'提问过于频繁，请稍后再试。'}}),handle((req,res)=>res.status(202).json(store.create(res.locals.owner,req.body?.id,req.body))));
  router.get('/:id',handle((req,res)=>res.json(store.get(res.locals.owner,req.params.id))));
  router.post('/:id/cancel',handle((req,res)=>res.json(store.cancel(res.locals.owner,req.params.id))));
  router.post('/:id/save',handle((req,res)=>res.json(store.save(res.locals.owner,req.params.id,req.body?.text))));
  router.post('/:id/delete',handle((req,res)=>{store.remove(res.locals.owner,req.params.id);res.json({deleted:true});}));
  return router;
}
