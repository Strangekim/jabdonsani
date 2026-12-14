import {execFileSync,spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:4096000}).trim()
const token=process.env.DAW_LAB_KEY
const machine=process.env.DAW_MACHINE
if(!machine||!token)throw Error('Set DAW_MACHINE and DAW_LAB_KEY')
const sha=git('rev-parse','HEAD')
if(git('status','--porcelain'))throw Error('Commit changes before recording a build')
const branch=git('branch','--show-current')
const diff=git('show','--format=','--stat','--no-ext-diff',sha).slice(0,24000)
const env={...process.env}
delete env.DAW_LAB_KEY
const start=Date.now()
const test=spawnSync('cargo',['test','--workspace','--locked'],{encoding:'utf8',timeout:900000,maxBuffer:8388608,env})
if(test.error)throw test.error
const elapsed=Date.now()-start
const payload={sha,branch,machine,platform:process.platform,ok:test.status===0,elapsed,diff,log:(test.stdout+'\n'+test.stderr).slice(-16000)}
if(process.argv[2]&&process.argv[2]!=="--preview")payload.metrics=JSON.parse(readFileSync(process.argv[2],'utf8'))
if(git('rev-parse','HEAD')!==sha||git('status','--porcelain'))throw Error('Working tree changed')
if(process.argv.includes('--preview'))console.log(payload)
else{
 const r=await fetch('https://jobdongsani.co.kr/api/lab/ingest',{method:'POST',headers:{'Content-Type':'application/json','X-DAW-Lab':'1',Authorization:'Bearer '+token},body:JSON.stringify(payload),redirect:'error'})
 if(!r.ok)throw Error('Upload failed '+r.status)
 console.log(await r.json())
}
process.exitCode=payload.ok?0:1
