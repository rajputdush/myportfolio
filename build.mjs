import {mkdirSync,writeFileSync} from 'node:fs';
mkdirSync('public',{recursive:true});
writeFileSync('public/robots.txt','User-agent: *\nDisallow: /admin\nDisallow: /api/\n');
