const checked='2026-12-03';
export const shopSources={
  web:{label:'公式Webショップ',url:'https://app-pay.jp/app/nogifes/',checked,status:'公開ページ確認。商品ごとの価格・配分・上限は未確認。'},
  ios:{label:'日本のApp Store・アプリ内購入の公開表示',url:'https://apps.apple.com/jp/app/id1279229094',checked,status:'公開表示の抜粋。ゲーム内の販売中商品、ダイヤ配分、購入上限は未確認。'},
  game:{label:'ゲーム内ショップ',url:'https://nogifes.jp/faq/',checked,status:'購入経路のみ公式FAQで確認。実機での商品一覧は未確認。'}
};
export const listedPacks=[
  ['ダイヤ6個',160,6],['ダイヤ206個',5000,206],['ダイヤ545個',13000,545],['ダイヤ835個',13000,835],
  ['ダイヤ24個',700,24],['ダイヤ835個',10000,835],['ダイヤ6個',150,6],['上り坂パック',1000,null],
  ['ダイヤ42個',1100,42],['ダイヤ97個',2500,97]
].map(([name,yen,listedTotal],i)=>({id:'ios-'+(i+1),source:'ios',name,yen,listedTotal,paid:null,free:null,limit:null,availability:'未確認'}));

