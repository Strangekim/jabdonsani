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
createServer((req,res)=>{
 let path=req.url.split('?')[0]
 if(path==='/'||path==='/ink')path='/review.html'
 if(path==='/lab')path='/index.html'
 if(!assets.has(path)){res.writeHead(404);return res.end('Not found')}
 res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; media-src blob:; connect-src 'self' https://api.github.com")
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Type',path.endsWith('html')?'text/html; charset=utf-8':path.endsWith('css')?'text/css':path.endsWith('json')?'application/json':'text/javascript; charset=utf-8')
 res.end(assets.get(path))
}).listen(Number(process.env.PORT)||3000,'0.0.0.0')
