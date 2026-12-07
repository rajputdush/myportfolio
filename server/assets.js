import {readFileSync,readdirSync} from 'node:fs';
export const initial=JSON.parse(readFileSync('server/profile.json','utf8'));
export const files={};
for(const dir of ['frontend','admin']){
 for(const name of readdirSync(dir,{recursive:true,withFileTypes:true})){
  if(!name.isFile())continue;
  const path=name.parentPath+'/'+name.name;
  if(!/\.(html|css|js|json|docx)$/.test(path))continue;
  files[path.slice(dir.length)]=readFileSync(path,name.name.endsWith('.docx')?'base64':'utf8');
 }
}
