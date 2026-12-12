import {validInstant} from './time.mjs'
// Only explicit standalone reminder commands. Never turn every due date or note into a notification.
const numberPattern='[0-9一二兩三四五六七八九十零〇]+'
function integer(s){
 if(/^\d+$/.test(s))return Number(s)
 const digits={零:0,〇:0,一:1,二:2,兩:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9}
 if(s.includes('十')){const a=s.split('十');if(a.length!==2)return NaN;return (a[0]?digits[a[0]]:1)*10+(a[1]?digits[a[1]]:0)}
 return digits[s]??NaN
}
const relative=new RegExp('^('+numberPattern+')(分鐘|分鍾|分|個小時|小時|天)(之?後|以後)')
const clock=new RegExp('^(今天|今日|明天|明日|後天)(上午|早上|下午|晚上|中午|凌晨)?('+numberPattern+')(?:點|時)(半|'+numberPattern+'分)?')
const absolute=/^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})/
const clean=s=>s.replace(/^[\s，,。:：、]+/,'').trim()
function dateAt(s,now){
 let m=relative.exec(s)
 if(m){const n=integer(m[1]),ms=m[2]==='天'?86400000:m[2].includes('小時')?3600000:60000;if(!Number.isInteger(n)||n<=0||n>365*24*60||n*ms>365*86400000)return null;return {at:new Date(now+n*ms).toISOString(),rest:s.slice(m[0].length)}}
 m=absolute.exec(s)
 if(m){const at=m[1]+'T'+m[2].padStart(2,'0')+':'+m[3]+':00+08:00';return validInstant(at)?{at,rest:s.slice(m[0].length)}:null}
 m=clock.exec(s)
 if(m){
  const day=['明天','明日'].includes(m[1])?1:m[1]==='後天'?2:0
  let hour=integer(m[3]),minute=m[4]==='半'?30:m[4]?integer(m[4].slice(0,-1)):0
  const period=m[2]
  if(!Number.isInteger(hour)||!Number.isInteger(minute)||minute>59||minute<0)return null
  if(period){if(hour<1||hour>12||(period==='晚上'&&hour===12))return null;hour=hour%12+(['下午','晚上','中午'].includes(period)?12:0)}else if(hour<13||hour>23)return null
  const date=new Date(now+8*3600000+day*86400000).toISOString().slice(0,10)
  const at=date+'T'+String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0')+':00+08:00'
  return validInstant(at)?{at,rest:s.slice(m[0].length)}:null
 }
 return null
}
export function parseReminderCommand(raw,now=Date.now()){
 const text=String(raw||'').normalize('NFKC').trim()
 if(!text||!Number.isFinite(now))return {state:'not-reminder'}
 if(/^(不要|別|不用|取消).*提醒/.test(text))return {state:'clarify',reason:'cancel_requires_selection'}
 let parsed,title
 if(text.startsWith('提醒我')){
  parsed=dateAt(clean(text.slice(3)),now)
  if(!parsed)return {state:'clarify',reason:'time'}
  title=clean(parsed.rest)
 }else{
  parsed=dateAt(text,now)
  if(!parsed){
   return /^(?:今天|明天|後天|\d|[一二兩三四五六七八九十]).{0,24}提醒我/.test(text)?{state:'clarify',reason:'time'}:{state:'not-reminder'}
  }
  const rest=clean(parsed.rest)
  if(!rest.startsWith('提醒我'))return {state:'not-reminder'}
  title=clean(rest.slice(3))
 }
 if(!title||title.length>150||/[\r\n]/.test(title)||title.includes('提醒我')||Date.parse(parsed.at)<=now)return {state:'clarify',reason:'details'}
 return {state:'ready',title,at:new Date(parsed.at).toISOString()}
}
