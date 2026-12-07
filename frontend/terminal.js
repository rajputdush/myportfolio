(() => {
  const input = find('#command');
  const output = find('#output');
  const screen = find('.screen');
  const history = [];
  let index = 0, draft = '', projects = [];
  projectData.then(data => { projects = data; }).catch(() => {});
  const sections = ['about','skills','experience','education','contact'];
  const commands = ['whoami','projects','open',...sections,'github','resume','clear','help','neofetch','sudo hire me'];
  function line(text, cls) {
    const row = el('div',text,cls);
    output.append(row);
    return row;
  }
  function identity() {
    line('Dushyant Kumar','identity');
    line(find('.role').textContent);
    line('New Delhi, India','note');
  }
  function shortcut(name, command=name) {
    const action = button(name,()=>run(command));
    action.type = 'button';
    return action;
  }
  function help() {
    const choices = line('', 'choices');
    for (const name of commands.slice(0,-1)) choices.append(shortcut(name));
    line('Try open passvault or use Tab to complete a command.', 'note');
  }
  function list() {
    if (!projects.length) return line('Project data unavailable. Try projects again shortly.');
    for (const p of projects) line('').append(shortcut(p.title,'open '+p.id),' · '+p.category);
  }
  function run(raw) {
    const command = raw.trim().replace(/\s+/g,' ').toLowerCase();
    if (!command) return;
    finishIntro();
    history.push(command);
    index = history.length;
    draft = input.value = '';
    line('~ $ '+command,'echo');
    if (command==='clear') output.replaceChildren();
    else if (command==='whoami') identity();
    else if (command==='help') help();
    else if (command==='projects' || command==='open') list();
    else if (command.startsWith('open ')) {
      const query = command.slice(5);
      const p = projects.find(item=>[item.id,item.title].some(name=>name.toLowerCase()===query));
      if (p) show(p);
      else { line('Choose a project below.'); list(); }
    } else if (sections.includes(command)) {
      const section = find('#'+command);
      const link = el('a',section.querySelector('h2').textContent);
      link.href = '#'+command;
      line('').append(link);
      if (command==='contact') line('').append(find('.mail').cloneNode(true));
      section.scrollIntoView();
      section.tabIndex = -1;
      section.focus({preventScroll:true});
    } else if (command==='github') {
      const a = find('.foot a').cloneNode(true);
      a.target='_blank';
      a.rel='noopener';
      line('').append(a);
      a.click();
    } else if (command==='resume') {
      line('Download requested.').append(' ',find('[download]').cloneNode(true));
      find('[download]').click();
    } else if (command==='neofetch') {
      identity();
      line('Stack  React · Node.js · Kotlin · PostgreSQL');
      line('Projects  '+projects.length);
    } else if (command==='sudo hire me') {
      line('Access granted. Let’s talk!').append(' ',find('.mail').cloneNode(true));
    } else line('Unknown command. Try help.','note');
    screen.scrollTop=screen.scrollHeight;
  }
  find('#prompt').onsubmit = event => {
    event.preventDefault();
    run(input.value);
  };
  input.onkeydown = event => {
    if (event.key==='Tab' && !event.shiftKey && input.value.trim()) {
      const options = commands.concat(projects.map(p=>'open '+p.id));
      const matches = options.filter(c=>c.startsWith(input.value.toLowerCase()));
      if (matches.length===1 && matches[0]!==input.value) {
        event.preventDefault();
        input.value = matches[0];
      } else if (matches.length>1 && !matches.includes(input.value)) {
        const choices = line('','choices');
        matches.forEach(c=>choices.append(shortcut(c)));
        screen.scrollTop=screen.scrollHeight;
      }
    }
    if (!['ArrowUp','ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    if (index===history.length) draft=input.value;
    index=Math.max(0,Math.min(history.length,index+(event.key==='ArrowUp'?-1:1)));
    input.value=history[index] ?? draft;
  };
  for (const cmd of ['help','projects','skills','contact','clear']) find('#shortcuts').append(shortcut(cmd));
  const intro = line('~ $ ','echo');
  let timer;
  function finishIntro() {
    if (!timer) return;
    clearInterval(timer);
    timer=null;
    intro.textContent='~ $ whoami';
    identity();
    line('~ $ help','echo');
    line('Choose a shortcut below or type a command.');
    line('Try “projects” to explore my work.','note');
  }
  let pos=0;
  timer=setInterval(()=>{
    intro.textContent+='whoami'[pos++];
    if (pos===6) finishIntro();
  },65);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) finishIntro();
  input.addEventListener('focus',finishIntro,{once:true});
})();
