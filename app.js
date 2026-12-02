import archive from './borders.js';
import {compareInvestment} from './investment.js';
import {songCatalog,songSources} from './songs.js';
import {chartFor,findSongs,overhead,packRate,recommendSong} from './song-planner.js';
import {solve} from './engine.js';
import {estimate,guideSource,guideChecked} from './estimate.js';
import {summarize,readPublicTable,mergePublic} from './history.js';
import {listedPacks,shopSources} from './shop.js';

const names=['所持アイテム','編成・特効','イベント情報','目標・ボーダー','周回実測','課金予算','プレイ時間','攻略結果'];
let imported=[];
let publicArchive=archive, updating=false;
const events=()=>[...publicArchive.events,...imported];
const rewards=()=>[...new Set(events().map(e=>e.reward))];
const members=()=>[...new Set(events().flatMap(e=>e.rows.map(r=>r.name)))].sort((a,b)=>a.localeCompare(b,'ja'));
const ranks=()=>[...new Set([1,2,3,4,5,25,50,100,...events().flatMap(e=>e.rows.flatMap(r=>Object.keys(r.values).map(Number)))])].sort((a,b)=>a-b);
const measurements={
  songLP:'通常曲の消費LP',songSec:'通常曲の秒数',songPt:'通常曲の獲得pt',
  songItems:'通常曲の獲得イベントアイテム',boostLP:'ブースト曲の消費LP',boostSec:'ブースト曲の秒数',
  boostPt:'ブースト曲の獲得pt',boostItems:'ブースト曲の獲得イベントアイテム',boostCookie:'ブースト曲の消費クッキー',
  eventCost:'イベント曲の消費アイテム',eventPt:'イベント曲の獲得pt',eventSec:'イベント曲の秒数'
};
const defaults={free:'',paid:'',cookie:'',lp:'',drink:'',items:'',bonus:'',support:'',maxlp:'',mode:'バックグラウンド',
  event:'',type:'item',current:'',days:'',member:'愛宕',rank:'5',reward:rewards()[0]??'',target:'',margin:'',
  budget:'',refill:'',refillPaid:false,cookiePack:'',cookiePrice:'',upgrade:'',upgradePaid:false,verifiedUpgrade:false,
  songType:'',songRank:'collection',songPreset:'',songQuery:'',songOverhead:'',songCondition:'auto',calcMode:'precise',estimateSec:'',estimateLP:'',estimateRate:'',estimateBoost:false,
  hours:'',natural:'',use:'',...Object.fromEntries(Object.keys(measurements).map(k=>[k,'']))};
const required=new Set(['estimateSec','estimateLP','estimateRate','maxlp','days','target','hours','songLP','songSec','songPt','eventCost','eventPt','eventSec','up_songLP','up_songSec','up_songPt','up_eventCost','up_eventPt','up_eventSec']);
const upgradeFields=Object.fromEntries(Object.keys(measurements).map(k=>['up_'+k,'']));
const investmentTiers=[['low','低投資'],['mid','中投資'],['high','高投資']];
const investmentInputs=Object.fromEntries(investmentTiers.flatMap(([key])=>[['gacha_'+key+'_stones',''],['gacha_'+key+'_delta','']]));
const initial={...defaults,...upgradeFields,...investmentInputs,gachaPaid:false};
let d={...initial}, packs=[], step=0, importNotice='', lastResult;
const storageKey='nogifes-strategy:plan-v1';
const $=id=>document.getElementById(id);
const fmt=x=>Number(x).toLocaleString('ja-JP');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const numeric=(key,source=d)=>source[key]===''||source[key]==null?(required.has(key)?NaN:0):Number(source[key]);

