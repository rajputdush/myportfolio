export function storage(client){
 const DB={
  prepare(sql){
   let i=0;
   const statement=sql.replaceAll('?',()=>'$'+(++i));
   let args=[];
   const execute=()=>client.query(statement,args);
   return {
    bind(...values){args=values;return this},
    async first(){return (await execute()).rows[0]},
    async all(){return {results:(await execute()).rows}},
    async run(){return {meta:{changes:(await execute()).rowCount}}}
   };
  }
 };
 const BUCKET={
  async put(key,bytes){await client.query('INSERT INTO uploads(key,content) VALUES($1,$2)',[key,Buffer.from(bytes)])},
  async get(key){
   const row=(await client.query('SELECT content FROM uploads WHERE key=$1',[key])).rows[0];
   return row?{body:row.content}:null;
  },
  async delete(key){await client.query('DELETE FROM uploads WHERE key=$1',[key])}
 };
 return {DB,BUCKET};
}
