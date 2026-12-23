const express=require('express'),crypto=require('crypto'),{Pool}=require('pg'),S=require('./stats');
const {DATABASE_URL,ADMIN_CODE,SESSION_SECRET,PGSSL,PORT=3000}=process.env;
if(!DATABASE_URL||!ADMIN_CODE||!SESSION_SECRET)throw Error('Set DATABASE_URL, ADMIN_CODE and SESSION_SECRET');
const db=new Pool({connectionString:DATABASE_URL,ssl:PGSSL==='off'?false:{rejectUnauthorized:false}});
const app=express();app.use(express.json({limit:'1mb'}),express.static('public'));
const hash=s=>crypto.createHash('sha256').update(s).digest();
const sign=v=>crypto.createHmac('sha256',SESSION_SECRET+ADMIN_CODE).update(v).digest('hex');
const isAdmin=req=>{const m=/(?:^|; )ncpba=(\d+)\.([a-f0-9]{64})/.exec(req.headers.cookie||'');return!!m&&+m[1]>Date.now()&&crypto.timingSafeEqual(Buffer.from(m[2]),Buffer.from(sign(m[1])))};
const admin=(req,res,next)=>isAdmin(req)?next():res.status(401).json({error:'Admin access required'});
const wrap=f=>(req,res)=>f(req,res).catch(e=>res.status(e.status||400).json({error:e.message}));
const cookie=(res,v,age)=>res.setHeader('Set-Cookie',`ncpba=${v}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${process.env.RENDER?'; Secure':''}`);
let tries=0;setInterval(()=>tries=0,6e5);
app.post('/api/login',(req,res)=>{
  if(tries>=10)return res.status(429).json({error:'Too many attempts. Wait 10 minutes.'});
  if(!crypto.timingSafeEqual(hash(String(req.body.code)),hash(ADMIN_CODE))){tries++;return res.status(401).json({error:'Incorrect admin code'})}
  const exp=String(Date.now()+288e5);cookie(res,exp+'.'+sign(exp),28800);res.json({ok:true});
});
app.post('/api/logout',(req,res)=>{cookie(res,'',0);res.json({ok:true})});
const KINDS=['teams','players','games','news'];
const flat=r=>({...r.data,id:r.id});
app.get('/api/data',wrap(async(req,res)=>{
  const {rows}=await db.query('select * from items order by id');
  const out={admin:isAdmin(req)};
  for(const k of KINDS)out[k]=rows.filter(r=>r.kind===k).map(flat).map(({importJson,fingerprint,...x})=>x);
  res.json(out);
}));
app.get('/api/log',admin,wrap(async(req,res)=>res.json((await db.query('select * from log order by id desc limit 100')).rows)));
async function tx(fn){const c=await db.connect();try{await c.query('begin');await c.query('select pg_advisory_xact_lock(1)');const r=await fn(c);await c.query('commit');return r}catch(e){await c.query('rollback');throw e}finally{c.release()}}
const get=async(c,kind,id)=>{const r=(await c.query('select * from items where kind=$1 and id=$2',[kind,+id||0])).rows[0];if(!r)throw Error(kind.slice(0,-1)+' not found');return flat(r)};
async function save(c,kind,d,old){
  const {id,...data}=d;
  const r=id?await c.query('update items set data=$1 where id=$2 returning id',[data,id]):await c.query('insert into items(kind,data) values($1,$2) returning id',[kind,data]);
  await c.query('insert into log(action,old,new) values($1,$2,$3)',[`${id?'Edited':'Created'} ${kind} #${r.rows[0].id}`,old||null,data]);
  return r.rows[0].id;
}
async function check(c,kind,d){
  const need={teams:['name'],players:['username','teamId'],games:['homeId','awayId','date','season'],news:['title','body']}[kind];
  for(const k of need)if(!d[k])throw Error(k+' is required');
  for(const k of ['color','color2','accent','background'])if(d[k]&&!/^#[0-9a-f]{6}$/i.test(d[k]))throw Error('Colors must be #RRGGBB');
  if(kind==='players'){
    await get(c,'teams',d.teamId);
    const r=await c.query("select 1 from items where kind='players' and lower(data->>'username')=lower($1) and id<>$2",[d.username,d.id||0]);
    if(r.rowCount)throw Error('That username already exists');
  }
  if(kind==='games'){
    if(d.homeId==d.awayId)throw Error('Choose two different teams');
    await get(c,'teams',d.homeId);await get(c,'teams',d.awayId);
    for(const l of d.lines||[]){
      l.stats=S.line(l.stats,l.username,[]);
      if(l.playerId){const p=await get(c,'players',l.playerId);if(!d.id&&p.teamId!=(l.side==='Home'?d.homeId:d.awayId))throw Error('Player is on the other team')}
    }
    if(d.lines?.length){d.homeScore=S.score(d.lines,'Home');d.awayScore=S.score(d.lines,'Away')}
    if(d.status==='Final'&&(d.homeScore==null||d.awayScore==null||+d.homeScore===+d.awayScore))throw Error('A final game needs two different scores');
  }
}
app.post('/api/:kind',admin,wrap(async(req,res)=>{
  const {kind}=req.params;if(!KINDS.includes(kind))throw Error('Unknown type');
  res.json({id:await tx(async c=>{
    const b={...req.body},old=b.id?await get(c,kind,b.id):null,d={...old,...b};
    if(old&&kind==='games'&&old.lines?.length&&(old.homeId!=d.homeId||old.awayId!=d.awayId))throw Error('Remove the player stats before changing teams');
    await check(c,kind,d);return save(c,kind,d,old);
  })});
}));
app.delete('/api/:kind/:id',admin,wrap(async(req,res)=>{
  const {kind,id}=req.params;if(!KINDS.includes(kind))throw Error('Unknown type');
  await tx(async c=>{
    const old=await get(c,kind,id);
    if(kind==='teams'||kind==='players'){
      const all=(await c.query("select * from items where kind in ('players','games')")).rows.map(flat);
      if(all.some(x=>kind==='teams'?[x.teamId,x.homeId,x.awayId].includes(+id):x.lines?.some(l=>l.playerId==id)))throw Error('Still used by players or games. Remove those first.');
    }
    await c.query('delete from items where id=$1',[id]);
    await c.query('insert into log(action,old) values($1,$2)',[`Deleted ${kind} #${id}`,old]);
  });res.json({ok:true});
}));
app.post('/api/import/preview',admin,wrap(async(req,res)=>res.json(S.parse(req.body.json))));
app.post('/api/import/confirm',admin,wrap(async(req,res)=>{
  const {gameId,json,matches={},replace}=req.body,{rows}=S.parse(json);
  const fingerprint=hash(JSON.stringify(['Home','Away'].map(s=>rows.filter(r=>r.side===s).map(r=>[r.username,Object.values(r.stats)]).sort()))).toString('hex');
  await tx(async c=>{
    const g=await get(c,'games',gameId),old={...g};
    const dup=(await c.query("select id from items where kind='games' and data->>'fingerprint'=$1 and id<>$2",[fingerprint,g.id])).rows[0];
    if(dup)throw Object.assign(Error('This export is already imported in game #'+dup.id),{status:409});
    if(g.lines?.length&&!replace)throw Object.assign(Error('This game already has stats. Tick "Replace" to overwrite.'),{status:409});
    const used=new Set();
    for(const r of rows){
      const m=matches[r.side+':'+r.username],teamId=r.side==='Home'?g.homeId:g.awayId;
      if(m==='new'){const p={username:r.username,teamId};await check(c,'players',p);r.playerId=await save(c,'players',p)}
      else if(m){const p=await get(c,'players',m);if(p.teamId!=teamId)throw Error(r.username+': player is not on the '+r.side+' team');if(used.has(p.id))throw Error('A player was matched twice');r.playerId=p.id}
      if(r.playerId)used.add(+r.playerId);
    }
    Object.assign(g,{lines:rows,status:'Final',importJson:json,fingerprint,homeScore:S.score(rows,'Home'),awayScore:S.score(rows,'Away')});
    await check(c,'games',g);await save(c,'games',g,old);
  });res.json({ok:true});
}));
(async()=>{
  await db.query('create table if not exists items(id serial primary key,kind text not null,data jsonb not null);create table if not exists log(id serial primary key,at timestamptz default now(),action text,old jsonb,new jsonb)');
  app.listen(PORT,()=>console.log('NCPBA on '+PORT));
})();
