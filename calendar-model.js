'use strict';
const CAL_DAYS=['MO','TU','WE','TH','FR','SA','SU'];
const calFormatters=new Map();
function calValidDay(day){return typeof day==='string'&&/^[1-9]\d{3}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day+'T00:00:00Z'))&&new Date(day+'T00:00:00Z').toISOString().slice(0,10)===day;}
function calValidTime(time){return typeof time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time);}
function calValidZone(zone){try{if(typeof zone!=='string'||zone.length>100)return false;new Intl.DateTimeFormat('en',{timeZone:zone}).format();return true;}catch{return false;}}
function calDayAdd(day,n){return new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);}
function calDayDiff(a,b){return Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/86400000);}
function calWeekday(day){return (new Date(day+'T00:00:00Z').getUTCDay()+6)%7;}
function calZoneParts(ms,zone){
 if(!calFormatters.has(zone))calFormatters.set(zone,new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}));
 const p=Object.fromEntries(calFormatters.get(zone).formatToParts(new Date(ms)).map(p=>[p.type,p.value]));return {day:p.year.padStart(4,'0')+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute,second:p.second};
}
function calOffset(ms,zone){const p=calZoneParts(ms,zone);return Date.parse(p.day+'T'+p.time+':'+p.second+'Z')-Math.floor(ms/1000)*1000;}
function calWallToUtc(day,time,zone,allowGap=false){
 if(!calValidDay(day)||!calValidTime(time)||!calValidZone(zone))throw Error('Проверьте дату, время и часовой пояс.');
 const wall=Date.parse(day+'T'+time+':00Z'),offsets=new Set([-2,-1,0,1,2].map(n=>calOffset(wall+n*86400000,zone))),matches=[];
 for(const offset of offsets){const instant=wall-offset,p=calZoneParts(instant,zone);if(p.day===day&&p.time===time)matches.push(instant);}
 if(matches.length)return Math.min(...matches);
 if(allowGap)return wall-Math.min(...offsets);
 throw Error('Такого местного времени нет из-за перехода часов. Выберите другое время.');
}
function calendarDefaultZone(model){return model?.settings?.calendarTimeZone||Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';}
function normalizeCalendarEvent(event,defaultZone='UTC'){
 const out={...event,calendarVersion:1,allDay:Boolean(event.allDay),timeZone:event.timeZone||defaultZone};
 out.time=out.allDay?'00:00':event.time||'12:00';out.endDay=event.endDay||out.day;
 if(out.allDay){out.endTime='00:00';out.startAt=null;out.endAt=null;}
 else{
  const start=calWallToUtc(out.day,out.time,out.timeZone);
  if(event.endTime)out.endTime=event.endTime;
  else{const p=calZoneParts(start+3600000,out.timeZone);out.endDay=p.day;out.endTime=p.time;}
  const end=calWallToUtc(out.endDay,out.endTime,out.timeZone);if(end<start)throw Error('Окончание не может быть раньше начала.');
  out.startAt=new Date(start).toISOString();out.endAt=new Date(end).toISOString();
 }
 out.location=event.location||'';out.participants=event.participants||[];out.attendees=event.attendees||[];out.reminders=event.reminders||((event.remind||0)?[event.remind]:[]);out.remind=out.reminders[0]||0;out.recurrence=event.recurrence||null;out.exceptions=event.exceptions||[];out.calendarRevision=event.calendarRevision||0;out.icalUid=event.icalUid||event.id+'@dreamteam.local';out.body=event.body||'';
 if(!validCalendarEvent(out))throw Error('Проверьте даты, правило повторения и напоминания.');
 return out;
}
function validCalendarRule(rule,startDay){
 if(rule===null||rule===undefined)return true;
 if(!rule||typeof rule!=='object'||Array.isArray(rule)||!['DAILY','WEEKLY','MONTHLY','YEARLY'].includes(rule.freq)||!Number.isInteger(rule.interval)||rule.interval<1||rule.interval>366)return false;
 if(Object.keys(rule).some(k=>!['freq','interval','count','until','untilAt','byDay','byMonthDay'].includes(k)))return false;
 if(rule.count!==undefined&&rule.count!==null&&(!Number.isInteger(rule.count)||rule.count<1||rule.count>10000))return false;
 if(rule.until&&(!calValidDay(rule.until)||rule.until<startDay))return false;
 if(rule.count&&rule.until)return false;
 if(rule.untilAt!==undefined&&(!rule.until||typeof rule.untilAt!=='string'||!Number.isFinite(Date.parse(rule.untilAt))))return false;
 if(rule.byDay!==undefined&&(!['DAILY','WEEKLY'].includes(rule.freq)||!Array.isArray(rule.byDay)||!rule.byDay.length||new Set(rule.byDay).size!==rule.byDay.length||rule.byDay.some(d=>!CAL_DAYS.includes(d))||!rule.byDay.includes(CAL_DAYS[calWeekday(startDay)])))return false;
 if(rule.byMonthDay!==undefined&&(rule.freq!=='MONTHLY'||!Array.isArray(rule.byMonthDay)||!rule.byMonthDay.length||new Set(rule.byMonthDay).size!==rule.byMonthDay.length||rule.byMonthDay.some(n=>!Number.isInteger(n)||n===0||Math.abs(n)>31)))return false;
 if(rule.byMonthDay){const [year,month,day]=startDay.split('-').map(Number),days=new Date(year,month,0).getDate();if(!rule.byMonthDay.some(n=>(n<0?days+n+1:n)===day))return false;}
 return true;
}
function validCalendarEvent(event){
 if(!calValidDay(event.day)||!calValidTime(event.time)||typeof event.body!=='string')return false;
 if(event.calendarVersion===undefined)return [0,5,10,30,60].includes(event.remind);
 if(event.calendarVersion!==1||typeof event.allDay!=='boolean'||!calValidZone(event.timeZone)||!calValidDay(event.endDay)||!calValidTime(event.endTime)||typeof event.location!=='string'||event.location.length>2000)return false;
 if(event.allDay){if(event.endDay<event.day||event.startAt!==null||event.endAt!==null)return false;}
 else{try{if(typeof event.startAt!=='string'||typeof event.endAt!=='string'||Date.parse(event.startAt)!==calWallToUtc(event.day,event.time,event.timeZone)||Date.parse(event.endAt)!==calWallToUtc(event.endDay,event.endTime,event.timeZone)||Date.parse(event.endAt)<Date.parse(event.startAt))return false;}catch{return false;}}
 if(!Array.isArray(event.reminders)||event.reminders.length>10||new Set(event.reminders).size!==event.reminders.length||event.reminders.some(n=>!Number.isInteger(n)||n<0||n>43200)||event.remind!==(event.reminders[0]||0))return false;
 if(!Array.isArray(event.participants)||event.participants.some(v=>typeof v!=='string')||!Array.isArray(event.attendees)||event.attendees.some(v=>typeof v!=='string'||v.length>1000))return false;
 if(typeof event.icalUid!=='string'||!event.icalUid.trim()||event.icalUid.length>1000||/[\r\n]/.test(event.icalUid)||!Number.isSafeInteger(event.calendarRevision)||event.calendarRevision<0||!validCalendarRule(event.recurrence,event.day))return false;
 if(event.recurrence?.untilAt&&Date.parse(event.recurrence.untilAt)<Date.parse(event.startAt))return false;
 if(!Array.isArray(event.exceptions)||event.exceptions.length>1000||new Set(event.exceptions.map(x=>x?.key)).size!==event.exceptions.length)return false;
 for(const ex of event.exceptions){
  if(!ex||typeof ex.key!=='string'||!calValidDay(ex.key.slice(0,10))||ex.key<event.day||ex.key!==(event.allDay?ex.key.slice(0,10):ex.key.slice(0,10)+'T'+event.time)||typeof ex.cancelled!=='boolean')return false;
  if(!ex.cancelled){const o=ex.override;if(!o||!calValidDay(o.day)||!calValidDay(o.endDay)||!calValidTime(o.time)||!calValidTime(o.endTime)||typeof o.title!=='string'||!o.title.trim()||typeof o.body!=='string'||typeof o.location!=='string')return false;try{if(event.allDay?o.endDay<o.day:calWallToUtc(o.endDay,o.endTime,event.timeZone)<calWallToUtc(o.day,o.time,event.timeZone))return false;}catch{return false;}}
 }
 return true;
}
function calendarCandidates(event,fromDay,toDay){
 const rule=event.recurrence,start=event.day,dates=[];if(!rule)return start>=fromDay&&start<toDay?[start]:[];
 const [year,month,day]=start.split('-').map(Number),interval=rule.interval;let emitted=0,steps=0;
 let period=0;
 if(!rule.count){if(rule.freq==='DAILY')period=Math.max(0,Math.floor(calDayDiff(fromDay,start)/interval)-1);if(rule.freq==='WEEKLY')period=Math.max(0,Math.floor(calDayDiff(fromDay,start)/(7*interval))-1);if(rule.freq==='MONTHLY')period=Math.max(0,Math.floor(((Number(fromDay.slice(0,4))-year)*12+Number(fromDay.slice(5,7))-month)/interval)-1);if(rule.freq==='YEARLY')period=Math.max(0,Math.floor((Number(fromDay.slice(0,4))-year)/interval)-1);}
 while(steps++<50000){
  let candidates=[],periodStart;
  if(rule.freq==='DAILY'){periodStart=calDayAdd(start,period*interval);if(!rule.byDay||rule.byDay.includes(CAL_DAYS[calWeekday(periodStart)]))candidates=[periodStart];}
  if(rule.freq==='WEEKLY'){periodStart=calDayAdd(start,-calWeekday(start)+period*interval*7);candidates=(rule.byDay||[CAL_DAYS[calWeekday(start)]]).map(d=>calDayAdd(periodStart,CAL_DAYS.indexOf(d))).sort();}
  if(rule.freq==='MONTHLY'){
   const index=year*12+month-1+period*interval,y=Math.floor(index/12),m=index%12+1;if(y>9999)break;periodStart=String(y).padStart(4,'0')+'-'+String(m).padStart(2,'0')+'-01';const days=new Date(y,m,0).getDate();candidates=(rule.byMonthDay||[day]).map(n=>n<0?days+n+1:n).filter(n=>n>=1&&n<=days).map(n=>periodStart.slice(0,8)+String(n).padStart(2,'0')).sort();
  }
  if(rule.freq==='YEARLY'){const y=year+period*interval;if(y>9999)break;periodStart=String(y).padStart(4,'0')+'-01-01';const candidate=String(y).padStart(4,'0')+start.slice(4);if(calValidDay(candidate))candidates=[candidate];}
  if(periodStart>=toDay||rule.until&&periodStart>rule.until)break;
  for(const candidate of new Set(candidates)){
   if(candidate<start||rule.until&&candidate>rule.until)continue;
   let instant;try{instant=calWallToUtc(candidate,event.allDay?'00:00':event.time,event.timeZone,event.allDay);}catch{continue;}
   if(rule.untilAt&&instant>Date.parse(rule.untilAt))continue;
   emitted++;if(rule.count&&emitted>rule.count)return dates;
   if(candidate>=fromDay&&candidate<toDay)dates.push(candidate);
   if(dates.length>10000)throw Error('Слишком много вхождений. Сузьте период календаря.');
  }
  period++;
 }
 if(steps>=50000)throw Error('Правило повторения выходит за поддержанный диапазон.');
 return dates;
}
function expandCalendarEvent(input,fromDay,toDay,viewZone='UTC'){
 const event=normalizeCalendarEvent(input,input.timeZone||viewZone),duration=event.allDay?0:Date.parse(event.endAt)-Date.parse(event.startAt),span=calDayDiff(event.endDay,event.day),from=calWallToUtc(fromDay,'00:00',viewZone,true),to=calWallToUtc(toDay,'00:00',viewZone,true),result=[],seen=new Set();
 const exceptions=new Map(event.exceptions.map(ex=>[ex.key,ex]));
 const add=(day,key,override)=>{
  if(seen.has(key))return;seen.add(key);const data=override||{day,time:event.time,endDay:calDayAdd(day,span),endTime:event.endTime,title:event.title,body:event.body,location:event.location};
  let startAt,endAt,displayStart,displayEnd;
  if(event.allDay){displayStart=data.day;displayEnd=data.endDay;startAt=calWallToUtc(data.day,'00:00',event.timeZone,true);endAt=calWallToUtc(calDayAdd(data.endDay,1),'00:00',event.timeZone,true);if(displayStart>=toDay||displayEnd<fromDay)return;}
  else{try{startAt=calWallToUtc(data.day,data.time,event.timeZone);endAt=override?calWallToUtc(data.endDay,data.endTime,event.timeZone):startAt+duration;}catch{return;}if(startAt>=to||Math.max(endAt,startAt+1)<=from)return;displayStart=calZoneParts(startAt,viewZone).day;displayEnd=calZoneParts(Math.max(startAt,endAt-1),viewZone).day;}
  const actualEnd=event.allDay?null:calZoneParts(endAt,event.timeZone);
  result.push({eventId:event.id,key,event,...data,...(actualEnd?{endDay:actualEnd.day,endTime:actualEnd.time}:{}),allDay:event.allDay,startAt,endAt,displayStart,displayEnd,displayTime:event.allDay?'Весь день':calZoneParts(startAt,viewZone).time,displayEndTime:event.allDay?'':calZoneParts(endAt,viewZone).time});
 };
 for(const day of calendarCandidates(event,calDayAdd(fromDay,-Math.max(span+3,3)),calDayAdd(toDay,3))){const key=event.allDay?day:day+'T'+event.time,ex=exceptions.get(key);if(!ex?.cancelled)add(day,key,ex?.override);}
 for(const ex of event.exceptions)if(!ex.cancelled&&!seen.has(ex.key)&&calendarCandidates(event,ex.key.slice(0,10),calDayAdd(ex.key.slice(0,10),1)).length)add(ex.key.slice(0,10),ex.key,ex.override);
 return result.sort((a,b)=>a.startAt-b.startAt||a.key.localeCompare(b.key));
}
function commitCalendarEvent(model,draft,expectedRevision){
 const old=model.events.find(x=>x.id===draft.id);if(expectedRevision!==null&&!old)throw Error('Событие удалено. Сохраните изменения как новое событие.');
 if(old){requireActive(old);if(old.folder!==draft.folder)throw Error('Событие перемещено. Откройте редактор заново.');if((old.calendarRevision||0)!==expectedRevision)throw Error('Событие изменилось в другой вкладке. Откройте сохранённую версию.');}
 const next=normalizeCalendarEvent({...old,...draft,links:old?.links||draft.links||[],calendarRevision:Math.max((old?.calendarRevision||0)+1,draft.icalSequence||0)},calendarDefaultZone(model));
 if(old){for(const k of ['lifecycleRev','archivedAt','deletedAt']){delete next[k];if(old[k]!==undefined)next[k]=old[k];}Object.assign(old,next);}else model.events.push(next);return next;
}
