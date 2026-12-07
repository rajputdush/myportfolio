const main=document.querySelector('main'),statusLine=document.querySelector('[role=status]');
const tabs=document.querySelectorAll('#tabs button');
let filter='Inbox',request=0;
function node(tag,text){
 const n=document.createElement(tag);n.textContent=text;return n;
}
function action(text,fn){
 const b=node('button',text);b.type='button';b.onclick=fn;
 if(text==='Delete')b.className='danger';
 return b;
}
async function api(path,method='GET',body){
 const response=await fetch('/api/admin/'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const result=await response.json();
 if(!response.ok)throw Error(result.error);
 return result;
}
async function change(path,method,data){
 if(method==='DELETE'&&!confirm('Permanently delete this '+(path==='messages'?'message':'project')+'?'))return;
 try{
  main.inert=true;
  await api(path,method,data);
  await load(path);
 }catch(err){statusLine.textContent=err.message}
 finally{main.inert=false}
}
function inbox(rows){
 for(const label of ['Inbox','Unread','Read','Archived']){
  const chosen=rows.filter(m=>label==='Inbox'?m.state!=='archived':m.state===label.toLowerCase());
  const toggle=action(label+' ('+chosen.length+')',()=>{filter=label;main.replaceChildren();inbox(rows)});
  toggle.setAttribute('aria-pressed',filter===label);main.append(toggle);
 }
 const visible=rows.filter(m=>filter==='Inbox'?m.state!=='archived':m.state===filter.toLowerCase());
 if(!visible.length)main.append(node('p','No messages here yet.'));
 for(const m of visible){
  const row=node('article','');
  const text=node('p',m.body);text.className='message';
  const email=node('a',m.email);email.href='mailto:'+encodeURIComponent(m.email)+'?subject=Re%3A%20Portfolio%20message';
  row.append(node('small',m.state.toUpperCase()+' · '+new Date(m.created).toLocaleString()),node('h3',m.name));
  if(m.email)row.append(email);
  for(const [index,file] of m.attachments.entries()){
   const download=node('a','Download '+file.filename+' ('+Math.ceil(file.size/1024)+' KB)');
   download.href='/api/admin/files/'+encodeURIComponent(m.id)+'?index='+index;
   download.download=file.filename;
   row.append(node('br',''),download);
  }
  if(m.phone){const tel=node('a',m.phone);tel.href='tel:'+m.phone.replace(/[^+0-9]/g,'');row.append(' · ',tel)}
  row.append(text);
  for(const state of ['read','unread','archived'].filter(s=>s!==m.state)){
   row.append(action(state==='archived'?'Archive':'Mark '+state,()=>change('messages','PATCH',{id:m.id,state})));
  }
  row.append(action('Delete',()=>change('messages','DELETE',{id:m.id})));main.append(row);
 }
}
function edit(p={}){
 const form=node('form','');
 form.append(node('h3',p.id?'Edit project':'New project'));
 function field(key,label,type='text',value=p[key]||''){
  const wrap=node('label',label);
  const ctrl=node(type==='textarea'?'textarea':'input','');
  if(type==='textarea')ctrl.rows=4;else ctrl.type=type;
  if(type==='checkbox')ctrl.checked=p.featured!==false;else ctrl.value=value;
  ctrl.name=key;ctrl.required=['id','title','description','category','technologies'].includes(key);
  if(key==='id'){ctrl.readOnly=!!p.id;ctrl.pattern='[a-z0-9\\-]{1,70}'}
  wrap.append(ctrl);form.append(wrap);
 }
 field('title','Project title');field('id','Unique ID (lowercase, e.g. weather-app)');
 field('category','Category (Web, Android, Backend or another category)');
 field('featured','Show on homepage ','checkbox');
 field('description','Card description','textarea');field('overview','Full overview','textarea');
 field('technologies','Technologies, separated by commas','text',p.technologies?.join(', '));
 field('status','Status (optional)');field('liveUrl','Live URL','url');field('github','GitHub URL','url');
 field('image','Cover image URL','url');field('screenshots','Screenshot URLs, one per line','textarea',p.screenshots?.join('\n'));
 field('challenge','Engineering challenge and solution','textarea');
 const details=node('div','');
 function addDetail(key='',value=''){
  const pair=node('fieldset','');
  const title=node('input',''),body=node('textarea','');
  title.placeholder='Technology or feature';body.placeholder='How you used it';title.value=key;body.value=value;
  title.required=body.required=true;
  pair.append(title,body,action('Remove detail',()=>pair.remove()));details.append(pair);
 }
 for(const [k,v] of Object.entries(p.details||{}))addDetail(k,v);
 const save=node('button','Save project');save.className='save';
 form.append(details,action('Add detail',()=>addDetail()),save,action('Cancel',()=>load('projects')));
 form.onsubmit=e=>{
  e.preventDefault();
  const data=Object.fromEntries(new FormData(form));
  data.featured=form.elements.featured.checked;
  data.revision=p.revision;
  data.technologies=data.technologies.split(',');
  data.screenshots=data.screenshots.split('\n');
  data.details=Object.fromEntries([...details.children].map(pair=>[pair.children[0].value.trim(),pair.children[1].value]));
  if(Object.keys(data.details).length!==details.children.length){statusLine.textContent='Use a different heading for each detail.';return}
  change('projects',p.id?'PUT':'POST',data);
 };
 main.replaceChildren(form);window.scrollTo(0,0);
}
const fields={
 experience:{role:'Job title',company:'Company',dates:'Dates',summary:'Summary',highlights:'Highlights, one per line (heading | description)',skills:'Technologies used, separated by commas'},
 education:{title:'Qualification',institution:'School or university',detail:'Dates'},
 certifications:{title:'Certificate',institution:'Issued by',detail:'Description or date'},
 skills:{group:'Group name',items:'Skills, separated by commas'}
};
const nouns={experience:'role',education:'qualification',certifications:'certificate',skills:'skill group'};
async function saveProfile(path,body){
 main.inert=true;
 tabs.forEach(t=>t.disabled=true);
 statusLine.textContent='Saving…';
 try{
  const response=await fetch('/api/admin/'+path,body instanceof FormData?
    {method:'POST',body}:{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const result=await response.json();
  if(!response.ok)throw Error(result.error);
  await load(path);
  if(!statusLine.textContent)statusLine.textContent='Saved to your portfolio.';
 }catch(err){statusLine.textContent=err.message}
 finally{main.inert=false;tabs.forEach(t=>t.disabled=false)}
}
function resumeEditor(path,{data,revision}){
 const form=node('form','');
 const link=node('a',data.name);
 link.href='/resume';link.download='';
 const label=node('label','New résumé');
 const input=node('input','');
 input.type='file';input.name='resume';input.accept='.pdf,.docx';input.required=true;
 label.append(input);
 const save=node('button','Replace résumé');save.className='save';
 form.append(node('h3','Current download'),link,node('p',data.updated?'Updated '+new Date(data.updated).toLocaleString():'Original résumé'),label,node('p','PDF or DOCX up to 4 MB. This file will be available to anyone who can view your portfolio.'),save);
 form.onsubmit=e=>{
  e.preventDefault();
  if(input.files[0].size>4194304){statusLine.textContent='Please choose a file up to 4 MB.';return}
  const payload=new FormData(form);payload.set('revision',revision);
  saveProfile(path,payload);
 };
 main.append(form);
}
function profileEditor(path,{data,revision}){
 const key=path.split('/')[1];
 if(key==='resume')return resumeEditor(path,{data,revision});
 const labels=fields[key],noun=nouns[key];
 const save=rows=>saveProfile(path,{revision,data:rows});
 function editor(index){
  const entry=data[index]||{};
  const form=node('form','');
  form.append(node('h3',(data[index]?'Edit ':'Add ')+noun));
  Object.entries(labels).forEach(([name,title],i)=>{
   const label=node('label',title);
   const long=['summary','highlights','items','skills'].includes(name);
   const input=node(long?'textarea':'input','');
   if(long)input.rows=name==='highlights'?7:3;
   input.name=name;input.value=entry[name]||'';input.required=i<2;
   label.append(input);form.append(label);
  });
  const submit=node('button','Save changes');submit.className='save';
  form.append(submit,action('Cancel',()=>load(path)));
  form.onsubmit=e=>{
   e.preventDefault();
   const rows=data.slice();rows[index]=Object.fromEntries(new FormData(form));save(rows);
  };
  main.replaceChildren(form);form.querySelector('input').focus();
 }
 main.append(action('Add '+noun,()=>editor(data.length)));
 data.forEach((entry,index)=>{
  const row=node('article','');
  const [title,subtitle,detail]=Object.keys(labels).map(k=>entry[k]);
  row.append(node('h3',title),node('p',[subtitle,detail].filter(Boolean).join(' · ')),action('Edit',()=>editor(index)));
  for(const [direction,offset] of [['Move up',-1],['Move down',1]]){
   const other=index+offset;
   if(data[other])row.append(action(direction,()=>{
    const rows=data.slice();[rows[other],rows[index]]=[rows[index],rows[other]];save(rows);
   }));
  }
  row.append(action('Delete',()=>{if(confirm('Remove '+title+' from your portfolio?'))save(data.filter((_,i)=>i!==index))}));
  main.append(row);
 });
 if(!data.length)main.append(node('p','No entries yet.','empty'));
}
async function load(path){
 const ticket=++request;
 statusLine.textContent='Loading…';
 main.replaceChildren();
 tabs.forEach(t=>{
  const active=t.dataset.path===path;
  t.setAttribute('aria-pressed',active);
  if(active)document.querySelector('h1').textContent=t.textContent;
 });
 try{
  const rows=await api(path);
  if(ticket!==request)return;
  main.replaceChildren();statusLine.textContent='';
  if(path.startsWith('profile/'))return profileEditor(path,rows);
  if(path==='messages'){
   const linked=rows.find(row=>row.id===requestedFile);
   if(linked&&location.search){
    filter=linked.state==='archived'?'Archived':'Inbox';
    rows.splice(rows.indexOf(linked),1);
    rows.unshift(linked);
    history.replaceState(null,'','/admin');
   }else if(requestedFile&&location.search)statusLine.textContent='The requested attachment is unavailable.';
   inbox(rows);
   return;
  }
  main.append(action('Add project',()=>edit()));
  for(const p of rows){
   const row=node('article','');
   row.append(node('h3',p.title),node('p',p.category+(p.featured?' · Featured':'')),action('Edit',()=>edit(p)),action('Delete',()=>change(path,'DELETE',{id:p.id,revision:p.revision})));
   main.append(row);
  }
 }catch(err){statusLine.textContent=err.message}
}
tabs.forEach(tab=>tab.onclick=()=>load(tab.dataset.path));
const requestedFile=new URLSearchParams(location.search).get('attachment');
load('messages');
