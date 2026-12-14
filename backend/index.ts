import express from 'express';
import { randomBytes } from 'node:crypto';
import { sessionConfig } from './config/session';
import { ping, query } from './config/db';
import authRouter from './auth/router';
const app=express();
app.disable('x-powered-by');
app.set('trust proxy',1);
app.get('/health',(_,res)=>{res.json({status:'ok',service:'daw-lab'})});
app.get('/ping',async(_,res)=>{await ping();res.json({db:'ok'})});
app.use('/api',(_,res,next)=>{res.set('Cache-Control','no-store');next()});
app.use(express.json({limit:'768kb'}),sessionConfig);
app.use((req,res,next)=>{
 if(req.method!=='GET' && (req.get('x-daw-lab')!=='1'||!req.is('application/json'))){res.sendStatus(403);return}
 next();
});
app.use('/api/auth',authRouter);
app.use('/api/lab',require('./lab.cjs')(query));
app.use((_req,res)=>{res.sendStatus(404)});
app.use((err:any,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{
 res.status(err.statusCode||500).json({error:'Request failed',id:randomBytes(4).toString('hex')});
});
app.listen(Number(process.env.PORT)||3001);
