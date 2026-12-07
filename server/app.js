import {files,initial} from './assets.js';
import {createHash,timingSafeEqual} from 'node:crypto';
function authorized(req,env){
 const digest=text=>createHash('sha256').update(text).digest();
 const expected='Basic '+Buffer.from('admin:'+env.ADMIN_PASSWORD).toString('base64');
 return timingSafeEqual(digest(req.headers.get('authorization')||''),digest(expected));
}
const owner='dushyantrajput402@gmail.com';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const json=(data,status=200)=>Response.json(data,{status,headers});
const error=(message,status=400)=>json({error:message},status);
const clean=value=>typeof value==='string'?value.trim():'';
const defaults=JSON.parse(files['/projects.json']);
async function projects(db,admin){
 const data=new Map(defaults.map(p=>[p.id,{...p,revision:0}]));
 if(!db)return defaults;
 const edits=await db.prepare('SELECT * FROM edits ORDER BY rowid').all();
 for(const row of edits.results){
  if(row.data===null)data.delete(row.id);
  else data.set(row.id,{...JSON.parse(row.data),revision:row.revision});
 }
 return [...data.values()].map(({revision,...p})=>admin?{...p,revision}:p);
}
async function notify(env){
 const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:env.MAIL_FROM,to:[owner],subject:'New portfolio message',text:'Open the /admin page on your portfolio to read your new message.'})});
 if(!r.ok) console.error('Message notification failed',r.status);
}
function attachments(row){
 if(row?.attachments)return JSON.parse(row.attachments);
 return row?.file_key?[{key:row.file_key,filename:row.filename,size:row.size}]:[];
}
async function receive(req,env,ctx,b,uploads=[]){
 const wa=b.channel==='whatsapp';
 if(wa&&!uploads.length)return error('Select a file first.');
 const items=[];
 if(uploads.length>5||uploads.reduce((total,f)=>total+f.size,0)>4*1024*1024)return error('Choose up to 5 files totaling 4 MB or less.');
 for(const file of uploads){
  if(!file.size||file.size>4194304)return error('Choose a nonempty file up to 4 MB.');
  const filename=file.name.replace(/[^a-zA-Z0-9._ -]/g,'_').slice(-120);
  const ext=filename.split('.').pop().toLowerCase();
  const signatures={pdf:[37,80,68,70,45],png:[137,80,78,71,13,10,26,10],jpg:[255,216,255],jpeg:[255,216,255],docx:[80,75,3,4]};
  const bytes=new Uint8Array(await file.slice(0,8).arrayBuffer());
  if(!Object.hasOwn(signatures,ext)||!signatures[ext].every((byte,i)=>bytes[i]===byte))return error('Choose a PDF, JPG, PNG or DOCX file.');
  if(ext==='docx'&&!new TextDecoder().decode(await file.arrayBuffer()).includes('word/document.xml'))return error('Please select a valid DOCX file.');
  items.push({key:'inbox/'+crypto.randomUUID(),filename,size:file.size});
 }
 if(wa){b.email='';b.phone='';b.body='WhatsApp attachments · Reply in WhatsApp.'}

 const name=clean(b.name),email=clean(b.email).toLowerCase(),phone=clean(b.phone),body=clean(b.body);
 if(b.website||!name||name.length>90||!wa&&!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||!body||body.length>3000||phone.length>30||phone&&!/^[+0-9() .-]{6,30}$/.test(phone))return error('Check your name, email, phone and message.');
 if(!/^[a-f0-9-]{36}$/.test(b.id))return error('Please refresh and try again.');
 if(env.TURNSTILE_SECRET_KEY&&env.TURNSTILE_SITE_KEY){
  const verify=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:env.TURNSTILE_SECRET_KEY,response:b['cf-turnstile-response']||''})});
  if(!(await verify.json()).success)return error('Please complete the verification again.');
 }
 const now=Date.now(),address=req.headers.get('x-vercel-forwarded-for')||email||'unknown';
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(address+Math.floor(now/86400000)));
 const source=Array.from(new Uint8Array(hash)).join('.');
 const metadata=items.length?JSON.stringify(items):null;
 if(items.length){
  const recent=await env.DB.prepare("SELECT count(*) AS n FROM messages WHERE created>? AND (source=? OR (email<>'' AND email=?))").bind(now-600000,source,email).first();
  if(recent.n>=5)return error('Please wait ten minutes before sending another message.',429);

 }
 const cleanup=()=>Promise.all(items.map(item=>env.BUCKET.delete(item.key)));
 let saved;
 try{
 for(const [i,item] of items.entries())await env.BUCKET.put(item.key,await uploads[i].arrayBuffer());
 saved=await env.DB.prepare(`INSERT INTO messages(id,name,email,phone,body,created,source,attachments)
 SELECT ?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM messages WHERE created>? AND (source=? OR (email<>'' AND email=?)))<5 ON CONFLICT(id) DO NOTHING`).bind(b.id,name,email,phone,body,now,source,metadata,now-600000,source,email).run();
 }catch(err){
  if(metadata&&!await env.DB.prepare('SELECT 1 FROM messages WHERE id=? AND attachments=?').bind(b.id,metadata).first())await cleanup();
  throw err;
 }
 if(!saved.meta.changes){
  await cleanup();
  if(await env.DB.prepare('SELECT 1 FROM messages WHERE id=?').bind(b.id).first())return json({ok:true});
  return error('Please wait ten minutes before sending another message.',429);
 }
 if(env.RESEND_API_KEY&&env.MAIL_FROM)ctx.waitUntil(notify(env).catch(()=>console.error('Notification unavailable')));
 return json({ok:true},201);
}
async function saveProject(db,b,method){
 const id=clean(b.id);
 if(!/^[a-z0-9-]{1,70}$/.test(id)||['work','top','skills','about','education','contact','experience'].includes(id))return error('Use a unique lowercase ID with letters, numbers or hyphens.');
 const current=(await projects(db,true)).find(p=>p.id===id);
 if(method==='POST'&&current)return error('Project ID already exists.',409);
 if(method!=='POST'&&(!current||current.revision!==b.revision))return error('Project changed. Reload the dashboard.',409);
 let data=null;
 if(method!=='DELETE'){
  const p={...current,id};
  for(const key of ['title','description','category','image','overview','status','challenge','github','liveUrl'])p[key]=clean(b[key]);
  p.featured=b.featured===true;
  p.technologies=Array.isArray(b.technologies)?[...new Set(b.technologies.map(clean).filter(Boolean))]:[];
  p.screenshots=Array.isArray(b.screenshots)?b.screenshots.map(clean).filter(Boolean):[];
  p.details=b.details;
  if(!p.title||!p.description||!p.category||p.category==='All'||!p.technologies.length||!p.details||Array.isArray(p.details)||typeof p.details!=='object'||Object.values(p.details).some(v=>typeof v!=='string'))return error('Check the required project fields.');
  for(const url of [p.image,p.github,p.liveUrl,...p.screenshots])if(url&&!/^https:\/\/[^\s]+$/i.test(url))return error('Use HTTPS links.');
  delete p.revision;
  data=JSON.stringify(p);
 }
 const result=await db.prepare('INSERT INTO edits(id,data,revision) VALUES(?,?,1) ON CONFLICT(id) DO UPDATE SET data=excluded.data,revision=edits.revision+1 WHERE edits.revision=? OR (edits.data IS NULL AND CAST(? AS integer)=1)').bind(id,data,current?.revision??-1,method==='POST'?1:0).run();
 return result.meta.changes?json({ok:true}):error('Reload to see the latest changes.',409);
}
async function profile(db,section){
 if(!db)return {data:initial[section],revision:0};
 const row=await db.prepare('SELECT data,revision FROM profile WHERE section=?').bind(section).first();
 return row?{data:JSON.parse(row.data),revision:row.revision}:{data:initial[section],revision:0};
}
async function publishSection(db,section,data,revision){
 if(!Number.isSafeInteger(revision)||revision<0)return false;
 const value=JSON.stringify(data);
 const stmt=revision===0?
  db.prepare('INSERT INTO profile(section,data,revision) VALUES(?,?,1) ON CONFLICT(section) DO NOTHING').bind(section,value):
  db.prepare('UPDATE profile SET data=?,revision=revision+1 WHERE section=? AND revision=?').bind(value,section,revision);
 return (await stmt.run()).meta.changes===1;
}
const conflict=()=>error('This section changed in another session. Reload it before saving.',409);
const splitSkills=value=>[...new Set(value.split(',').map(s=>s.trim()).filter(Boolean))];
const escapeText=value=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function renderJob(job){
 const highlights=job.highlights.split('\n').filter(Boolean).map(line=>{
  const [title,...rest]=line.split('|');
  return '<dt>'+escapeText(title)+'</dt><dd>'+escapeText(rest.join('|'))+'</dd>';
 }).join('');
 return '<article><small>'+escapeText(job.dates)+'</small><h3>'+escapeText(job.role)+'</h3><strong>'+escapeText(job.company)+'</strong><div class="expnotes"><p>'+escapeText(job.summary)+'</p><dl>'+highlights+'</dl></div></article>';
}
function renderStudy(entry){
 return '<dt>'+escapeText(entry.title)+'</dt><dd>'+escapeText(entry.institution)+' <small>'+escapeText(entry.detail)+'</small></dd>';
}
async function homepage(db){
 const names=['experience','education','certifications'];
 const rows=await Promise.all(names.map(name=>profile(db,name)));
 const page=files['/index.html'].replace(/{{(experience|education|certifications)}}/g,(_,key)=>{
  const items=rows[names.indexOf(key)].data;
  return items.map(key==='experience'?renderJob:renderStudy).join('')||'<p>No entries yet.</p>';
 });
 return new Response(page,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
}
async function updateResume(req,env,ctx){
 if(Number(req.headers.get('Content-Length')||Infinity)>4350000)return error('Maximum size is 4 MB.',413);
 const form=await req.formData();
 const file=form.get('resume');
 if(!(file instanceof File)||!file.size||file.size>4194304)return error('Choose a PDF or DOCX up to 4 MB.');
 const bytes=await file.arrayBuffer();
 const ext=file.name.split('.').pop().toLowerCase();
 const content=new TextDecoder().decode(bytes);
 if(!(ext==='pdf'&&content.startsWith('%PDF-')||ext==='docx'&&content.startsWith('PK')&&content.includes('word/document.xml')))return error('Please choose a valid PDF or DOCX.');
 const old=await profile(env.DB,'resume');
 if(Number(form.get('revision'))!==old.revision)return conflict();
 const key='resumes/'+crypto.randomUUID();
 const data={key,name:file.name.replace(/[^a-zA-Z0-9._ -]/g,'_').slice(-120),ext,updated:Date.now()};
 await env.BUCKET.put(key,bytes);
 if(!await publishSection(env.DB,'resume',data,old.revision)){
  await env.BUCKET.delete(key);
  return conflict();
 }
 if(old.data.key)ctx.waitUntil(env.BUCKET.delete(old.data.key));
 return json({ok:true});
}
async function downloadResume(env){
 const {data}=await profile(env.DB,'resume');
 const object=data.key?await env.BUCKET.get(data.key):null;
 if(data.key&&!object)return error('Résumé unavailable.',503);
 const body=object?object.body:Uint8Array.from(atob(files['/Dushyant-Kumar-Resume.docx']),c=>c.charCodeAt(0));
 return new Response(body,{headers:{...headers,'Content-Disposition':'attachment; filename="'+data.name+'"','Content-Type':data.ext==='pdf'?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}});
}
async function handle(req,env,ctx){
 const url=new URL(req.url),path=url.pathname,method=req.method,db=env.DB;
 const admin=path.startsWith('/admin')||path.startsWith('/api/admin')||path.startsWith('/attachments/');
 if(admin){
  if(!env.ADMIN_PASSWORD||env.ADMIN_PASSWORD.length<20||!db)return error('Set DATABASE_URL and a strong ADMIN_PASSWORD of at least 20 characters.',503);
  if(!authorized(req,env))return new Response('Sign in required',{status:401,headers:{...headers,'WWW-Authenticate':'Basic realm="Portfolio"'}});
 }
 if(path.startsWith('/attachments/'))return Response.redirect(url.origin+'/admin?attachment='+encodeURIComponent(path.split('/').pop()),302);
 const section=path.startsWith('/api/admin/profile/')?path.slice('/api/admin/profile/'.length):'';
 if(section&&!Object.hasOwn(initial,section))return error('Unknown section',404);
 if(!db&&path==='/api/messages')return error('Inbox unavailable. Please contact me by email or WhatsApp.',503);
 if(method==='GET'||method==='HEAD'){
  if(section){
   const current=await profile(db,section);
   if(section==='resume')delete current.data.key;
   return json(current);
  }
  if(path==='/'||path==='/index.html')return homepage(db);
  if(path==='/resume'||path==='/Dushyant-Kumar-Resume.docx')return downloadResume(env);
  if(path==='/skills.json'){
   const [skills,jobs]=await Promise.all(['skills','experience'].map(name=>profile(db,name)));
   return json({groups:Object.fromEntries(skills.data.map(g=>[g.group,splitSkills(g.items)])),jobs:jobs.data.map(j=>({company:j.company,skills:splitSkills(j.skills)}))});
  }
  if(path.startsWith('/api/admin/files/')){
   const row=await db.prepare('SELECT file_key,filename,size,attachments FROM messages WHERE id=?').bind(path.split('/').pop()).first();
   const index=Number(url.searchParams.get('index')||0);
   const item=Number.isInteger(index)?attachments(row)[index]:null;
   if(!item)return error('Attachment unavailable',404);
   const object=await env.BUCKET.get(item.key);
   if(!object)return error('Attachment unavailable',404);
   return new Response(object.body,{headers:{...headers,'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="'+item.filename+'"','Content-Security-Policy':"default-src 'none'; sandbox"}});
  }
  if(path==='/api/config')return json({siteKey:env.TURNSTILE_SECRET_KEY&&env.TURNSTILE_SITE_KEY||''});
  if(path==='/api/admin/messages'){
   const {results}=await db.prepare('SELECT id,name,email,phone,body,state,created::float8 AS created,file_key,filename,size,attachments FROM messages ORDER BY created DESC').all();
   return json(results.map(row=>{
    const list=attachments(row).map(({filename,size})=>({filename,size}));
    delete row.file_key;
    return {...row,attachments:list};
   }));
  }
  if(path==='/api/admin/projects')return json(await projects(db,true));
  if(path==='/projects.json')return json(await projects(db,false));
  const key=path==='/admin'||path==='/admin/'?'/admin.html':path==='/projects'?'/projects/index.html':path.endsWith('/')?path+'index.html':path;
  if(!Object.hasOwn(files,key)||key==='/admin.html'&&!admin)return error('Not found',404);
  const ext=key.split('.').pop();
  const mime={js:'text/javascript',css:'text/css',html:'text/html',json:'application/json',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}[ext];
  const body=ext==='docx'?Uint8Array.from(atob(files[key]),c=>c.charCodeAt(0)):files[key];
  return new Response(body,{headers:{...headers,'Content-Type':mime+(ext==='docx'?'':'; charset=utf-8')}});
 }
 if(req.headers.get('Origin')!==url.origin)return error('Invalid request',403);
 if(section==='resume'&&method==='POST')return updateResume(req,env,ctx);
 if(path==='/api/messages'&&method==='POST'&&req.headers.get('Content-Type')?.startsWith('multipart/form-data')){
  if(Number(req.headers.get('Content-Length')||Infinity)>4350000)return error('Maximum combined size is 4 MB.',413);
  const form=await req.formData();
  const uploads=form.getAll('attachment');
  if(!uploads.length||uploads.some(file=>!(file instanceof File)))return error('Choose a file.');
  return receive(req,env,ctx,Object.fromEntries(form),uploads);
 }
 if(!req.headers.get('Content-Type')?.startsWith('application/json'))return error('Invalid request',403);
 const raw=await req.text();
 if(raw.length>48000)return error('Request too large',413);
 let b;
 try{b=JSON.parse(raw)}catch{return error('Invalid request')}
 if(!b||typeof b!=='object')return error('Invalid request');

 if(section&&section!=='resume'&&method==='PUT'){
  const fields=Object.keys(initial[section][0]);
  if(!Array.isArray(b.data)||b.data.some(item=>!item||fields.some(key=>typeof item[key]!=='string')||!item[fields[0]].trim()||!item[fields[1]].trim()))return error('Fill out the required fields.');
  const rows=b.data.map(item=>Object.fromEntries(fields.map(key=>[key,item[key].trim()])));
  if(section==='skills'&&(new Set(rows.map(g=>g.group.toLowerCase())).size!==rows.length||rows.some(g=>!splitSkills(g.items).length)))return error('Use unique group names and include skills.');
  return await publishSection(db,section,rows,b.revision)?json({ok:true}):conflict();
 }
 if(path==='/api/messages'&&method==='POST')return receive(req,env,ctx,b);
 if(path==='/api/admin/projects'&&['POST','PUT','DELETE'].includes(method))return saveProject(db,b,method);
 if(path==='/api/admin/messages'&&typeof b.id==='string'){
  if(method==='DELETE'){
   const row=await db.prepare('SELECT file_key,attachments FROM messages WHERE id=?').bind(b.id).first();
   await Promise.all(attachments(row).map(item=>env.BUCKET.delete(item.key)));
   await db.prepare('DELETE FROM messages WHERE id=?').bind(b.id).run();
  }
  else if(method==='PATCH'&&['read','unread','archived'].includes(b.state))await db.prepare('UPDATE messages SET state=? WHERE id=?').bind(b.state,b.id).run();
  else return error('Invalid action');
  return json({ok:true});
 }
 return error('Not found',404);
}
export default {async fetch(req,env,ctx){
 try{return await handle(req,env,ctx)}catch{return error('Service unavailable. Please try again.',503)}
}};
