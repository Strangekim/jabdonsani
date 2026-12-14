const {z}=require('zod')
const {verify}=require('./access.cjs')
const sha=z.string().regex(/^[a-f0-9]{40}$/)
const payload=z.object({sha,message:z.string().max(300),files:z.array(z.object({
 path:z.string().min(1).max(512),text:z.string().max(180000)
})).min(1).max(500),skipped:z.number().int().nonnegative()})
module.exports=(app,query,authenticate=verify)=>{
 let ready
 function init(){
  return ready??=query('CREATE TABLE IF NOT EXISTS sori_history (run bigint PRIMARY KEY, sha text NOT NULL, created timestamptz NOT NULL DEFAULT now(), payload jsonb NOT NULL)').catch(e=>{ready=null;throw e})
 }
 app.post('/api/sori/sync',async(req,res)=>{
  let claims
  try{claims=await authenticate((req.get('Authorization')||'').replace(/^Bearer /,''),req.body)}catch{return res.sendStatus(401)}
  const p=payload.safeParse(req.body)
  if(!p.success)return res.sendStatus(400)
  await init()
  await query('INSERT INTO sori_history(run,sha,payload) VALUES ($1,$2,$3) ON CONFLICT(run) DO NOTHING',[claims.run_id,p.data.sha,JSON.stringify(p.data)])
  await query('DELETE FROM sori_history WHERE run IN (SELECT run FROM sori_history ORDER BY run DESC OFFSET 40)')
  res.status(201).json({sha:p.data.sha,count:p.data.files.length})
 })
 app.get('/api/sori/history',async(req,res)=>{
  if(!req.session.userId)return res.sendStatus(401)
  await init()
  res.json((await query("SELECT run,sha,created,payload->>'message' AS message FROM sori_history ORDER BY run DESC LIMIT 40")).rows)
 })
 app.get('/api/sori/version/:run',async(req,res)=>{
  if(!req.session.userId)return res.sendStatus(401)
  if(!/^\d{1,18}$/.test(req.params.run))return res.sendStatus(400)
  await init()
  const r=await query('SELECT payload FROM sori_history WHERE run=$1',[req.params.run])
  if(!r.rowCount)return res.sendStatus(404)
  res.json(r.rows[0].payload)
 })
}
