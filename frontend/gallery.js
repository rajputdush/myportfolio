const find = selector => document.querySelector(selector);
const archive = document.body.classList.contains('archive');
const gallery = find('#gallery');
const modal = find('#project');
const theme = find('#theme');
function setTheme(dark) {
  document.documentElement.classList.toggle('dark', dark);
  theme.textContent = dark ? '☀' : '☾';
  theme.setAttribute('aria-pressed', dark);
}
setTheme(localStorage.getItem('theme') === 'dark');
theme.onclick = () => {
  const dark = !document.documentElement.classList.contains('dark');
  setTheme(dark);
  localStorage.setItem('theme', dark ? 'dark' : 'light');
};
function updatePage() {
  const range = document.documentElement.scrollHeight - innerHeight;
  find('#progress').style.width = (range > 0 ? scrollY / range * 100 : 0) + '%';
  for (const link of document.querySelectorAll('nav a')) {
    const section = document.getElementById(link.hash.slice(1));
    const box = section?.getBoundingClientRect();
    link.classList.toggle('active', archive ? link.hash === '#work' : box && box.top <= 160 && box.bottom > 160);
  }
}
addEventListener('scroll', updatePage, {passive:true});
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function button(label, click) {
  const b = el('button', label);
  b.onclick = click;
  return b;
}
function picture(src, alt) {
  const img = el('img');
  img.src = src;
  img.alt = alt;
  img.loading = 'lazy';
  return img;
}
function preview(p) {
  if (p.image) return picture(p.image, p.title);
  const template = document.getElementById('art-' + p.id);
  if (template) return template.content.firstElementChild.cloneNode(true);
  const art = el('div', '', 'art graphic');
  if (p.id === 'spare-parts') {
    art.classList.add('parts');
    for (let i=0; i<3; i++) art.append(el('i'));
  } else if (p.id === 'gym') {
    art.classList.add('gym');
    art.append(el('strong','GYM'),el('em','Member dashboard'));
  } else art.append(el('strong',p.title));
  return art;
}
function show(p) {
  const body = find('#content');
  const title = el('h2',p.title);
  title.id = 'project-title';
  body.replaceChildren(el('small',p.category),title,el('p',p.overview || p.description));
  const links = el('div','','actions');
  for (const [label,url] of [['Live site',p.liveUrl],['GitHub',p.github]]) {
    if (!url || !/^https?:\/\//i.test(url)) continue;
    const a = el('a',label,'primary');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener';
    links.append(a);
  }
  if (links.childElementCount) body.append(links);
  if (p.screenshots?.length) {
    p.screenshots.forEach((url,i)=>body.append(picture(url,p.title+' screenshot '+(i+1))));
  } else body.append(preview(p));
  if (p.challenge) body.append(el('h3','Engineering challenge'),el('p',p.challenge));
  body.append(el('h3','Tools & technologies'),el('p',p.technologies.join(' · ')));
  const list = el('dl');
  for (const [key,value] of Object.entries(p.details || {})) list.append(el('dt',key),el('dd',value));
  body.append(list);
  modal.showModal();
  modal.scrollTop = 0;
}
modal.onclick = e => {
  if (e.target === modal) modal.close();
};
function updatePager() {
  const first = gallery.firstElementChild;
  const end = gallery.scrollWidth - gallery.clientWidth;
  find('#pager').hidden = archive || !first || end < 2;
  if (!first || archive) return;
  const step = first.offsetWidth + 24;
  const current = Math.round(gallery.scrollLeft / step) + 1;
  find('#position').textContent = current + ' / ' + (1 + Math.round(end / step));
  find('#prev').disabled = gallery.scrollLeft < 2;
  find('#next').disabled = gallery.scrollLeft >= end - 2;
}
for (const [id,direction] of [['#prev',-1],['#next',1]]) {
  find(id).onclick = () => gallery.scrollBy({left:direction*(gallery.firstElementChild.offsetWidth+24)});
}
gallery.onscroll = updatePager;
new ResizeObserver(()=>{updatePager();updatePage()}).observe(gallery);
function setup(projects) {
  const pool = projects.filter(p=>archive || p.featured !== false);
  const categories = ['All',...new Set(pool.map(p=>p.category))];
  function display(category) {
    const items = pool.filter(p=>category === 'All' || p.category===category);
    for (const b of find('#filters').children) b.setAttribute('aria-pressed',b.textContent===category);
    gallery.replaceChildren();
    for (const p of items) {
      const card = el('article');
      const open = button('View project',()=>show(p));
      open.setAttribute('aria-label','View project '+p.title);
      card.append(preview(p),el('small',[p.category,p.status].filter(Boolean).join(' · ')),el('h3',p.title),el('p',p.description),el('div',p.technologies.slice(0,3).join(' · '),'stack'),open);
      gallery.append(card);
    }
    gallery.scrollLeft = 0;
    find('#notice').textContent = items.length ? '' : 'No projects in this category.';
    if (!archive) find('#all').href='/projects/?category='+encodeURIComponent(category);
    updatePager();
    updatePage();
  }
  for (const name of categories) find('#filters').append(button(name,()=>display(name)));
  const initial = new URLSearchParams(location.search).get('category');
  display(categories.includes(initial) ? initial : 'All');
  function deepLink() {
    const p = projects.find(item=>'#'+item.id===location.hash);
    if (p) {find('#work').scrollIntoView();show(p);}
  }
  addEventListener('hashchange',deepLink);
  deepLink();
  if (!archive) loadSkills(projects);
}
async function loadSkills(projects) {
  const {groups,jobs} = await (await fetch('/skills.json')).json();
  for (const [group,skills] of Object.entries(groups)) {
    const block=el('div'), pills=el('div','','pills');
    block.append(el('h3',group),pills);
    find('.toolgrid').append(block);
    for (const skill of skills) {
      const matches=projects.filter(p=>p.technologies.includes(skill));
      const roles=jobs.filter(job=>job.skills.includes(skill));
      const count=matches.length+roles.length;
      if (!count) {pills.append(el('span',skill));continue;}
      const panel=el('aside','','uses');
      panel.popover='auto';
      const close=button('×',()=>panel.hidePopover());
      close.className='close';
      close.setAttribute('aria-label','Close');
      panel.append(close,el('small','USED IN'),el('h3',skill));
      for (const p of matches) panel.append(button(p.title,()=>{panel.hidePopover();show(p)}));
      for(const role of roles) panel.append(button(role.company,()=>{panel.hidePopover();location.hash='experience'}));
      document.body.append(panel);
      const chip=el('button',skill);
      chip.popoverTargetElement=panel;
      chip.append(el('sup',String(count)));
      pills.append(chip);
    }
  }
  updatePage();
  if (['#education','#contact'].includes(location.hash)) find(location.hash).scrollIntoView();
}
const projectData = fetch('/projects.json').then(r=>r.json());
projectData.then(setup).catch(()=>find('#notice').textContent='Projects could not load. Please refresh the page.');
