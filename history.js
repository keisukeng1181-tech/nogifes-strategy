const dateStamp=(y,m,d)=>{
  const date=new Date(Date.UTC(y,m-1,d));
  return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d?date.getTime():null;
};
export function endDate(period){
  const match=period.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})\s*[-–〜～]\s*(?:(\d{4})\/)?(\d{1,2})\/(\d{1,2})$/);
  if(!match) return null;
  const [year,month,day,endYear,endMonth,endDay]=match.slice(1).map(Number);
  const start=dateStamp(year,month,day);
  const end=dateStamp(endYear||(endMonth<month?year+1:year),endMonth,endDay);
  return start!==null&&end!==null&&end>=start?end:null;
}
export function summarize(rows){
  const values=rows.map(r=>r.points).filter(x=>Number.isSafeInteger(x)&&x>=0).sort((a,b)=>a-b);
  if(!values.length) return {count:0};
  const dated=rows.filter(r=>Number.isSafeInteger(r.points)&&r.points>=0&&endDate(r.period)!==null)
    .sort((a,b)=>endDate(b.period)-endDate(a.period));
  const recent=dated.slice(0,3);
  const trend=recent.length>=2?Math.round(recent.reduce((s,r,i)=>s+r.points*(recent.length-i),0)/(recent.length*(recent.length+1)/2)):null;
  const midpoint=Math.floor(values.length/2);
  return {count:values.length,avg:Math.round(values.reduce((a,b)=>a+b,0)/values.length),max:values[values.length-1],
    median:Math.round((values[midpoint]+values[Math.floor((values.length-1)/2)])/2),
    latest:recent[0]?.points??null,trend,recentCount:recent.length,
    change:recent.length>=2?recent[0].points-recent[recent.length-1].points:null};
}
export function readPublicTable(template,source,retrieved){
  const elements=[...template.content.querySelectorAll('h2[id], table')];
  const result=[];
  for(let i=0;i<elements.length;i+=2){
    const title=elements[i], table=elements[i+1];
    if(title?.tagName!=='H2'||table?.tagName!=='TABLE') throw Error('公開表の構造が変更されています。');
    let dl=title.nextElementSibling;
    while(dl&&dl.tagName!=='DL'&&dl!==table) dl=dl.nextElementSibling;
    const period=dl?.querySelector('dd')?.textContent.trim();
    const reward=dl?.querySelectorAll('dd')[1]?.textContent.trim();
    if(!period||endDate(period)===null||!reward) throw Error('イベント期間や景品を確認できません。');
    const [header,...body]=table.rows;
    const [name,...labels]=[...(header?.cells??[])].map(c=>c.textContent.trim());
    const ranks=labels.map(l=>Number(l.match(/^#(\d+)$/)?.[1]));
    if(name!=='Name'||!ranks.length||ranks.some(r=>!Number.isSafeInteger(r)||r<1)||new Set(ranks).size!==ranks.length)
      throw Error('公開表の順位見出しが変わっています。');
    const seen=new Set();
    const rows=body.map(row=>{
      const [member,...cells]=[...row.cells].map(c=>c.textContent.trim());
      if(!member||seen.has(member)||cells.length!==ranks.length) throw Error('公開表に重複名義または欠けた行があります。');
      seen.add(member);
      const values=Object.fromEntries(cells.map((cell,j)=>{
        if(!cell||/^[-–—]+$/.test(cell)) return [ranks[j],null];
        const value=Number(cell.replaceAll(',',''));
        if(!/^\d+$|^\d{1,3}(?:,\d{3})+$/.test(cell)||!Number.isSafeInteger(value)) throw Error('公開表のポイントを読み取れません。');
        return [ranks[j],value];
      }));
      return {name:member,values};
    });
    if(!rows.length) throw Error('公開表に空のイベントが含まれています。');
    result.push({id:title.id,title:title.textContent.trim(),period,reward,rows});
  }
  if(!result.length||new Set(result.map(r=>r.id)).size!==result.length) throw Error('公開表が空かイベントが重複しています。');
  return {source,retrieved,unit:'pt',events:result};
}
export function mergePublic(current,update){
  const byId=new Map(current.events.map(e=>[e.id,e]));
  for(const event of update.events) byId.set(event.id,event);
  return {...update,events:[...byId.values()].sort((a,b)=>endDate(b.period)-endDate(a.period))};
}

