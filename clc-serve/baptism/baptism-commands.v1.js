/* Deterministic roster/note commands; no network, writes or private data transmission. */
(function(root){
  "use strict";
  function chineseNumber(n){
    const digits={"零":0,"〇":0,"一":1,"二":2,"兩":2,"三":3,"四":4,"五":5,"六":6,"七":7,"八":8,"九":9};
    if(!/[十百]/.test(n))return Array.from(n).map(c=>digits[c]).join("");
    let total=0,current=0;
    for(const char of n){if(char==="百"||char==="十"){total+=(current||1)*(char==="百"?100:10);current=0;}else current=digits[char];}
    return String(total+current);
  }
  const normalize = s => String(s||"").normalize("NFKC").trim().replace(/\s+/g,"").replace(/[零〇一二兩三四五六七八九十百]+(?=號|位|項|筆)/g,chineseNumber).replace(/(?:牌到|牌至)/g,"排到").replace(/點水[里理李]/g,"點水禮").replace(/[。！!]+$/,"").replace(/^請/,"");
  const groupKey = s=>normalize(s).replace(/^\d+(?:-\d+)?[.、]/,"");
  function parse(text,kind){
    const s=normalize(text);
    const swap=s.match(/^(?:把|將|讓)?(?:第)?([\d零〇一二兩三四五六七八九十百]+)(?:號|位|項|筆)?(?:和|與|跟|、|及)(?:第)?([\d零〇一二兩三四五六七八九十百]+)(?:號|位|項|筆)?(?:對調|交換|互換|互調|調換|換位置)$/);
    if(swap)return {type:"swap",from:Number(/^\d+$/.test(swap[1])?swap[1]:chineseNumber(swap[1])),to:Number(/^\d+$/.test(swap[2])?swap[2]:chineseNumber(swap[2]))};
    const move=s.match(/^(?:第)?(\d+)(?:號|位|項|筆)?(?:移動到|移到|移至|排到|排至|放到|放至|調到|挪到|搬到|拖到|移)(?:第)?(\d+)(?:號|位|項|筆)?(?:的)?(後面|後方|之後|後|前面|前方|之前|前)$/);
    if(move)return {type:"move",from:Number(move[1]),to:Number(move[2]),after:move[3].includes("後")};
    if(kind==="names"){
      const group=s.match(/^(?:第)?(\d+)(?:號|位|筆)?(?:改成|換成|改為|換為|變成|改到|換到|改至|調到|轉到|轉成)(.+)$/);
      if(group)return {type:"group",from:Number(group[1]),group:group[2]};
    }
    const error=Error(kind==="names"?"未能辨識指令。例：3號移到41號後面，或3號改成點水禮。":"未能辨識指令。例：第3項移到第1項前面。");error.code="unrecognized";throw error;
  }
  function index(n,len){
    if(!Number.isSafeInteger(n)||n<1||n>len)throw Error("找不到第 "+n+" 筆；目前共有 "+len+" 筆");
    return n-1;
  }
  function move(rows,ids,from,to,after){
    const a=ids.indexOf(from),b=ids.indexOf(to);
    if(a<0||b<0||a===b)return null;
    const nextRows=[...rows],nextIds=[...ids],row=nextRows.splice(a,1)[0],id=nextIds.splice(a,1)[0];
    const slot=nextIds.indexOf(to)+(after?1:0);
    nextRows.splice(slot,0,row);nextIds.splice(slot,0,id);
    return {rows:nextRows,ids:nextIds,index:slot};
  }
  function apply(text,kind,rows,ids){
    if(rows.length!==ids.length)throw Error("資料順序不同步，請重新編輯");
    return applyAction(parse(text,kind),kind,rows,ids);
  }
  function applyAction(action,kind,rows,ids){
    if(rows.length!==ids.length||!action||!["move","swap","group"].includes(action.type))throw Error("AI 未能辨識有效指令，請重新說明。");
    const from=index(action.from,rows.length);
    if(action.type==="swap"){
      const to=index(action.to,rows.length);if(from===to)throw Error("不能與自己對調");
      const nextRows=[...rows],nextIds=[...ids];[nextRows[from],nextRows[to]]=[nextRows[to],nextRows[from]];[nextIds[from],nextIds[to]]=[nextIds[to],nextIds[from]];
      return {rows:nextRows,ids:nextIds,index:to,message:"已將第 "+action.from+" 筆與第 "+action.to+" 筆對調。尚未儲存。"};
    }
    if(action.type==="move"){
      if(typeof action.after!=="boolean")throw Error("AI 未明確辨識前後位置");
      const to=index(action.to,rows.length);
      const result=move(rows,ids,ids[from],ids[to],action.after);
      if(!result)throw Error("不能移到自己前後");
      return {...result,message:"已將原第 "+action.from+" 筆移到原第 "+action.to+" 筆"+(action.after?"後":"前")+"，新順序第 "+(result.index+1)+" 筆。尚未儲存。"};
    }
    if(kind!=="names"||typeof action.group!=="string"||!action.group.trim()||action.group.length>100)throw Error("無效的施洗分段指令");
    const matches=rows.filter(r=>r.section&&(normalize(r.section)===normalize(action.group)||groupKey(r.section)===groupKey(action.group)));
    const groups=[...new Map(matches.map(r=>[JSON.stringify([r.section,r.pastor]),r])).values()];
    if(!groups.length)throw Error("找不到指定的施洗分段："+action.group);
    if(groups.length>1)throw Error("有多個符合的分段／施洗者，請指定完整分段名稱或手動選擇。");
    const group=groups[0],row=rows[from];
    if(row.section===group.section&&row.pastor===group.pastor)throw Error("原本已在此施洗分段");
    const nextRows=rows.map((r,i)=>i===from?{...r,section:group.section,pastor:group.pastor}:r);
    const target=rows.map((r,i)=>({r,i})).filter(x=>x.i!==from&&x.r.section===group.section&&x.r.pastor===group.pastor).pop()?.i;
    const result=target==null?{rows:nextRows,ids:[...ids],index:from}:move(nextRows,ids,ids[from],ids[target],true);
    return {...result,message:"已將原第 "+action.from+" 位移入「"+group.section+"」（"+group.pastor+"），新順序第 "+(result.index+1)+" 位。尚未儲存。"};
  }
  const api={parse,move,apply,applyAction};
  if(typeof module==="object"&&module.exports)module.exports=api;else root.BaptismCommands=api;
})(typeof window==="undefined"?globalThis:window);
