import {songCatalog} from './songs.js';
import {solve} from './engine.js';
export const chartFor=(name)=>songCatalog.find(s=>s.name===name);
export const overhead=x=>Number.isSafeInteger(Number(x))&&Number(x)>=0&&Number(x)<=3600?Number(x):0;
const normalize=s=>s.normalize('NFKC').toLowerCase().trim();
export function packRate(packs,paidOnly){
  const rates=packs.flatMap(p=>{
    const count=Number(p.paid)+(paidOnly?0:Number(p.free));
    return count>0&&Number(p.yen)>0&&Number(p.limit)>0?[Number(p.yen)/count]:[];
  });
  return rates.length?Math.min(...rates):null;
}
export function findSongs({query='',type='',rank='collection',seconds=0,yenPerLp=null}){
  const filtered=songCatalog.filter(s=>(!type||s.type===type)&&normalize(s.name+' '+s.attribute+' '+s.type).includes(normalize(query)));
  const cost=s=>yenPerLp==null?null:yenPerLp*s.lp*Math.ceil(100/s.items);
  const order=(a,b)=>{
    if(rank==='short') return a.seconds-b.seconds;
    if(rank==='lp'||rank==='paid'){
      if(rank==='paid'&&yenPerLp==null) return 0;
      return rank==='paid'?cost(a)-cost(b):b.items*a.lp-a.items*b.lp;
    }
    return b.items*(a.seconds+seconds)-a.items*(b.seconds+seconds);
  };
  return filtered.sort((a,b)=>order(a,b)||a.seconds-b.seconds||a.name.localeCompare(b.name,'ja'))
    .map(s=>({...s,total:s.seconds+seconds,cost:cost(s)}));
}
export function recommendSong(base,catalog,primary,{name,condition,seconds,notice='',filter}){
  const selected=chartFor(name);
  const active=primary.cheapest??primary.best;
  let best=selected?{song:selected,plan:active,reached:!!primary.cheapest,estimated:false}:null;
  if(!['normal','auto'].includes(condition)||base.type!=='item') return best?{...best,context:notice}:null;
  const scale=selected&&base.songItems>0&&base.songLP===selected.lp?base.songItems/selected.items:1;
  const profiles=songCatalog.filter(s=>!filter||s.type===filter).filter(s=>s.name!==name)
    .map(s=>({song:s,lp:s.lp,time:s.seconds+seconds,items:Math.floor(s.items*scale)}));
  const frontier=profiles.filter(p=>!profiles.some(q=>q!==p&&q.lp<=p.lp&&q.time<=p.time&&q.items>=p.items&&(q.lp<p.lp||q.time<p.time||q.items>p.items)));
  const seen=new Set();
  for(const p of frontier){
    const key=[p.lp,p.time,p.items].join('/');
    if(seen.has(key)||!p.items) continue;
    seen.add(key);
    let result;
    try{
      result=solve(base,catalog,[{...base,songLP:p.lp,songSec:p.time,songItems:p.items,songPt:0,boostLP:0,boostItems:0,boostPt:0,boostSec:0,boostCookie:0}]);
    }catch{continue;}
    const plan=result.cheapest??result.best, reached=!!result.cheapest;
    if(!best||(reached&&!best.reached)||(reached===best.reached&&(reached?
      plan.yen<best.plan.yen||(plan.yen===best.plan.yen&&plan.time<best.plan.time):
      plan.pt>best.plan.pt||(plan.pt===best.plan.pt&&plan.yen<best.plan.yen)))){
      best={song:p.song,plan,reached,estimated:true};
    }
  }
  return best?{...best,context:scale===1?'候補は基礎アイテム数で試算。':'候補は同じ編成で入力された等倍の実測収集数を基に試算。'}:null;
}

