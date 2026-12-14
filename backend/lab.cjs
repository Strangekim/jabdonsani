const express=require('express')
const crypto=require('node:crypto')
const {z}=require('zod')
const hash=t=>crypto.createHash('sha256').update(t).digest('hex')
const report=z.object({
 machine:z.string().min(1).max(64),platform:z.enum(['win32','darwin','linux']),
 sha:z.string().regex(/^[a-f0-9]{40}$/),branch:z.string().max(180),
 ok:z.boolean(),elapsed:z.number().int().nonnegative(),log:z.string().max(16000),
 diff:z.string().max(24000),metrics:z.record(z.string().max(60),z.number().finite()).optional()
})
module.exports=query=>{
 const router=express.Router()
 let init,cache
 router.get('/deployments',async(req,res)=>{
  if(!req.session.userId)return res.sendStatus(401)
  if(!cache||cache.until<Date.now()){
   try{
    const url='https://api.github.com/repos/Strangekim/jabdonsani/actions/workflows/deploy.yml/runs?branch=main&per_page=8'
    const r=await fetch(url,{headers:{'User-Agent':'jabdonsani-daw'},signal:AbortSignal.timeout(4500)})
    if(!r.ok)throw Error()
    const data=(await r.json()).workflow_runs.map(x=>({id:x.id,num:x.run_number,sha:x.head_sha,time:x.created_at,state:x.conclusion||x.status}))
    cache={until:Date.now()+90000,data}
   }catch{res.sendStatus(503);return}
  }
  res.json(cache.data)
 })
 router.use(async(req,res,next)=>{
  if(!['/ingest','/pulse'].includes(req.path)&&!req.session.userId){res.sendStatus(401);return}
  if(!init)init=query(`CREATE TABLE IF NOT EXISTS daw_keys (name text PRIMARY KEY, digest text NOT NULL);
  CREATE TABLE IF NOT EXISTS daw_runs (id bigserial PRIMARY KEY, created timestamptz NOT NULL DEFAULT now(), payload jsonb NOT NULL, verdict text NOT NULL DEFAULT 'pending', note text NOT NULL DEFAULT '');
  CREATE TABLE IF NOT EXISTS sori_agents (id uuid PRIMARY KEY, last_seen timestamptz NOT NULL DEFAULT now(), payload jsonb NOT NULL);
  CREATE TABLE IF NOT EXISTS daw_nodes (machine text PRIMARY KEY, platform text NOT NULL, seen timestamptz NOT NULL DEFAULT now())`).catch(e=>{init=null;throw e})
  await init;next()
 })
 router.post(['/ingest','/pulse'],async(req,res,next)=>{
  const token=req.get('authorization')||''
  if(!/^Bearer [a-f0-9]{64}$/.test(token)||!(await query("SELECT 1 FROM daw_keys WHERE name='worker' AND digest=$1",[hash(token.slice(7))])).rowCount){res.sendStatus(401);return}
  next()
 })
 router.post('/pulse',async(req,res)=>{
  const parsed=z.object({id:z.string().uuid(),machine:z.string().min(1).max(72),branch:z.string().max(180),sha:z.string().regex(/^[a-f0-9]{40}$/),task:z.string().max(120),stage:z.enum(['watching','running','tool','editing','complete','failed','stopped']),steps:z.number().int().nonnegative(),files:z.array(z.string().max(240)).max(50),seq:z.number().int().nonnegative()}).safeParse(req.body)
  if(!parsed.success)return res.sendStatus(400)
  const p=parsed.data
  await query("INSERT INTO sori_agents(id,payload) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,last_seen=now() WHERE (sori_agents.payload->>'seq')::bigint < (excluded.payload->>'seq')::bigint",[p.id,JSON.stringify(p)])
  res.sendStatus(204)
 })
 router.post('/ingest',async(req,res)=>{
  const parsed=report.safeParse(req.body)
  if(!parsed.success){res.sendStatus(400);return}
  const d=parsed.data
  const row=await query('INSERT INTO daw_runs (payload) VALUES ($1) RETURNING id',[JSON.stringify(d)])
  await query('INSERT INTO daw_nodes(machine,platform) VALUES($1,$2) ON CONFLICT(machine) DO UPDATE SET seen=now(),platform=excluded.platform',[d.machine,d.platform])
  res.status(201).json(row.rows[0])
 })
 router.use((req,res,next)=>{if(!req.session.userId){res.sendStatus(401);return}next()})
 router.get('/agents',async(_,res)=>{
  res.json((await query('SELECT last_seen,payload,EXTRACT(EPOCH FROM now()-last_seen)::float AS age FROM sori_agents ORDER BY last_seen DESC LIMIT 20')).rows)
 })
 router.post('/key',async(_,res)=>{
  const token=crypto.randomBytes(32).toString('hex')
  await query("INSERT INTO daw_keys VALUES('worker',$1) ON CONFLICT(name) DO UPDATE SET digest=excluded.digest",[hash(token)])
  res.json({token})
 })
 router.post('/revoke',async(_,res)=>{await query('DELETE FROM daw_keys');res.json({ok:true})})
 router.get('/runs',async(_,res)=>{
  const rows=await query("SELECT id,created,verdict,note,payload-'log'-'diff' AS payload FROM daw_runs ORDER BY id DESC LIMIT 50")
  res.json({runs:rows.rows,nodes:(await query('SELECT * FROM daw_nodes ORDER BY seen DESC')).rows})
 })
 router.get('/runs/:id',async(req,res)=>{
  if(!/^\d+$/.test(req.params.id)){res.sendStatus(400);return}
  const row=await query('SELECT * FROM daw_runs WHERE id=$1',[req.params.id])
  if(!row.rowCount){res.sendStatus(404);return}
  res.json(row.rows[0])
 })
 router.post('/runs/:id',async(req,res)=>{
  const parsed=z.object({verdict:z.enum(['approved','rejected','pending']),note:z.string().max(1000)}).safeParse(req.body)
  if(!parsed.success||!/^\d+$/.test(req.params.id)){res.sendStatus(400);return}
  const r=await query('UPDATE daw_runs SET verdict=$1,note=$2 WHERE id=$3',[parsed.data.verdict,parsed.data.note,req.params.id])
  res.json({ok:r.rowCount===1})
 })
 return router
}
