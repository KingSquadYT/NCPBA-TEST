const COUNT=['ThreesAttempted','ThreesMade','TwosAttempted','TwosMade','FreeThrowsAttempted','FreeThrowsMade','OffensiveRebounds','DefensiveRebounds','Assists','Steals','Blocks','Turnovers','Fouls'];
function line(raw,who,warn){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error(who+': statistics must be an object');
  const out={};
  for(const k of [...COUNT,'PlusMinus']){
    let v=raw[k];
    if(v===undefined){warn.push(`${who}: ${k} missing, set to 0`);v=0}
    if(!Number.isInteger(v))throw Error(`${who}: ${k} must be a whole number`);
    if(k!=='PlusMinus'&&v<0)throw Error(`${who}: ${k} cannot be negative`);
    out[k]=v;
  }
  for(const p of ['Threes','Twos','FreeThrows'])if(out[p+'Made']>out[p+'Attempted'])warn.push(`${who}: ${p} made exceeds attempted`);
  return out;
}
const points=s=>s.TwosMade*2+s.ThreesMade*3+s.FreeThrowsMade;
function parse(json){
  const warnings=[],rows=[];
  for(const side of ['Home','Away']){
    const t=json&&json[side];
    if(!t||typeof t!=='object'||Array.isArray(t)||!Object.keys(t).length)throw Error(side+' must exist and contain players');
    for(const [username,raw] of Object.entries(t))rows.push({side,username,stats:line(raw,username,warnings)});
  }
  return{rows,warnings};
}
const score=(rows,side)=>rows.filter(r=>r.side===side).reduce((n,r)=>n+points(r.stats),0);
module.exports={COUNT,line,parse,points,score};
