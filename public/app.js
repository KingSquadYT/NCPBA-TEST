let D,parsed;
const $=s=>document.querySelector(s),E=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const find=(k,id)=>D[k].find(x=>x.id==id)||{};
const api=async(u,b,method=b?'POST':'GET')=>{const r=await fetch('/api/'+u,{method,headers:{'Content-Type':'application/json'},body:b&&JSON.stringify(b)}),j=await r.json();if(!r.ok)throw Error(j.error);return j};
const img=u=>/^https?:/.test(u)?`<img src="${E(u)}" alt=""> `:'';
const team=id=>{const t=find('teams',id);return`<a href="#team/${t.id}">${img(t.logo)}${E(t.name)}</a>`};
const player=l=>l.playerId?`<a href="#player/${l.playerId}">${E(find('players',l.playerId).username)}</a>`:E(l.username);
const table=(h,r)=>r.length?`<div class="card"><table><thead><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${r.map(c=>`<tr>${c.map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'<p class="card">Nothing here yet.</p>';
const when=d=>new Date(d).toLocaleString([], {dateStyle:'medium',timeStyle:'short'})+' '+new Date(d).toLocaleTimeString([],{timeZoneName:'short'}).split(' ').pop();
const until=d=>{const m=Math.floor((new Date(d)-Date.now())/6e4);return m>0?`in ${Math.floor(m/1440)}d ${Math.floor(m/60)%24}h ${m%60}m`:''};
const games=l=>table(['Matchup','Score','When','Status'],[...l].sort((a,b)=>new Date(a.date)-new Date(b.date)).map(g=>[`${team(g.awayId)} at ${team(g.homeId)}`,`<a href="#game/${g.id}">${g.status==='Final'?g.awayScore+' - '+g.homeScore:'Game page'}</a>`,when(g.date),g.status+' '+(g.status==='Scheduled'?until(g.date):'')]));
const seasons=()=>[...new Set(D.games.map(g=>g.season))].sort().reverse();
let season='';
const inSeason=g=>!season||g.season===season;
function standings(conf){
  const rows=D.teams.filter(t=>!conf||t.conference===conf).map(t=>{
    let w=0,l=0,f=0,a=0,streak='',n=0;
    D.games.filter(g=>g.status==='Final'&&inSeason(g)&&(g.homeId==t.id||g.awayId==t.id)&&(!conf||find('teams',g.homeId).conference===find('teams',g.awayId).conference)).sort((x,y)=>new Date(x.date)-new Date(y.date)).forEach(g=>{
      const h=g.homeId==t.id,me=+(h?g.homeScore:g.awayScore),op=+(h?g.awayScore:g.homeScore),r=me>op?'W':'L';
      r==='W'?w++:l++;f+=me;a+=op;n=r===streak?n+1:1;streak=r});
    return{t,w,l,f,a,p:w+l?w/(w+l):0,s:streak+(n||'-')}}).sort((a,b)=>b.p-a.p||(b.f-b.a)-(a.f-a.a)||a.t.name.localeCompare(b.t.name));
  const top=rows[0];
  return table(['#','Team','W','L','Pct','GB','Streak','PF','PA','Diff'],rows.map((r,i)=>[i+1,team(r.t.id),r.w,r.l,(r.p*100).toFixed(1)+'%',((top.w-r.w+r.l-top.l)/2)||'-',r.s,r.f,r.a,r.f-r.a]));
}
const pts=s=>s.TwosMade*2+s.ThreesMade*3+s.FreeThrowsMade,pct=(m,a)=>a?(100*m/a).toFixed(1)+'%':'0%';
const HEAD=['GP','PTS','PPG','RPG','APG','SPG','BPG','OREB','DREB','REB','AST','3PM','3PA','2PM','2PA','FTM','FTA','FG%','3P%','FT%','TO','PF','+/-'];
function totals(filter){
  const t={GP:0};
  D.games.filter(g=>g.status==='Final'&&inSeason(g)).forEach(g=>(g.lines||[]).filter(filter).forEach(l=>{t.GP++;for(const k in l.stats)t[k]=(t[k]||0)+l.stats[k]}));
  return t;
}
function cells(t){
  const v=k=>t[k]||0,p=pts({TwosMade:v('TwosMade'),ThreesMade:v('ThreesMade'),FreeThrowsMade:v('FreeThrowsMade')}),reb=v('OffensiveRebounds')+v('DefensiveRebounds'),av=x=>t.GP?(x/t.GP).toFixed(1):'0.0';
  return[t.GP,p,av(p),av(reb),av(v('Assists')),av(v('Steals')),av(v('Blocks')),v('OffensiveRebounds'),v('DefensiveRebounds'),reb,v('Assists'),v('ThreesMade'),v('ThreesAttempted'),v('TwosMade'),v('TwosAttempted'),v('FreeThrowsMade'),v('FreeThrowsAttempted'),pct(v('TwosMade')+v('ThreesMade'),v('TwosAttempted')+v('ThreesAttempted')),pct(v('ThreesMade'),v('ThreesAttempted')),pct(v('FreeThrowsMade'),v('FreeThrowsAttempted')),v('Turnovers'),v('Fouls'),v('PlusMinus')];
}
const stats=list=>table(['Player','Team',...HEAD],list.map(p=>[player({playerId:p.id}),team(p.teamId),...cells(totals(l=>l.playerId==p.id))]));
const FIELDS={teams:['name','abbreviation','logo','conference','division','coach','manager','color','color2','accent','background'],players:['username','displayName','picture','teamId','jersey','position','rating','status'],games:['homeId','awayId','date','season','status','type','location','notes','homeScore','awayScore','recap','mvp'],news:['title','image','category','author','date','body']};
function form(k,x={}){
  return`<form class="card" data-kind="${k}" data-id="${x.id||''}"><h3>${x.id?'Edit':'Add'} ${k}</h3>${FIELDS[k].map(f=>{
    let v=x[f]??'';
    if(/Id$/.test(f))return`<label>${f.slice(0,-2)} <select name="${f}"><option value="">Choose</option>${D.teams.map(t=>`<option value="${t.id}" ${t.id==v?'selected':''}>${E(t.name)}</option>`).join('')}</select></label>`;
    if(f==='status'&&k==='games')return`<label>status <select name="status">${['Scheduled','Live','Final','Postponed','Canceled'].map(s=>`<option ${s===v?'selected':''}>${s}</option>`).join('')}</select></label>`;
    if(f==='body'||f==='recap')return`<textarea name="${f}" placeholder="${f}">${E(v)}</textarea>`;
    if(f==='date'&&v){const d=new Date(v);v=new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,16)}
    const type=f==='date'?'datetime-local':/color|accent|background/.test(f)?'text':/Score|rating/.test(f)?'number':'text';
    return`<label>${f} <input name="${f}" type="${type}" value="${E(v)}" ${type==='text'&&/color|accent|background/.test(f)?'placeholder="#ff6a13" oninput="this.form.style.setProperty(\'--c\',this.value)"':''}></label>`}).join('')}<br><button>Save</button>${x.id?`<button type="button" onclick="del('${k}',${x.id})">Delete</button>`:''}</form>`;
}
const edit=(k,x)=>D.admin?form(k,x):'';
function pages(p,id){
  if(p==='teams'||p==='colleges')return'<h2>Colleges and teams</h2>'+D.teams.map(t=>`<div class="card" style="--c:${E(t.color)}">${team(t.id)} ${E(t.conference)}</div>`).join('')+edit('teams');
  if(p==='team'){const t=find('teams',id);return`<div class="card" style="--c:${E(t.color)};background:${E(t.background||'#fff')}"><h1>${img(t.logo)}${E(t.name)}</h1><p>${E(t.conference)} ${E(t.division)}<br>Coach: ${E(t.coach)}<br>Manager: ${E(t.manager)}</p></div><h2>Roster and stats</h2>${stats(D.players.filter(x=>x.teamId==id))}<h2>Games</h2>${games(D.games.filter(g=>inSeason(g)&&(g.homeId==id||g.awayId==id)))}${edit('teams',t)}`}
  if(p==='players'||p==='statistics')return'<h2>Player statistics</h2><p>Select a column heading to sort.</p>'+stats(D.players)+(p==='players'?edit('players'):'');
  if(p==='player'){const x=find('players',id);return`<h1>${img(x.picture)}${E(x.username)}</h1><p>${E(x.displayName)} #${E(x.jersey)} ${E(x.position)}, rating ${E(x.rating||'-')}, ${E(x.status)}<br>${team(x.teamId)}</p>${stats([x])}<h2>Game history</h2>${games(D.games.filter(g=>g.lines?.some(l=>l.playerId==id)))}${edit('players',x)}`}
  if(p==='standings'||p==='conferences')return'<h2>Overall</h2>'+standings()+['conference','division'].map(k=>[...new Set(D.teams.map(t=>t[k]).filter(Boolean))].map(c=>`<h2>${E(c)}</h2>`+(k==='conference'?standings(c):table(['Team'],D.teams.filter(t=>t.division===c).map(t=>[team(t.id)])))).join('')).join('');
  if(p==='schedule'||p==='games')return'<h2>Schedule</h2>'+games(D.games.filter(inSeason))+edit('games');
  if(p==='game'){const g=find('games',id);const box=side=>`<h2>${team(side==='Home'?g.homeId:g.awayId)}</h2>`+table(['Player',...HEAD.slice(1).filter(h=>!/PG$/.test(h))],(g.lines||[]).filter(l=>l.side===side).map(l=>[player(l),...cells({GP:1,...l.stats}).filter((_,i)=>i&&!/PG$/.test(HEAD[i]))]));
    return`<h1>${g.status==='Final'?g.awayScore+' - '+g.homeScore:g.status}</h1><p>${team(g.awayId)} at ${team(g.homeId)}<br>${when(g.date)} ${E(g.location)}<br>MVP: ${E(g.mvp)}</p><p>${E(g.recap)}</p>${box('Away')}${box('Home')}${edit('games',g)}${D.admin&&g.lines?.length?`<div class="card"><h3>Edit player stats (JSON)</h3><p>Change, add or remove lines. Scores recalculate.</p><textarea id="lines">${E(JSON.stringify(g.lines,null,1))}</textarea><button onclick="saveLines(${g.id})">Save stats</button></div>`:''}`}
  if(p==='news')return'<h2>News</h2>'+D.news.slice().reverse().map(n=>`<article class="card"><h3>${E(n.title)}</h3><p>${E(n.category)} by ${E(n.author)} ${n.date?when(n.date):''}</p>${img(n.image)}<p style="white-space:pre-wrap">${E(n.body)}</p>${D.admin?`<a href="#article/${n.id}">Edit</a>`:''}</article>`).join('')+edit('news');
  if(p==='article')return edit('news',find('news',id));
  if(p==='rules')return'<h2>Rules</h2><p>Publish league rules as a news article with the category Rules.</p>';
  if(p==='search'){const q=decodeURIComponent(id||'').toLowerCase(),m=s=>String(s).toLowerCase().includes(q);return'<h2>Results</h2>'+table(['Match'],[...D.teams.filter(t=>m(t.name)||m(t.conference)).map(t=>[team(t.id)]),...D.players.filter(x=>m(x.username)||m(x.displayName)).map(x=>[player({playerId:x.id})]),...D.news.filter(n=>m(n.title)).map(n=>[`<a href="#news">${E(n.title)}</a>`])])}
  if(p==='admin')return D.admin?`<h2>Admin mode is on</h2><p>Editing forms now appear on team, player, schedule, game and news pages.</p><button onclick="logout()">Exit admin mode</button>
    <div class="card"><h3>Import game JSON</h3><select id="gid">${D.games.map(g=>`<option value="${g.id}">#${g.id} ${E(find('teams',g.awayId).name)} at ${E(find('teams',g.homeId).name)}</option>`).join('')}</select><p>Schedule the game first. Drop a file or paste below.</p><input type="file" accept=".json" onchange="this.files[0].text().then(t=>$('#json').value=t)"><textarea id="json" ondragover="event.preventDefault()" ondrop="event.preventDefault();event.dataTransfer.files[0].text().then(t=>this.value=t)"></textarea><button onclick="preview()">Preview import</button><div id="pre"></div></div><button onclick="showLog()">Show activity log</button><div id="log"></div>`:'<form id="login" class="card"><h2>Admin mode</h2><input type="password" name="code" placeholder="Admin code" required><button>Enter admin mode</button></form>';
  const up=D.games.filter(g=>g.status==='Scheduled'&&new Date(g.date)>Date.now()),done=D.games.filter(g=>g.status==='Final'&&inSeason(g));
  return`<div class="hero"><h1>College hoops, settled on the court</h1><p>The National Competitive Practical Basketball Association.</p><a href="#teams"><button>View teams</button></a><a href="#standings"><button>View standings</button></a><a href="#schedule"><button>View schedule</button></a></div><p class="card">${D.teams.length} colleges, ${D.players.length} players, ${done.length} games played</p>${pages('news').split('<form')[0]}<h2>Upcoming games</h2>${games(up.slice(0,5))}<h2>Recent results</h2>${games(done.slice(-5))}<h2>Standings</h2>${standings()}`;
}
function render(){
  const [p='home',id]=location.hash.slice(1).split('/');
  $('nav').innerHTML=['home','news','colleges','teams','players','conferences','statistics','standings','schedule','games','rules','admin'].map(x=>`<a href="#${x}">${x==='admin'?'Admin mode':x[0].toUpperCase()+x.slice(1)}</a>`).join('');
  $('main').innerHTML=`<input placeholder="Search" onchange="location.hash='search/'+encodeURIComponent(this.value)"><select onchange="season=this.value;render()"><option value="">All seasons</option>${seasons().map(s=>`<option ${s===season?'selected':''}>${E(s)}</option>`).join('')}</select>`+pages(p||'home',id);
}
const load=async()=>{D=await api('data');render()};
const run=async f=>{try{await f()}catch(e){alert(e.message)}};
document.addEventListener('submit',e=>{e.preventDefault();const f=e.target,b=Object.fromEntries(new FormData(f));run(async()=>{
  if(f.id==='login'){await api('login',b);alert('Admin mode unlocked')}else{
    for(const k in b){if(/Id$|Score$/.test(k))b[k]=b[k]===''?null:+b[k];if(k==='date'&&b[k])b[k]=new Date(b[k]).toISOString()}
    if(f.dataset.id)b.id=+f.dataset.id;await api(f.dataset.kind,b);alert('Saved')}
  await load()})});
document.addEventListener('click',e=>{const th=e.target.closest('th');if(!th)return;const b=th.closest('table').tBodies[0],i=th.cellIndex,d=th.d=-(th.d||1);[...b.rows].sort((x,y)=>d*x.cells[i].innerText.localeCompare(y.cells[i].innerText,undefined,{numeric:true})).forEach(r=>b.append(r))});
const del=(k,id)=>confirm('Delete this permanently?')&&run(async()=>{await api(k+'/'+id,null,'DELETE');location.hash=k;await load()});
const logout=()=>run(async()=>{await api('logout',{});location.hash='home';await load()});
const saveLines=id=>confirm('Save these stats?')&&run(async()=>{await api('games',{id,lines:JSON.parse($('#lines').value)});await load()});
const showLog=()=>run(async()=>{$('#log').innerHTML=table(['When','Action','Before','After'],(await api('log')).map(l=>[when(l.at),E(l.action),`<details><summary>View</summary>${E(JSON.stringify(l.old))}</details>`,`<details><summary>View</summary>${E(JSON.stringify(l.new))}</details>`]))});
const preview=()=>run(async()=>{
  const json=JSON.parse($('#json').value),g=find('games',$('#gid').value),r=await api('import/preview',{json});parsed={json,gameId:g.id,rows:r.rows};
  const total=s=>r.rows.filter(x=>x.side===s).reduce((n,x)=>n+pts(x.stats),0);
  $('#pre').innerHTML=`<h3>${E(find('teams',g.homeId).name)} ${total('Home')}, ${E(find('teams',g.awayId).name)} ${total('Away')}</h3><p>${r.warnings.map(E).join('<br>')}</p>`+table(['Side','Username','Match to','PTS','REB','AST','FG%','3P%','FT%','+/-'],r.rows.map((x,i)=>{const c=cells({GP:1,...x.stats}),roster=D.players.filter(p=>p.teamId==(x.side==='Home'?g.homeId:g.awayId));
    return[x.side,E(x.username),`<select class="match" data-i="${i}"><option value="">Skip (no profile)</option><option value="new">Create new player</option>${roster.map(p=>`<option value="${p.id}" ${p.username.toLowerCase()===x.username.toLowerCase()?'selected':''}>${E(p.username)}</option>`).join('')}</select>`,c[1],c[9],c[10],c[17],c[18],c[19],c[22]]}))+`<p>Highlighted choices left on Skip are unmatched. Their points still count for the team.</p><label><input type="checkbox" id="rep"> Replace existing stats</label> <button onclick="confirmImport()">Confirm import</button>`;
  document.querySelectorAll('.match').forEach(s=>{if(!s.value)s.style.background='#ffd9a8'})});
const confirmImport=()=>confirm('Import these statistics?')&&run(async()=>{
  const matches={};document.querySelectorAll('.match').forEach(s=>{const x=parsed.rows[s.dataset.i];matches[x.side+':'+x.username]=s.value});
  await api('import/confirm',{gameId:parsed.gameId,json:parsed.json,matches,replace:$('#rep').checked});alert('Imported');location.hash='game/'+parsed.gameId;await load()});
onhashchange=render;load().catch(e=>$('main').textContent=e.message);
