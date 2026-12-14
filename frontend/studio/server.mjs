import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
const load=f=>readFileSync(new URL(f,import.meta.url),'utf8')
const files=['index.html','app.mjs','audio.mjs','style.css','worker.mjs','review.html','review.css','review.mjs','diff.mjs']
const assets=new Map(files.map(f=>['/'+f,load(f)]))
const baseline=JSON.parse(load('baseline.json'))
const sources=['test.mjs','server.mjs',...files].map(path=>({
 path:'frontend/studio/'+path,
 before:baseline[path]??(['review.html','review.css','review.mjs','diff.mjs'].includes(path)?null:load(path)),
 after:load(path)
}))
assets.set('/source.json',JSON.stringify(sources))
assets.set('/login',load('login.html'))
assets.set('/login.mjs',load('login.mjs'))
assets.set('/session.mjs',load('session.mjs'))
async function authenticated(req){
 if(!req.headers.cookie)return false
 try{
  const r=await fetch((process.env.SESSION_ORIGIN||'http://127.0.0.1:3001')+'/api/auth/me',{headers:{cookie:req.headers.cookie},signal:AbortSignal.timeout(3500),redirect:'error'})
  return r.ok&&(await r.json()).data?.authenticated===true
 }catch{return false}
}
createServer(async(req,res)=>{
 let path=req.url.split('?')[0]
 if(path==='/'||path==='/ink')path='/review.html'
 if(path==='/lab')path='/index.html'

 res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; media-src blob:; connect-src 'self' https://api.github.com")
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('X-Content-Type-Options','nosniff')
 if(!['/login','/login.mjs'].includes(path)&&!await authenticated(req)){
  if(!path.includes('.')||path.endsWith('.html'))res.writeHead(303,{Location:path==='/index.html'?'/login?next=lab':'/login'})
  else res.writeHead(401)
  return res.end()
 }
 if(!assets.has(path)){res.writeHead(404);return res.end('Not found')}
 res.setHeader('Content-Type',path==='/login'||path.endsWith('html')?'text/html; charset=utf-8':path.endsWith('css')?'text/css':path.endsWith('json')?'application/json':'text/javascript; charset=utf-8')
 res.end(assets.get(path))
}).listen(Number(process.env.PORT)||3000,'0.0.0.0')
