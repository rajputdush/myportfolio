import {createServer} from 'node:http';
import handler from './api/portfolio.js';
createServer(handler).listen(3000,'127.0.0.1',()=>console.log('http://127.0.0.1:3000'));
