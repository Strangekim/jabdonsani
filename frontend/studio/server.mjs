import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
const assets=new Map(['index.html','app.mjs','audio.mjs','style.css','worker.mjs'].map(f=>['/'+f,readFileSync(new URL(f,import.meta.url))]))
createServer((req,res)=>{
 let path=req.url.split('?')[0]
 if(path==='/'||path==='/ink')path='/index.html'
 if(!assets.has(path)){res.writeHead(404);return res.end('Not found')}
 res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; media-src blob:; connect-src 'self'")
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Type',path.endsWith('html')?'text/html; charset=utf-8':path.endsWith('css')?'text/css':'text/javascript; charset=utf-8')
 res.end(assets.get(path))
}).listen(Number(process.env.PORT)||3000,'0.0.0.0')
