import "../config";
import {readdir,stat,unlink} from "fs/promises";
import path from "path";
import {dataDir} from "../services/knowledge";
// Never instantiate a second running task store: cleanup only terminal records on disk.
async function main(){
  const now=Date.now();let removed=0;
  for(const folder of ["runs","answer-tasks"]){
    const dir=path.join(dataDir(),folder);
    let files:string[];try{files=await readdir(dir);}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')continue;throw e;}
    for(const file of files){
      if(!/^[0-9a-f-]{36}\.json$/i.test(file))continue;
      // Tasks expire in the running store; external deletion would leave stale memory.
      if(folder==='answer-tasks')continue;
      const full=path.join(dir,file);const meta=await stat(full);
      if(now-meta.mtimeMs>30*86400000){await unlink(full);removed++;}
    }
  }
  console.log(JSON.stringify({removedLogs:removed,policy:'logs:30d; tasks:7d cleaned by server on read/start'}));
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
