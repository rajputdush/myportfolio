(() => {
 const root=document.createElement('div');
 root.innerHTML=`<button class="chat-launch" aria-label="Open contact options"><span></span>Let’s talk</button>
 <dialog class="chat" aria-label="Contact Dushyant"><button type="button" class="dismiss" aria-label="Close contact panel">×</button>
 <h2>Let’s talk<span>.</span></h2><p>Have a question or an opportunity in mind?</p>
 <div class="modes"><button aria-pressed="true">Leave a message</button><button aria-pressed="false">WhatsApp</button></div>
 <form><label>Your name<input name="name" autocomplete="name" maxlength="90" required></label>
 <div class="direct"><label>Email<input type="email" name="email" autocomplete="email" required maxlength="254"></label>
 <label>Phone (optional)<input type="tel" name="phone" autocomplete="tel" maxlength="30"></label></div>
 <input name="website" tabindex="-1" autocomplete="off" hidden>
 <label>Message<textarea name="body" rows="4" required maxlength="3000"></textarea></label>
 <label>Attachments (optional)<input type="file" multiple name="attachment" accept=".pdf,.jpg,.jpeg,.png,.docx"></label>
 <small>PDF, JPG, PNG or DOCX · 5 files max, 4 MB total</small>
 <div class="file-list"></div>
 <div id="verify"></div><p class="explain">Your message goes to my private inbox. I’ll reply by email.</p>
 <button class="send">Send message</button></form><p role="status"></p></dialog>`;
 document.body.append(root);
 const panel=root.querySelector('dialog'),form=panel.querySelector('form'),status=panel.querySelector('[role=status]');
 const modes=panel.querySelectorAll('.modes button'),send=form.querySelector('.send');
 let whatsapp=false,id=crypto.randomUUID(),busy=false;
 const open=()=>{panel.showModal();panel.scrollTop=0};
 root.querySelector('.chat-launch').onclick=open;
 document.querySelector('.contact').onclick=e=>{e.preventDefault();open()};
 panel.querySelector('.dismiss').onclick=()=>panel.close();
 panel.onclick=e=>{if(e.target===panel&&e.clientX<panel.getBoundingClientRect().left)panel.close()};
 const fileInput=form.elements.attachment;
 const list=form.querySelector('.file-list');
 let selected=[];
 function refresh(){
  const attached=selected.length>0;
  list.replaceChildren();
  for(const [index,file] of selected.entries()){
   const row=document.createElement('div');
   const remove=document.createElement('button');
   remove.type='button';
   remove.className='remove-file';
   remove.textContent='Remove';
   remove.setAttribute('aria-label','Remove '+file.name);
   remove.onclick=()=>{selected.splice(index,1);form.oninput();refresh()};
   row.append(file.name+' ('+Math.ceil(file.size/1024)+' KB)',remove);
   list.append(row);
  }
  form.querySelector('#verify').hidden=whatsapp&&!attached;
  form.querySelector('.explain').textContent=whatsapp
   ?attached?'Your files will be saved in my private inbox before WhatsApp opens. The draft will include a link only I can open. Press Send in WhatsApp to share your message.':'WhatsApp will open with your draft. Press Send there to deliver it.'
   :'Your message and any attachments go to my private inbox. I’ll reply by email.';
  send.textContent=whatsapp?(attached?'Upload & continue to WhatsApp':'Continue to WhatsApp'):'Send message';
 }
 fileInput.onchange=()=>{
  const added=Array.from(fileInput.files);
  fileInput.value='';
  const next=[...selected,...added];
  if(next.length>5||next.reduce((sum,f)=>sum+f.size,0)>4194304){
   status.textContent='Selection exceeds 5 files or 4 MB. Please select fewer files.';
   return;
  }
  if(added.some(f=>!f.size||f.size>4194304||!/[.](pdf|png|jpe?g|docx)$/i.test(f.name))){
   status.textContent='Select PDF, PNG, JPG or DOCX files up to 4 MB each. Empty files cannot be uploaded.';
   return;
  }
  selected=next;
  form.oninput();
  refresh();
 };
 modes.forEach((btn,i)=>btn.onclick=()=>{
  if(busy)return;
  whatsapp=i===1;
  modes.forEach(b=>b.setAttribute('aria-pressed',b===btn));
  form.querySelector('.direct').hidden=whatsapp;
  form.elements.email.disabled=whatsapp;
  form.elements.phone.disabled=whatsapp;
  form.elements.body.maxLength=whatsapp?1000:3000;
  id=crypto.randomUUID();refresh();
  status.textContent='';
 });
 form.oninput=()=>{id=crypto.randomUUID();status.textContent=''};
 form.onsubmit=async e=>{
  e.preventDefault();
  if(busy)return;
  const data=Object.fromEntries(new FormData(form));
  if(!data.name.trim()||!data.body.trim()){status.textContent='Please enter your name and message.';return}
  const attached=selected.length>0;
  const text='Hi Dushyant, I’m '+data.name.trim()+'.\n\n'+data.body.trim();
  const waUrl=message=>'https://wa.me/919999326789?text='+encodeURIComponent(message);
  if(whatsapp&&!attached){
   window.open(waUrl(text),'_blank','noopener,noreferrer');
   return;
  }
  delete data.attachment;
  const payload=new FormData(form);
  payload.delete('attachment');
  selected.forEach(file=>payload.append('attachment',file));
  payload.set('id',id);
  if(whatsapp){payload.set('channel','whatsapp');payload.delete('body')}
  busy=send.disabled=true;
  form.inert=true;
  status.textContent='Sending…';
  try{
   const res=await fetch('/api/messages',attached?{method:'POST',body:payload}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,id})});
   const result=await res.json();
   if(!res.ok||!result.ok)throw Error(result.error||'Please try again.');
   if(whatsapp){
    const link=document.createElement('a');
    link.href=waUrl(text+'\n\nAttachments: '+location.origin+'/attachments/'+id);
    link.textContent='Open WhatsApp';link.target='_blank';link.rel='noopener';link.className='inline';
    status.replaceChildren('Upload complete. ',link,' and press Send.');
    selected=[];form.reset();id=crypto.randomUUID();refresh();
    link.click();
    return;
   }
   selected=[];form.reset();id=crypto.randomUUID();refresh();
   status.textContent='Message received. Thanks for getting in touch!';
  }catch(err){status.textContent=err.message||'Please try again.'}
  finally{busy=send.disabled=form.inert=false;window.turnstile?.reset();status.scrollIntoView({block:'nearest'})}
 };
 fetch('/api/config').then(r=>r.json()).then(config=>{
  if(config.siteKey){
   const box=form.querySelector('#verify');box.className='cf-turnstile';box.dataset.sitekey=config.siteKey;
   const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js';document.head.append(script);
  }
 }).catch(()=>{});
})();
