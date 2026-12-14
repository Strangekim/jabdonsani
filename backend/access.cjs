const crypto=require('node:crypto')
const issuer='https://token.actions.githubusercontent.com'
const audience='https://jobdongsani.co.kr/api/sori/sync'
const owner='114288288'
let keys,until=0
async function verify(raw,body,getKeys=async()=>{
 if(!keys||Date.now()>until){
  const r=await fetch(issuer+'/.well-known/jwks',{redirect:'error',signal:AbortSignal.timeout(6000)})
  if(!r.ok)throw Error()
  keys=(await r.json()).keys
  until=Date.now()+300000
 }
 return keys
}){
 if(!raw||raw.length>12000)throw Error()
 const [a,b,c,extra]=raw.split('.')
 if(!a||!b||!c||extra!==undefined)throw Error()
 const parse=s=>JSON.parse(Buffer.from(s,'base64url').toString())
 const h=parse(a)
 if(h.alg!=='RS256'||!h.kid)throw Error()
 const key=(await getKeys()).find(k=>k.kid===h.kid&&k.kty==='RSA')
 if(!key||!crypto.verify('RSA-SHA256',Buffer.from(a+'.'+b),crypto.createPublicKey({key,format:'jwk'}),Buffer.from(c,'base64url')))throw Error()
 const p=parse(b),now=Date.now()/1000
 if(p.iss!==issuer||p.aud!==audience||!(p.exp>now&&p.nbf<=now+30&&p.iat<=now+30)||
  String(p.repository_id)!=='1495822062'||String(p.repository_owner_id)!==owner||p.repository_visibility!=='private'||
  p.ref!=='refs/heads/main'||!['push','workflow_dispatch'].includes(p.event_name)||
  p.workflow_ref!==p.repository+'/.github/workflows/lab.yml@refs/heads/main'||p.sha!==body.sha||
  !/^\d+$/.test(p.run_id))throw Error()
 return p
}
function access(app){
 const attempts=new Map()
 app.post(['/api/auth/login','/api/auth/owner'],(req,res,next)=>{
  const now=Date.now()
  for(const [k,v] of attempts)if(v.end<now)attempts.delete(k)
  const item=attempts.get(req.ip)||{n:0,end:now+60000}
  if(++item.n>10||attempts.size>2000)return res.sendStatus(429)
  attempts.set(req.ip,item)
  next()
 })
 app.post('/api/auth/owner',async(req,res)=>{
  const token=req.body.token
  if(typeof token!=='string'||!/^github_pat_[A-Za-z0-9_]{20,200}$/.test(token))return res.sendStatus(401)
  const r=await fetch('https://api.github.com/user',{redirect:'error',headers:{Authorization:'Bearer '+token,'User-Agent':'sori-lab'},signal:AbortSignal.timeout(7000)})
  if(!r.ok||String((await r.json()).id)!==owner)return res.sendStatus(401)
  req.session.regenerate(err=>{
   if(err)return res.sendStatus(500)
   req.session.userId=Number(owner)
   req.session.loginId='GitHub owner'
   res.json({success:true})
  })
 })
}
module.exports={access,verify}
