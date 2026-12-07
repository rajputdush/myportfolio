import app from '../server/app.js';
import {storage} from '../server/database.js';
import {readFileSync} from 'node:fs';
let ready;
async function connect(){
 const {Pool}=await import('pg');
 const pool=new Pool({connectionString:process.env.DATABASE_URL,max:3,connectionTimeoutMillis:8000});
 try{
  await pool.query(readFileSync('server/schema.sql','utf8'));
  return storage(pool);
 }catch(e){await pool.end();throw e}
}
export default async function handler(req,res){
 try{
  const origin=(process.env.VERCEL?'https':'http')+'://'+req.headers.host;
  const url=new URL(req.url,origin);
  if(url.pathname==='/api'||url.pathname==='/api/portfolio'){
   url.pathname='/'+(url.searchParams.get('route')||'');
   url.searchParams.delete('route');
  }
  const headers=new Headers();
  for(const [key,value] of Object.entries(req.headers))if(value!==undefined)headers.set(key,String(value));
  const opts={method:req.method,headers};
  if(!['GET','HEAD'].includes(req.method)){
   const chunks=[];
   let size=0;
   for await(const chunk of req){
    size+=chunk.length;
    if(size>4350000){res.writeHead(413);res.end('File too large');return}
    chunks.push(chunk);
   }
   opts.body=Buffer.concat(chunks);
   headers.set('content-length',String(size));
  }
  const pending=[];
  let services={};
  if(process.env.DATABASE_URL){
   ready??=connect().catch(e=>{ready=null;throw e});
   services=await ready;
  }
  const response=await app.fetch(new Request(url,opts),{...process.env,...services},{waitUntil:p=>pending.push(p)});
  await Promise.allSettled(pending);
  res.writeHead(response.status,Object.fromEntries(response.headers));
  res.end(req.method==='HEAD'?undefined:Buffer.from(await response.arrayBuffer()));
 }catch{
  res.writeHead(503,{'Content-Type':'application/json'});
  res.end(JSON.stringify({error:'Check the database connection and deployment configuration.'}));
 }
}
