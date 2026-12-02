export const guideSource='https://snnskk26.github.io/misc_data/nogifes/calc.html';
export const guideChecked='2026-12-03';
const finite=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;
export function estimate(d){
  if(d.type==='direct'){
    if(!finite(d.estimateLP,1,10000)||!Number.isInteger(d.estimateLP)||!finite(d.estimateRate,6,6e8))
      throw Error('直接pt型の想定LP（10分あたり）と時速ptを入力してください。');
    return {songLP:d.estimateLP,songSec:600,songPt:Math.floor(d.estimateRate/6)};
  }
  if(!finite(d.bonus,0,20000)||!finite(d.support,0,20000)||!finite(d.estimateSec,1,3590))
    throw Error('特効率・サポート特効率とイベント曲時間を確認してください。');
  if(d.mode==='手動') throw Error('手動のアイテム収集型は精密モードで計算してください。');
  const bg=d.mode==='バックグラウンド';
  const lp=20;
  const items=Math.floor(lp*(bg?4.8:5.5));
  const normalSeconds=Math.ceil(lp*(bg?4.8/1.63:5.5/1.89));
  return {songLP:lp,songSec:normalSeconds,songPt:0,songItems:items,
    boostLP:d.estimateBoost?lp:0,boostSec:d.estimateBoost?normalSeconds:0,boostPt:0,
    boostItems:d.estimateBoost?2*items:0,boostCookie:d.estimateBoost?lp:0,
    eventCost:875,eventPt:Math.floor(1150*(1.25+(d.bonus+(bg?0:d.support))/100+(bg?0:.2))+1e-8),
    eventSec:Math.ceil(d.estimateSec+10)};
}

