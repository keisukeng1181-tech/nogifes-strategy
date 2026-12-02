import {solve} from './engine.js';

export function compareInvestment(base,packs,profile,tiers,{paidOnly=false,maxDelta=1000}={}){
  const currentBonus=Number(base.bonus||0)+(base.mode==='バックグラウンド'?0:Number(base.support||0));
  if(!Number.isFinite(currentBonus)||currentBonus<0) throw Error('特効率を確認してください。');
  const evaluate=(diamonds,delta)=>{
    const adjusted={...profile};
    for(const key of ['songPt','eventPt','boostPt']){
      if(Number.isFinite(adjusted[key])) adjusted[key]=Math.floor(adjusted[key]*(1+delta/(100+currentBonus))+1e-9);
    }
    return solve(base,packs,[adjusted],{diamonds,paidOnly});
  };
  const baseline=evaluate(0,0);
  const rows=tiers.map(({key,diamonds,delta})=>{
    if(!Number.isSafeInteger(diamonds)||diamonds<1||diamonds>1e8||!Number.isInteger(delta)||delta<0||delta>maxDelta) throw Error('投資ダイヤは正の整数、想定上昇幅は0〜'+maxDelta+'ポイントで入力してください。');
    const declined=evaluate(diamonds,0);
    if(!declined.best) return {key,diamonds,delta,available:false};
    let lower=0,upper=maxDelta;
    const beats=x=>evaluate(diamonds,x).best.pt>baseline.best.pt;
    let breakEven=null;
    if(beats(upper)){
      while(lower<upper){
        const mid=Math.floor((lower+upper)/2);
        if(beats(mid)) upper=mid; else lower=mid+1;
      }
      breakEven=lower;
    }
    return {key,diamonds,delta,available:true,breakEven,cases:[
      {label:'上昇なし',delta:0,result:declined},
      {label:'上昇幅の半分',delta:Math.floor(delta/2),result:evaluate(diamonds,Math.floor(delta/2))},
      {label:'入力した上昇幅',delta,result:evaluate(diamonds,delta)}
    ]};
  });
  const winners=[0,1,2].map(index=>rows.filter(r=>r.available&&r.cases[index].result.best.pt>baseline.best.pt)
    .sort((a,b)=>b.cases[index].result.best.pt-a.cases[index].result.best.pt||a.cases[index].result.best.yen-b.cases[index].result.best.yen||a.diamonds-b.diamonds)[0]?.key??null);
  return {baseline,rows,paidOnly,maxDelta,winners};
}

