const integer=(x,min=0)=>Number.isSafeInteger(x)&&x>=min&&x<=1e8;
const div=(a,b)=>Math.floor(a/b);
const floorUnits=value=>Math.floor(value+2*Number.EPSILON*Math.max(1,value));
// Round the decimal values shown in the input, without binary float drift at integer boundaries.
function roundedProduct(values,divisor=1,up=false){
  let n=1n,d=BigInt(divisor);
  for(const value of values){
    const [decimal,exponent='0']=String(value).split('e');
    const [whole,fraction='']=decimal.split('.');
    n*=BigInt(whole+fraction);
    const scale=fraction.length-Number(exponent);
    if(scale>=0) d*=10n**BigInt(scale);
    else n*=10n**BigInt(-scale);
  }
  return Number((n+(up?d-1n:0n))/d);
}
export function solve(d,packs,scenarios=[d],investment=null){
  for(const k of ['paid','free','cookie','lp','drink','items','current','target','budget','natural','maxlp','refill','cookiePack','cookiePrice','upgrade'])
    if(!integer(d[k])) throw Error('整数の入力を確認してください（'+k+'）。');
  for(const [k,max,min] of [['days',365,0],['hours',24,0],['use',100,0],['margin',1000,0]])
    if(!Number.isFinite(d[k])||d[k]<min||d[k]>max) throw Error('入力範囲を確認してください（'+k+'）。');
  if(d.lp>d.maxlp||!d.maxlp||!d.target||!d.days) throw Error('LP上限・目標pt・残り日数を確認してください。');
  if(d.type!=='item'&&d.type!=='direct') throw Error('イベント形式を確認してください。');
  if(!Array.isArray(packs)||packs.length>30) throw Error('パックは30種類まで入力できます。');
  const catalog=packs.map((p,i)=>{
    if(!p||typeof p.name!=='string'||!p.name.trim()||!integer(p.yen,1)||!integer(p.paid)||!integer(p.free)||
      !(p.paid+p.free)||!integer(p.limit,1)) throw Error('パック'+(i+1)+'の価格・内訳・購入上限を確認してください。');
    return p;
  });
  if(investment&&(!integer(investment.diamonds)||scenarios.length!==1)) throw Error('投資条件を確認してください。');
  const offerMap=new Map();
  let nodes=0;
  const spend=(i,yen,paid,total,counts)=>{
    if(++nodes>100000) throw Error('購入候補が多すぎます。予算または購入上限を小さくしてください。');
    if(i===catalog.length){
      const key=paid+'/'+total;
      if(!offerMap.has(key)||offerMap.get(key).yen>yen) offerMap.set(key,{yen,paid,total,counts:[...counts]});
      return;
    }
    const p=catalog[i], max=Math.min(p.limit,div(d.budget-yen,p.yen));
    for(let count=0;count<=max;count++){
      counts[i]=count;
      spend(i+1,yen+count*p.yen,paid+count*p.paid,total+count*(p.paid+p.free),counts);
    }
  };
  spend(0,0,0,0,[]);
  const offers=[...offerMap.values()].sort((a,b)=>a.yen-b.yen);
  const maxTotal=offers.reduce((m,p)=>Math.max(m,p.total),0)+d.paid+d.free;
  const maxPaid=offers.reduce((m,p)=>Math.max(m,p.paid),0)+d.paid;
  const available=d.lp+d.drink+floorUnits(d.natural*d.days*d.use/100);
  const timeLimit=floorUnits(d.hours*d.days*3600);
  const goal=d.target+roundedProduct([d.target,d.margin],100,true);
  const goalGain=Math.max(0,goal-d.current);
  const options=new Map();
  const empty={...offers[0],a:0,b:0,e:0,time:0,pt:0,lp:0,cookie:0,ref:0,cc:0,upgrade:0};
  let best=investment?null:empty, cheapest=!investment&&goalGain===0?empty:null, fastest=null, loops=0, lookups=0;
  const offerFor=(paid,total)=>{
    const shortPaid=Math.max(0,paid-d.paid), shortTotal=Math.max(0,total-d.paid-d.free);
    const key=shortPaid+'/'+shortTotal;
    if(!options.has(key)){
      const offer=offers.find(p=>{
        if(++lookups>15e6) throw Error('購入比較が多すぎます。予算または購入上限を小さくしてください。');
        return p.paid>=shortPaid&&p.total>=shortTotal;
      });
      options.set(key,offer);
    }
    return options.get(key);
  };
  const item=d.type==='item';
  if(item&&Boolean(d.cookiePack)!==Boolean(d.cookiePrice)) throw Error('クッキーの交換個数と有償ダイヤ価格を両方入力してください。');
  for(const [index,s] of scenarios.entries()){
    const keys=['songLP','songSec','songPt',...(item?['songItems','boostLP','boostSec','boostPt','boostItems','boostCookie','eventCost','eventPt','eventSec']:[])];
    if(keys.some(k=>!integer(s[k]))) throw Error('周回実測値を整数で入力してください。');
    const boost=item&&Boolean(s.boostLP||s.boostSec||s.boostPt||s.boostItems||s.boostCookie);
    if(!s.songLP||!s.songSec||(item&&(!s.eventCost||!s.eventPt||!s.eventSec))||
      (boost&&(!s.boostLP||!s.boostSec||!s.boostCookie))) throw Error('周回実測値の消費量・時間を確認してください。');
    const upgrade=investment?investment.diamonds:index?d.upgrade:0;
    if(index&&scenarios.length>2) throw Error('強化後の比較は1編成までです。');
    if(upgrade>maxTotal) continue;
    const lpLimit=available+(d.refill?div(maxTotal-upgrade,d.refill)*d.maxlp:0);
    const cookieLimit=d.cookie+(d.cookiePack&&d.cookiePrice?div(maxPaid,d.cookiePrice)*d.cookiePack:0);
    const maxB=boost?Math.min(div(lpLimit,s.boostLP),div(timeLimit,s.boostSec),div(cookieLimit,s.boostCookie)):0;
    for(let b=0;b<=maxB;b++){
      const bLP=b*(s.boostLP||0), bTime=b*(s.boostSec||0), cookie=b*(s.boostCookie||0);
      const shortage=Math.max(0,cookie-d.cookie);
      if(shortage&&(!d.cookiePack||!d.cookiePrice)) continue;
      const cc=shortage?Math.ceil(shortage/d.cookiePack)*d.cookiePrice:0;
      const maxA=Math.min(div(lpLimit-bLP,s.songLP),div(timeLimit-bTime,s.songSec));
      for(let a=0;a<=maxA;a++){
        if(++loops>2000000) throw Error('周回候補が多すぎます。期間・予算を絞って再計算してください。');
        const lp=bLP+a*s.songLP, refillLP=Math.max(0,lp-available);
        if(refillLP&&!d.refill) break;
        const ref=Math.ceil(refillLP/d.maxlp)*d.refill;
        const paidNeed=cc+(d.refillPaid?ref:0)+((investment?investment.paidOnly:d.upgradePaid)?upgrade:0);
        const totalNeed=cc+ref+upgrade;
        if(paidNeed>maxPaid||totalNeed>maxTotal) break;
        const offer=offerFor(paidNeed,totalNeed);
        if(!offer) break;
        const baseTime=bTime+a*s.songSec;
        const e=item?Math.min(div(timeLimit-baseTime,s.eventSec),div(d.items+a*s.songItems+b*s.boostItems,s.eventCost)):0;
        const time=baseTime+e*(s.eventSec||0), pt=a*s.songPt+b*(s.boostPt||0)+e*(s.eventPt||0);
        const plan={...offer,a,b,e,time,pt,lp,cookie,cc,ref,upgrade,scenario:index};
        if(!best||pt>best.pt||(pt===best.pt&&(offer.yen<best.yen||(offer.yen===best.yen&&time<best.time)))) best=plan;
        if(investment&&pt>=goalGain){
          const need=item?Math.max(0,Math.ceil((goalGain-a*s.songPt-b*(s.boostPt||0))/s.eventPt)):0;
          const targetTime=baseTime+need*(s.eventSec||0);
          if(fastest===null||targetTime<fastest) fastest=targetTime;
        }
        if(pt>=goalGain&&(!cheapest||offer.yen<cheapest.yen||(offer.yen===cheapest.yen&&pt>cheapest.pt&&goalGain>0))) cheapest=plan;
      }
    }
  }
  return {goal,best,cheapest,...(investment?{fastest}: {})};
}