try{
  const saved=JSON.parse(localStorage.getItem(storageKey));
  if(saved?.d){
    for(const [k,v] of Object.entries(initial)){
      const value=saved.d[k];
      if(typeof v==='boolean'&&typeof value==='boolean') d[k]=value;
      if(typeof v==='string'&&(typeof value==='string'||typeof value==='number')) d[k]=String(value);
    }
    if(saved&&Array.isArray(saved.imported)) imported=saved.imported.filter(e=>e&&Array.isArray(e.rows)&&e.rows.every(r=>r&&typeof r.name==='string'&&r.values));
    if(saved&&Array.isArray(saved.packs)) packs=saved.packs.filter(p=>p&&typeof p==='object'&&!Array.isArray(p));
    step=Number.isInteger(saved.step)?Math.max(0,Math.min(7,saved.step)):0;
  }
  if(saved?.publicArchive?.source===archive.source&&Array.isArray(saved.publicArchive.events)&&saved.publicArchive.events.every(e=>e&&typeof e.id==='string'&&typeof e.period==='string'&&Array.isArray(e.rows)&&e.rows.every(r=>r&&typeof r.name==='string'&&r.values))) publicArchive=mergePublic(archive,saved.publicArchive);
}catch{}
function save(){
  try{localStorage.setItem(storageKey,JSON.stringify({d,packs,step,imported,publicArchive:publicArchive===archive?undefined:publicArchive}));$('save').textContent='この端末に自動保存済み';return true;}
  catch{$('save').textContent='端末内へ保存できません。';return false;}
}
function input(key,label,kind='number'){
  const attrs=kind==='number'?' min="0" step="'+(['days','hours','margin','use'].includes(key)?'any':'1')+'" inputmode="'+(['days','hours','margin','use'].includes(key)?'decimal':'numeric')+'"':'';
  return '<label for="'+key+'">'+label+'</label><input id="'+key+'" data-key="'+key+'" type="'+kind+'"'+attrs+(required.has(key)?' required':'')+' value="'+esc(d[key])+'">';
}
function select(key,label,options){
  return '<label for="'+key+'">'+label+'</label><select id="'+key+'" data-key="'+key+'">'+options.map(([v,t])=>'<option value="'+esc(v)+'"'+(String(v)===d[key]?' selected':'')+'>'+esc(t)+'</option>').join('')+'</select>';
}
function check(key,label){
  return '<label class="check"><input type="checkbox" data-key="'+key+'"'+(d[key]?' checked':'')+'> '+label+'</label>';
}
const choices=values=>values.map(v=>[v,v]);
const borderChoices=values=>values.length?choices(values):[['','データ未取得']];
function history(){
  return events().filter(e=>e.reward===d.reward).map(e=>({...e,points:e.rows.find(r=>r.name===d.member)?.values[d.rank]}));
}
function table(rows){return '<table><tbody>'+rows.map(([a,b])=>'<tr><th scope="row">'+esc(a)+'</th><td>'+esc(b)+'</td></tr>').join('')+'</tbody></table>';}
const objectives={latest:'最新掲載値',avg:'平均',max:'最大',median:'中央値',trend:'直近の傾向'};
function borderScreen(){
  const rows=history(), stats=summarize(rows);
  return select('member','メンバー（出典表記）',borderChoices(members()))+select('rank','目標順位',ranks().map(r=>[r,r+'位']))+select('reward','景品',borderChoices(rewards()))+
    (publicArchive.events.length?'<p class="note">公開表 '+publicArchive.events.length+'イベント・'+new Set(publicArchive.events.flatMap(e=>e.rows.map(r=>r.name))).size+'名義（取得 '+esc(publicArchive.retrieved)+'）。未掲載の値は欠損です。</p>':'<p class="note">「公開表を更新」で出典から履歴を取得できます。取得済みの履歴は端末に保存されます。目標ptの手動入力もできます。</p>')+
    '<p><button data-action="refresh" '+(updating?'disabled':'')+'>'+(updating?'更新中…':'公開表を更新')+'</button></p>'+
    table(rows.map(e=>[e.title+'（'+[e.period,e.source,e.checked].filter(Boolean).join('／')+'）',e.points==null?'欠損':fmt(e.points)+' pt']))+
    (stats.count?'<h3>目標ptの候補（'+stats.count+'件）</h3><div class="actions">'+Object.entries(objectives).filter(([k])=>stats[k]!=null).map(([k,label])=>'<button class="alt" data-action="'+k+'">'+label+' '+fmt(stats[k])+' pt</button>').join('')+'</div>'+(stats.trend==null?'<p>直近傾向には終了日が分かる比較対象が2件以上必要です。</p>':'<p>直近'+stats.recentCount+'件を新しい順に重み付け。期間内の差 '+(stats.change>0?'+':'')+fmt(stats.change)+' pt。</p>'):'<p>該当順位の値がありません。目標ptを入力してください。</p>')+
    input('target','目標ボーダーpt')+input('margin','安全余裕（%）')+
    '<p role="status">'+esc(importNotice)+'</p><details><summary>過去データを追加（HTML表）</summary><label for="rewardImport">景品</label><input id="rewardImport"><label for="borderImportSource">出典（任意）</label><input id="borderImportSource"><label for="borderImportDate">確認日（任意）</label><input id="borderImportDate" type="date"><label for="paste">元ページのHTML</label><textarea id="paste"></textarea><p><button data-action="import">表を追加</button></p></details>';
}
async function refreshHistory(){
  if(updating) return;
  updating=true;importNotice='';render();
  try{
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),12000);
    let response,html;
    try{
      response=await fetch(archive.source,{cache:'no-store',credentials:'omit',signal:controller.signal});
      if(!response.ok) throw Error('公開表からHTTP '+response.status+' が返りました。');
      html=await response.text();
    }finally{clearTimeout(timeout);}
    if(html.length>2e6) throw Error('公開表のサイズが上限を超えました。');
    const template=document.createElement('template');template.innerHTML=html;
    const now=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const update=readPublicTable(template,archive.source,now);
    const merged=mergePublic(publicArchive,update);
    const changed=JSON.stringify(merged.events)!==JSON.stringify(publicArchive.events);
    publicArchive=merged;
    if(!members().includes(d.member)) d.member=members()[0]??'';
    if(!rewards().includes(d.reward)) d.reward=rewards()[0]??'';
    importNotice=changed?'公開表を更新しました。入力済みの目標値は保持しました。':'公開表を確認しました。ボーダーの変更はありません。';
    if(!save()) importNotice+=' このセッションには反映されました。端末に保存できません。';
  }catch(e){importNotice='更新できませんでした。現在の履歴を保持しています。'+(e.name==='AbortError'?' 接続がタイムアウトしました。':' '+e.message);}
  finally{updating=false;if(step===3) render();}
}
function importHistory(){
  const reward=$('rewardImport').value.trim(), html=$('paste').value;
  const sourceRef=$('borderImportSource').value.trim(), checked=$('borderImportDate').value;
  if(!reward||!html||html.length>500000) throw Error('景品と50万文字以内のHTML表を入力してください。');
  const template=document.createElement('template');
  template.innerHTML=html;
  const parsed=[];
  for(const source of template.content.querySelectorAll('table')){
    const [header,...rows]=source.rows;
    if(!header) continue;
    const columns=[...header.cells].map(c=>Number(c.textContent.trim().match(/^#?(\d+)位?$/)?.[1]));
    if(!columns.some(Number.isSafeInteger)) continue;
    let previous=source.previousElementSibling;
    while(previous&&!/^H[1-6]$/.test(previous.tagName)) previous=previous.previousElementSibling;
    const title=previous?.textContent.trim()||'追加イベント';
    const entries=rows.flatMap(row=>{
      const name=row.cells[0]?.textContent.trim(), values={};
      if(!name) return [];
      for(const [i,rank] of columns.entries()){
        const text=row.cells[i]?.textContent.trim();
        if(i&&rank>0&&/^[\d,]+$/.test(text||'')){
          const pt=Number(text.replaceAll(',',''));
          if(Number.isSafeInteger(pt)) values[rank]=pt;
        }
      }
      return Object.keys(values).length?[{name,values}]:[];
    });
    if(entries.length) parsed.push({title,reward,period:'ユーザー追加・開催日未確認',source:sourceRef||null,checked:checked||null,rows:entries});
  }
  if(!parsed.length) throw Error('順位とポイントを含むHTML表を読み取れませんでした。');
  const byKey=new Map(imported.map(entry=>[JSON.stringify([entry.title,entry.reward]),entry]));
  for(const entry of parsed) byKey.set(JSON.stringify([entry.title,entry.reward]),entry);
  imported=[...byKey.values()];
  if(!members().includes(d.member)) d.member=members()[0]??'';
  if(!rewards().includes(d.reward)) d.reward=rewards()[0]??'';
  importNotice=parsed.length+'件のイベント表を追加しました。出典の内容と照合してください。';
}
function measurementScreen(prefix=''){
  return Object.entries(measurements).filter(([k])=>d.type==='item'||['songLP','songSec','songPt'].includes(k))
    .map(([k,label])=>input(prefix+k,label+(k.startsWith('boost')?'（使わない場合は空欄）':'（1周）'))).join('');
}
function packScreen(){
  const labels={name:'パック名',yen:'価格（円）',paid:'有償ダイヤ',free:'無償ダイヤ',limit:'残り購入可能回数',source:'出典（購入画面・URLなど）',checked:'確認日'};
  const refs='<details><summary>公開価格の参考資料（'+listedPacks.length+'件）</summary>'+Object.values(shopSources).map(s=>'<p><a href="'+s.url+'" target="_blank" rel="noopener">'+s.label+'</a>（'+s.checked+'） '+s.status+'</p>').join('')+table(listedPacks.map(p=>[p.name,'¥'+fmt(p.yen)]))+'</details>';
  return '<p>利用するストアの購入画面で価格・内訳・上限を確認し、購入できるパックを登録してください。パックなしでも計算できます。</p>'+
    refs+
    packs.map((p,i)=>'<fieldset><legend>販売パック '+(i+1)+'</legend>'+Object.entries(labels).map(([k,l])=>
    '<label for="pack-'+i+'-'+k+'">'+l+'</label><input id="pack-'+i+'-'+k+'" data-pack="'+i+'" data-field="'+k+'" type="'+(k==='checked'?'date':['name','source'].includes(k)?'text':'number')+'" min="'+(['yen','limit'].includes(k)?1:0)+'" value="'+esc(p[k])+'" '+(['name','yen','limit','paid','free'].includes(k)?'required':'')+'>').join('')+
    '<p><button class="alt" data-action="remove" data-index="'+i+'">削除</button></p></fieldset>').join('')+
    (packs.length<30?'<button class="alt" data-action="add">販売パックを追加</button>':'');
}
function planningInputs(){
  const textKeys=new Set(['calcMode','mode','event','type','member','reward','songType','songRank','songPreset','songQuery','songCondition']);
  const base=Object.fromEntries(Object.keys(defaults).map(k=>[k,textKeys.has(k)||typeof defaults[k]==='boolean'?d[k]:numeric(k)]));
  const enhanced=Object.fromEntries(Object.keys(measurements).map(k=>[k,numeric('up_'+k)]));
  const catalog=packs.map(p=>({name:String(p.name??''),yen:Number(p.yen),paid:p.paid===''||p.paid==null?NaN:Number(p.paid),free:p.free===''||p.free==null?NaN:Number(p.free),limit:Number(p.limit)}));
  const simple=d.calcMode==='simple';
  const measured=d.verifiedUpgrade?[base,enhanced]:[base];
  const scenarios=simple?[estimate(base)]:['auto','boost'].includes(d.songCondition)?measured:measured.map(values=>({...values,...{boostLP:0,boostItems:0,boostPt:0,boostSec:0,boostCookie:0}}));
  return {base,catalog,scenarios,simple};
}
function calculate(){
  const {base,catalog,scenarios,simple}=planningInputs();
  const outcome=solve(base,catalog,scenarios);
  const recommendation=simple?null:recommendSong(base,catalog,outcome,{name:d.songPreset,condition:d.songCondition,seconds:overhead(d.songOverhead),filter:d.songType,notice:'この条件では選択曲の実測プランを表示します。'});
  return {...outcome,recommendation,mode:d.calcMode,...(simple?{assumptions:scenarios[0],source:d.type==='item'?guideSource:null,sourceChecked:d.type==='item'?guideChecked:null}:{})};
}
function planRows(plan){
  return [['到達pt',fmt(plan.pt+numeric('current'))+' pt'],['追加課金','¥'+fmt(plan.yen)],
    ['購入内容',plan.counts.map((count,i)=>count?packs[i].name+' × '+count:'').filter(Boolean).join('、')||'購入なし'],
    ['通常曲／ブースト曲／イベント曲',[plan.a,plan.b,plan.e].map(fmt).join('／')+' 回'],
    ['消費LP',fmt(plan.lp)],['回復用ダイヤ',fmt(plan.ref)],['クッキー交換用有償ダイヤ',fmt(plan.cc)],
    ['消費クッキー',fmt(plan.cookie)],['編成',plan.scenario?'強化後の実測':'現在の編成'],['強化用ダイヤ',fmt(plan.upgrade)],
    ['周回時間',fmt(Math.floor(plan.time/60))+'分 '+(plan.time%60)+'秒']];
}
function resultOutput(){
  try{
    lastResult=calculate();
    const {goal,best,cheapest,recommendation}=lastResult;
    const rec=recommendation?'<h3>推奨通常曲</h3>'+table([['曲名',recommendation.song.name],[recommendation.reached?'必要周回数':'実行可能周回数',fmt(recommendation.plan.a+recommendation.plan.b)+'回（ブースト '+fmt(recommendation.plan.b)+'回）'],['追加課金','¥'+fmt(recommendation.plan.yen)],['到達pt',fmt(recommendation.plan.pt+numeric('current'))+' pt']])+'<p>'+esc((recommendation.estimated?'概算。':'実測プラン。')+recommendation.context)+(recommendation.reached?'':' 現在の条件では目標未達。')+'</p>':'';
    return '<p class="note">'+(lastResult.mode==='simple'?'簡易モードの概算。入力した前提での目安です。':'精密モード。入力した実測値をもとに計算しています。')+'</p><div class="big">'+fmt(best.pt+numeric('current'))+' pt</div><p>目標 '+fmt(goal)+' pt</p><h3>予算内の最大pt</h3>'+
      rec+table(planRows(best))+'<h3>目標達成の最小追加課金</h3>'+(cheapest?table(planRows(cheapest)):'<p>入力条件と予算内では '+fmt(goal-best.pt-numeric('current'))+' pt 不足します。</p>')+
      '<p class="note">自然回復は利用可能な合計LPとして扱います。回復の時刻、LP上限で失われる回復、ランクアップ、順位変動は計算対象外です。</p><button data-action="export">入力・結果をJSON保存</button>';
  }catch(e){
    lastResult=null;
    return '<p class="warn" role="alert">'+esc(e.message)+'</p>';
  }
}
function songOptions(){
  const rate=packRate(packs,d.refillPaid);
  const yenPerLp=rate!=null&&numeric('refill')>0&&numeric('maxlp')>0?rate*numeric('refill')/numeric('maxlp'):null;
  return findSongs({query:d.songQuery,type:d.songType,rank:d.songRank,seconds:overhead(d.songOverhead),yenPerLp}).map(s=>{
    const time=Math.floor(s.total/60)+':'+String(s.total%60).padStart(2,'0');
    const metric=d.songRank==='paid'?(s.cost==null?'課金効率未算出':'約¥'+s.cost.toFixed(1)+'/100個'):
      d.songRank==='lp'?(s.items/s.lp).toFixed(2)+'個/LP':(s.items*60/s.total).toFixed(1)+'個/分';
    return [s.name,s.name+'（'+s.attribute+'・'+s.type+'・'+time+'・'+s.lp+' LP・'+metric+'）'];
  });
}
function songPicker(){
  const options=songOptions();
  return '<fieldset><legend>通常曲を探す（全'+songCatalog.length+'曲・EXPERT）</legend>'+
    input('songQuery','曲名・属性・タイプで検索','search')+
    select('songType','曲タイプ',[['','すべての曲'],...[...new Set(songCatalog.map(s=>s.type))].map(t=>[t,t])])+
    select('songRank','並べ替え',[['collection','時間効率'],['short','最短楽曲'],['lp','LP効率'],['paid','課金効率']])+
    input('songOverhead','画面遷移・ロード（秒／周、0〜3600）')+
    select('songCondition','周回条件',[['auto','等倍・入力済みブーストも比較'],['normal','等倍のみ'],['double','LP消費2倍（実測）'],['triple','LP消費3倍（実測）'],['boost','ブースト使用（実測）']])+
    select('songPreset','通常曲',[['','曲を選択（'+options.length+'件）'],...options])+
    '<p>一覧は等倍の基礎値です。時間効率は基礎アイテム数÷（演奏＋遷移時間）。課金効率は登録済みパックと回復条件から求めた100個あたりの参考額です。</p>'+
    '<p>等倍では選曲時にLPと周回秒数を入力します。倍率・ブースト条件ではゲーム内の実測値を入力してください。ブーストを使う場合は、下のブースト実測欄も入力してください。</p>'+
    '<p><small>'+songSources.checked+'確認。 <a href="'+songSources.duration+'">曲時間</a> · <a href="'+songSources.lp+'">LP</a> · <a href="'+songSources.rewards+'">基礎報酬</a></small></p></fieldset>';
}
function refreshSongOptions(){
  const options=songOptions();
  $('songPreset').replaceChildren(new Option('曲を選択（'+options.length+'件）',''),...options.map(([v,t])=>new Option(t,v,false,v===d.songPreset)));
}
function measurementFields(){
  return select('calcMode','計算モード',[['precise','精密モード（実測値）'],['simple','簡易モード（概算）']])+
    (d.calcMode==='precise'?'<p>現在の編成・周回方式で計測した1周分の結果を入力してください。</p>'+songPicker()+measurementScreen():
      d.type==='direct'?'<p>直接pt型の概算には、参考値や想定値を入力します。</p>'+input('estimateLP','想定消費LP／10分')+input('estimateRate','想定獲得pt／1時間'):
      '<p>攻略計算ページの係数を使う概算です。通常曲のptは0として扱い、20 LP単位で試算します。バックグラウンドはサポート特効を加算しません。手動は精密モードを使ってください。</p><p><a href="'+guideSource+'" target="_blank" rel="noopener">係数の出典（'+guideChecked+'確認）</a></p>'+input('estimateSec','イベント曲の秒数')+check('estimateBoost','クッキー2倍の概算を含める'));
}
function investmentPanel(){
  return '<details id="investment-panel"><summary>特効強化・ガチャ投資最適化</summary>'+
    '<p>低・中・高の投資額と、現在の特効率からの上昇幅（ポイント）を入力してください。各段階で、上昇なし・入力幅の半分・入力幅を比較します。排出確率は未設定です。</p>'+
    investmentTiers.map(([key,label])=>'<fieldset><legend>'+label+'</legend>'+input('gacha_'+key+'_stones','ガチャに使うダイヤ')+input('gacha_'+key+'_delta','特効上昇幅（0〜1,000ポイント）')+'</fieldset>').join('')+
    check('gachaPaid','ガチャは有償ダイヤ限定')+
    '<p>現在の獲得ptに (100＋現在特効＋上昇幅)÷(100＋現在特効) を掛ける試算です。アイテム獲得量と周回時間には補正を掛けません。</p>'+
    '<p><button data-action="compare-investment">ガチャ投資を比較</button></p><div id="investment-results" aria-live="polite"></div></details>';
}
function investmentOutput(){
  const tiers=investmentTiers.flatMap(([key])=>{
    const stones=d['gacha_'+key+'_stones'],delta=d['gacha_'+key+'_delta'];
    return stones===''&&delta===''?[]:[{key,diamonds:Number(stones),delta:delta===''?NaN:Number(delta)}];
  });
  if(!tiers.length) throw Error('低・中・高のうち、比較する段階のダイヤ数と上昇幅を入力してください。');
  const {base,catalog,scenarios}=planningInputs();
  const {baseline,rows,maxDelta,winners}=compareInvestment(base,catalog,scenarios[0],tiers,{paidOnly:d.gachaPaid});
  const duration=s=>s===null?'予算・時間内では未到達':fmt(Math.floor(s/60))+'分 '+(s%60)+'秒';
  const renderCase=(label,{best,fastest})=>table([[label,'＋'+fmt(best.pt)+' pt'],
    ['最終到達pt',fmt(best.pt+base.current)+' pt'],['ポイント時速',best.time?fmt(Math.floor(best.pt*3600/best.time))+' pt/時':'—'],
    ['最大ptプランの周回時間',duration(best.time)],['目標ptまでの最短周回時間',duration(fastest)],
    ['周回用ダイヤ',fmt(best.ref+best.cc)+'個'],['追加課金（ガチャ・周回合計）','¥'+fmt(best.yen)]]);
  return '<h3>予算内で到達ptが高い候補</h3>'+table(winners.map((key,i)=>[['上昇なし','上昇幅の半分','入力した上昇幅'][i],investmentTiers.find(([value])=>value===key)?.[1]??'ガチャ投資なし']))+
    '<h3>特効強化なし・周回に直接投資</h3>'+renderCase('ガチャ消費 0個',baseline)+
    rows.map(row=>{
      const label=investmentTiers.find(([key])=>key===row.key)[1];
      const heading='<h3>'+label+' · ガチャ費用 '+fmt(row.diamonds)+'ダイヤ</h3>';
      if(!row.available) return heading+'<p>所持ダイヤと課金予算の範囲で実行できません。</p>';
      const cut=row.breakEven===null?'＋'+maxDelta+'ポイントの範囲で上回りません':'＋'+fmt(row.breakEven)+'ポイント以上で直接投資を上回ります';
      return heading+'<p>損益分岐点 '+cut+'。</p>'+row.cases.map(c=>renderCase(c.label+'（＋'+fmt(c.delta)+'ポイント）',c.result)).join('');
    }).join('')+'<p>損益分岐点は同じ予算・時間で直接投資の到達ptを超える最小の整数幅です。各結果は想定別の比較で、排出や到達を保証しません。</p>';
}
function result(){
  const open=$('result-edit')?.open?' open':'';
  return '<details id="result-edit"'+open+'><summary>最新イベントの値で再計算</summary>'+
    input('event','イベント名','text')+input('current','現在pt')+input('days','残り日数（小数可）')+input('hours','1日周回可能時間（0～24時間）')+
    input('bonus','編成特効率（%）')+input('support','サポート特効率（%）')+
    '<p>編成や周回条件を変更した場合は、同じ条件で計測した値を入力してください。</p>'+
    measurementFields()+'<p><button data-action="recalculate">更新して再計算</button></p></details>'+
    '<p id="result-dirty" role="status" hidden>入力が変更されました。「更新して再計算」で結果を表示します。</p>'+
    '<div id="result-output" tabindex="-1">'+resultOutput()+'</div>'+investmentPanel();
}
const screens=[
  ()=>input('free','無償ダイヤ')+input('paid','有償ダイヤ')+input('cookie','ブーストクッキー')+input('lp','現在LP')+input('drink','回復アイテム合計LP')+input('items','イベントアイテム'),
  ()=>input('bonus','編成特効率（%）')+input('support','サポート特効率（%）')+input('maxlp','最大LP')+select('mode','周回方式',choices(['バックグラウンド','オート','手動'])),
  ()=>input('event','イベント名','text')+select('type','イベント形式',[['item','アイテム収集型'],['direct','直接pt型']])+input('current','現在pt')+input('days','残り日数（小数可）'),
  borderScreen,
  measurementFields,
  ()=>input('budget','追加課金上限（円）')+packScreen()+input('refill','最大LP分の回復ダイヤ（回復を見込まない場合は空欄）')+check('refillPaid','LP回復は有償ダイヤ限定')+
    (d.type==='item'?input('cookiePack','1回の交換で獲得するクッキー（交換しない場合は空欄）')+input('cookiePrice','交換に必要な有償ダイヤ'):'')+
    (d.calcMode!=='simple'?check('verifiedUpgrade','強化後の実測プランも比較する')+(d.verifiedUpgrade?input('upgrade','確定の強化費用（ダイヤ）')+check('upgradePaid','強化は有償ダイヤ限定')+measurementScreen('up_'):''):''),
  ()=>input('hours','1日周回可能時間（0～24時間）')+input('natural','自然回復LP／日（見込まない場合は空欄）')+input('use','自然回復利用率（0～100%）'),
  result
];
function render(focus=false){
  $('status').textContent='STEP '+(step+1)+'/8　'+names[step];
  $('progress').value=step+1;
  $('screen').innerHTML='<h2 tabindex="-1">'+names[step]+'</h2>'+screens[step]();
  $('nav').innerHTML='<button class="alt" data-action="back">'+(step?'戻る':'初期化')+'</button><button data-action="next">'+(step===7?'最初に戻る':step===6?'計算する':'次へ')+'</button>';
  if(focus) $('screen').querySelector('h2').focus();
  save();
}
$('screen').addEventListener('input',({target})=>{
  const {key,pack,field}=target.dataset;
  if(pack!=null) packs[pack][field]=target.value;
  if(key){
    const value=target.type==='checkbox'?target.checked:target.value;
    if(['member','rank','reward'].includes(key)&&d[key]!==value) d.target='';
    const previous=d[key];
    d[key]=value;
    if(key.startsWith('gacha')){$('investment-results').textContent='設定を変更しました。再度比較してください。';save();return;}
    const multiplier=value=>['double','triple'].includes(value)?value:'normal';
    const changedChart=key==='songPreset'&&value&&previous&&previous!==value;
    const changedMultiplier=key==='songCondition'&&multiplier(previous)!==multiplier(value);
    if(changedChart||changedMultiplier){
      for(const field of ['songLP','songSec','songPt','songItems','boostLP','boostSec','boostPt','boostItems','boostCookie']) d[field]='';
    }
    const song=chartFor(d.songPreset);
    if(song&&['auto','normal'].includes(d.songCondition)&&key==='songPreset'){
      d.songLP=String(song.lp);d.songSec=String(song.seconds+overhead(d.songOverhead));
    }
    if(song&&['auto','normal'].includes(d.songCondition)&&key==='songOverhead'&&Number(d.songSec)===song.seconds+overhead(previous)){
      d.songSec=String(song.seconds+overhead(value));$('songSec').value=d.songSec;
    }
    if(key==='songQuery'||key==='songOverhead') refreshSongOptions();
    if(['songQuery','songRank'].includes(key)){save();return;}
    if(step===7){lastResult=null;$('result-output').hidden=true;$('result-dirty').hidden=false;$('investment-results').textContent='攻略条件が変わりました。再度比較してください。';}
  }
  save();
});
$('screen').addEventListener('change',({target})=>{
  if(target.matches('select,[data-key="verifiedUpgrade"]')){
    const key=target.dataset.key;
    render();
    $('screen').querySelector('[data-key="'+key+'"]')?.focus();
  }
});
document.querySelector('main').addEventListener('click',({target})=>{
  const button=target.closest('[data-action]');
  const action=button?.dataset.action;
  if(action==='next'){
    const invalid=step<7&&[...$('screen').querySelectorAll('input')].find(el=>!el.checkValidity());
    if(invalid){invalid.reportValidity();return;}
    step=(step+1)%8;
  }else if(action==='compare-investment'){
    const output=$('investment-results');
    try{output.innerHTML=investmentOutput();}catch(e){output.textContent=e.message;}
    return;
  }else if(action==='recalculate'){
    const invalid=[...$('result-edit').querySelectorAll('input')].find(el=>!el.checkValidity());
    if(invalid){invalid.reportValidity();return;}
    $('result-edit').open=false;
    render();$('result-output').focus();return;
  }else if(action==='back'){
    if(step) step--;
    else if(confirm('入力を初期化しますか？')){d={...initial};packs=[];}
    else return;
  }else if(action==='refresh'){
    void refreshHistory();return;
  }else if(action==='import'){
    try{importHistory();}catch(e){importNotice=e.message;}
  }else if(action==='add'){
    packs.push({name:'',yen:'',paid:'',free:'',limit:'',source:'',checked:''});
  }else if(action==='remove'){
    packs.splice(Number(button.dataset.index),1);
  }else if(Object.prototype.hasOwnProperty.call(objectives,action)){
    const value=summarize(history())[action];
    if(value!=null) d.target=String(value);
  }else if(action==='export'&&lastResult){
    const blob=new Blob([JSON.stringify({schema:1,d,packs,imported,result:lastResult,archive:{source:publicArchive.source,retrieved:publicArchive.retrieved,unit:publicArchive.unit}},null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob), link=document.createElement('a');
    link.href=url;link.download='nogifes-plan.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    return;
  }else return;
  render(action==='next'||action==='back');
});
render();
if('serviceWorker' in navigator){
  const showOffline=()=>{$('offline').textContent=navigator.serviceWorker.controller?'オフライン起動の準備完了':'オフライン起動を準備中';};
  showOffline();
  navigator.serviceWorker.addEventListener('controllerchange',showOffline);
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(registration=>{
    const showUpdate=()=>{
      if(!registration.waiting||!navigator.serviceWorker.controller) return;
      const button=document.createElement('button');
      button.className='alt';
      button.textContent='最新版に更新';
      button.addEventListener('click',()=>{
        if(!save()) return;
        const waiting=registration.waiting;
        if(!waiting) return;
        button.disabled=true;
        navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});
        waiting.postMessage('activate-update');
      });
      $('update-status').replaceChildren(button);
    };
    const watch=worker=>worker?.addEventListener('statechange',showUpdate);
    registration.addEventListener('updatefound',()=>watch(registration.installing));
    watch(registration.installing);
    showUpdate();
  }).catch(()=>{
    $('offline').textContent='オフライン機能を開始できませんでした。';
  });
}else{
  $('offline').textContent='オフライン起動にはHTTPS接続が必要です。';
}

