'use strict';
const calTimeZoneExports=new Map();
const icsEscape=value=>String(value??'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
const icsUnescape=value=>String(value??'').replace(/\\([nN,;\\])/g,(_,v)=>v.toLowerCase()==='n'?'\n':v);
const icsDate=day=>day.replace(/-/g,'');
const icsLocal=(day,time)=>icsDate(day)+'T'+time.replace(':','')+'00';
const icsUtc=ms=>new Date(ms).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
function icsFold(line){let result='',part='',bytes=0;for(const char of line){const size=new TextEncoder().encode(char).length;if(bytes+size>75){result+=part+'\r\n';part=' ';bytes=1;}part+=char;bytes+=size;}return result+part;}
function icsOffset(value){const sign=value<0?'-':'+',seconds=Math.abs(Math.round(value/1000)),minutes=Math.floor(seconds/60);return sign+String(Math.floor(minutes/60)).padStart(2,'0')+String(minutes%60).padStart(2,'0')+(seconds%60?String(seconds%60).padStart(2,'0'):'');}
function icsTimezone(zone){
 if(zone==='UTC')return '';
 if(calTimeZoneExports.has(zone))return calTimeZoneExports.get(zone);
 const first=Date.parse('1900-01-01T00:00:00Z'),last=Date.parse('2101-01-01T00:00:00Z'),step=7*86400000,groups=new Map();let before=calOffset(first,zone),at=first;
 const lines=['BEGIN:VTIMEZONE','TZID:'+zone,'X-LIC-LOCATION:'+zone,'BEGIN:STANDARD','DTSTART:19000101T000000','TZOFFSETFROM:'+icsOffset(before),'TZOFFSETTO:'+icsOffset(before),'END:STANDARD'];
 while(at<last){const next=Math.min(last,at+step),after=calOffset(next,zone);if(after!==before){let lo=Math.floor(at/1000),hi=Math.floor(next/1000);while(hi-lo>1){const mid=Math.floor((hi+lo)/2);if(calOffset(mid*1000,zone)===before)lo=mid;else hi=mid;}const transition=hi*1000,local=new Date(transition+before).toISOString(),day=local.slice(0,10),time=local.slice(11,19),year=Number(day.slice(0,4)),month=Number(day.slice(5,7)),date=Number(day.slice(8,10)),days=new Date(year,month,0).getDate(),ordinal=date+7>days?-1:Math.floor((date-1)/7)+1,weekDay=CAL_DAYS[calWeekday(day)],key=before+'/'+after;
   if(!groups.has(key))groups.set(key,{before,after,dates:[]});groups.get(key).dates.push({year,day,value:icsDate(day)+'T'+time.replace(/:/g,''),pattern:month+'/'+ordinal+weekDay+'/'+time,month,ordinal,weekDay});before=after;}
  at=next;
 }
 for(const group of groups.values()){
  const tail=group.dates.filter(d=>d.year>=2090),canRepeat=tail.length>=9&&new Set(tail.map(d=>d.pattern)).size===1&&new Set(tail.map(d=>d.year)).size===tail.length;
  const historical=canRepeat?group.dates.filter(d=>d.year<2090):group.dates;
  const push=(dates,rule)=>{if(!dates.length)return;lines.push('BEGIN:'+(group.after>group.before?'DAYLIGHT':'STANDARD'),'DTSTART:'+dates[0].value,'TZOFFSETFROM:'+icsOffset(group.before),'TZOFFSETTO:'+icsOffset(group.after));if(rule)lines.push(rule);else if(dates.length>1)lines.push('RDATE:'+dates.slice(1).map(d=>d.value).join(','));lines.push('END:'+(group.after>group.before?'DAYLIGHT':'STANDARD'));};
  push(historical);if(canRepeat)push(tail,['RRULE:FREQ=YEARLY','BYMONTH='+tail[0].month,'BYDAY='+tail[0].ordinal+tail[0].weekDay].join(';'));
 }
 lines.push('END:VTIMEZONE');const value=lines.join('\r\n');calTimeZoneExports.set(zone,value);return value;
}
function icsRule(event){const r=event.recurrence;if(!r)return '';const parts=['FREQ='+r.freq];if(r.interval!==1)parts.push('INTERVAL='+r.interval);if(r.count)parts.push('COUNT='+r.count);if(r.until)parts.push('UNTIL='+(event.allDay?icsDate(r.until):icsUtc(r.untilAt?Date.parse(r.untilAt):calWallToUtc(calDayAdd(r.until,1),'00:00',event.timeZone,true)-1000)));if(r.byDay)parts.push('BYDAY='+r.byDay.join(','));if(r.byMonthDay)parts.push('BYMONTHDAY='+r.byMonthDay.join(','));return parts.join(';');}
function exportCalendarIcs(events,model){
 const normalized=events.map(e=>normalizeCalendarEvent(e,calendarDefaultZone(model))),zones=[...new Set(normalized.filter(e=>!e.allDay).map(e=>e.timeZone))];
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//DreamTeam//Calendar//RU','CALSCALE:GREGORIAN'];
 for(const zone of zones){const component=icsTimezone(zone);if(component)lines.push(...component.split('\r\n'));}
 const dateLine=(name,day,time,event)=>event.allDay?name+';VALUE=DATE:'+icsDate(day):event.timeZone==='UTC'?name+':'+icsUtc(calWallToUtc(day,time,'UTC')):name+';TZID='+event.timeZone+':'+icsLocal(day,time);
 const component=(event,key,override,cancelled=false)=>{
  const data=override||event;lines.push('BEGIN:VEVENT','UID:'+icsEscape(event.icalUid),'DTSTAMP:'+icsUtc(Date.now()),'SEQUENCE:'+event.calendarRevision);
  if(key)lines.push(dateLine('RECURRENCE-ID',key.slice(0,10),event.time,event));
  if(cancelled){lines.push('STATUS:CANCELLED',dateLine('DTSTART',key.slice(0,10),event.time,event),'END:VEVENT');return;}
  lines.push(dateLine('DTSTART',data.day,data.time,event),dateLine('DTEND',event.allDay?calDayAdd(data.endDay,1):data.endDay,data.endTime,event),'SUMMARY:'+icsEscape(data.title),'DESCRIPTION:'+icsEscape(data.body),'LOCATION:'+icsEscape(data.location));
  if(!key){const rule=icsRule(event);if(rule)lines.push('RRULE:'+rule);const excluded=event.exceptions.filter(e=>e.cancelled).map(e=>event.allDay?icsDate(e.key):event.timeZone==='UTC'?icsUtc(calWallToUtc(e.key.slice(0,10),event.time,'UTC')):icsLocal(e.key.slice(0,10),event.time));if(excluded.length)lines.push('EXDATE'+(event.allDay?';VALUE=DATE':event.timeZone==='UTC'?'':';TZID='+event.timeZone)+':'+excluded.join(','));}
  for(const id of event.participants){const person=model.people.find(p=>p.id===id);if(person)lines.push('ATTENDEE;CN="'+person.name.replace(/\^/g,'^^').replace(/"/g,"^'").replace(/[\r\n]/g,'^n')+'":urn:uuid:'+id);}
  for(const address of event.attendees)lines.push('ATTENDEE:'+address.replace(/[\r\n]/g,''));
  for(const minutes of event.reminders)lines.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+icsEscape(data.title),'TRIGGER:-PT'+minutes+'M','END:VALARM');
  lines.push('END:VEVENT');
 };
 for(const event of normalized){component(event);for(const ex of event.exceptions)if(!ex.cancelled)component(event,ex.key,ex.override);}
 lines.push('END:VCALENDAR');return lines.map(icsFold).join('\r\n')+'\r\n';
}
function parseIcsTree(text){
 if(typeof text!=='string'||text.length>3000000)throw Error('Файл ICS слишком большой.');
 const lines=text.replace(/^\uFEFF/,'').replace(/\r?\n[ \t]/g,'').split(/\r?\n/),stack=[],roots=[];
 const splitOutside=(value,separator)=>{const parts=[];let quoted=false,start=0;for(let i=0;i<value.length;i++){if(value[i]==='"')quoted=!quoted;if(!quoted&&value[i]===separator){parts.push(value.slice(start,i));start=i+1;}}parts.push(value.slice(start));return parts;};
 for(const line of lines){if(!line.trim())continue;const bits=splitOutside(line,':'),head=bits.shift(),value=bits.join(':');if(!bits.length&&!line.includes(':'))throw Error('Некорректная строка ICS.');const meta=splitOutside(head,';'),name=meta.shift().toUpperCase(),params={};for(const token of meta){const index=token.indexOf('=');if(index<1)throw Error('Некорректный параметр ICS.');params[token.slice(0,index).toUpperCase()]=token.slice(index+1).replace(/^"|"$/g,'');}
  if(name==='BEGIN'){const node={name:value.toUpperCase(),props:[],children:[]};if(stack.length)stack[stack.length-1].children.push(node);else roots.push(node);stack.push(node);if(stack.length>8)throw Error('Некорректная вложенность ICS.');}
  else if(name==='END'){if(stack.pop()?.name!==value.toUpperCase())throw Error('Нарушена структура ICS.');}
  else{if(!stack.length)throw Error('Свойство вне календаря.');stack[stack.length-1].props.push({name,params,value});}
 }
 if(stack.length||roots.length!==1||roots[0].name!=='VCALENDAR')throw Error('Файл должен содержать один VCALENDAR.');return roots[0];
}
function icsProperty(node,name){return node.props.find(p=>p.name===name);}
function icsDateValue(prop,floatingZone,allowSeconds=false){
 if(!prop)throw Error('Не указано начало события.');const value=prop.value,allDay=prop.params.VALUE==='DATE'||/^\d{8}$/.test(value),day=value.slice(0,4)+'-'+value.slice(4,6)+'-'+value.slice(6,8);
 if(!calValidDay(day))throw Error('Некорректная дата ICS.');
 if(allDay){if(!/^\d{8}$/.test(value))throw Error('Некорректная дата «весь день».');return {day,time:'00:00',allDay:true,timeZone:floatingZone};}
 if(!/^\d{8}T\d{6}Z?$/.test(value)||!allowSeconds&&value.slice(13,15)!=='00')throw Error('Поддерживаются встречи с точностью до минуты.');
 const time=value.slice(9,11)+':'+value.slice(11,13),zone=value.endsWith('Z')?'UTC':prop.params.TZID||floatingZone;if(!calValidZone(zone))throw Error('Неизвестный часовой пояс: '+zone);
 const instant=calWallToUtc(day,time,zone)+Number(value.slice(13,15))*1000;return {day,time,allDay:false,timeZone:zone,instant};
}
function parseIcsRule(value,start){
 const props={};for(const part of value.split(';')){const [key,val]=part.split('=');if(!key||!val||props[key]!==undefined)throw Error('Некорректное правило повторения.');props[key]=val;}
 for(const key of Object.keys(props))if(!['FREQ','INTERVAL','COUNT','UNTIL','BYDAY','BYMONTHDAY','WKST'].includes(key))throw Error('Правило '+key+' пока не поддерживается.');
 if(props.WKST&&props.WKST!=='MO')throw Error('Поддерживаются серии с началом недели в понедельник.');
 const rule={freq:props.FREQ,interval:Number(props.INTERVAL||1)};if(props.COUNT)rule.count=Number(props.COUNT);
 if(props.UNTIL){const until=icsDateValue({value:props.UNTIL,params:{}},start.timeZone,true);rule.until=until.allDay?until.day:calZoneParts(until.instant,start.timeZone).day;if(!until.allDay)rule.untilAt=new Date(until.instant).toISOString();}
 if(props.BYDAY)rule.byDay=props.BYDAY.split(',');if(props.BYMONTHDAY)rule.byMonthDay=props.BYMONTHDAY.split(',').map(Number);
 if(!validCalendarRule(rule,start.day))throw Error('Неподдержанное или некорректное правило: '+value);return rule;
}
function parseIcsEvent(node,zone,people,notes){
 const externalUid=icsProperty(node,'UID')?.value;if(!externalUid)throw Error('Нет UID события.');
 for(const name of ['ATTACH','ORGANIZER','URL','GEO','CATEGORIES'])if(icsProperty(node,name))notes.push('Поле '+name+' не импортируется.');
 if(node.props.some(p=>['RDATE','EXRULE'].includes(p.name)))throw Error('RDATE и EXRULE пока не поддерживаются.');
 if(node.props.filter(p=>p.name==='RRULE').length>1)throw Error('Несколько правил RRULE не поддерживаются.');
 const start=icsDateValue(icsProperty(node,'DTSTART'),zone),endProp=icsProperty(node,'DTEND'),durationProp=icsProperty(node,'DURATION');let end;
 if(endProp&&durationProp)throw Error('DTEND и DURATION не могут использоваться одновременно.');
 if(endProp){end=icsDateValue(endProp,start.timeZone);if(end.allDay!==start.allDay)throw Error('Тип окончания не совпадает с началом.');}
 else if(durationProp){const m=durationProp.value.match(/^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/);if(!m)throw Error('Неподдержанная длительность.');const minutes=Number(m[1]||0)*10080+Number(m[2]||0)*1440+Number(m[3]||0)*60+Number(m[4]||0);if(start.allDay&&minutes%1440)throw Error('Длительность события «весь день» должна быть целым числом дней.');end=start.allDay?{...start,day:calDayAdd(start.day,minutes/1440)}:{...start,...calZoneParts(start.instant+minutes*60000,start.timeZone),instant:start.instant+minutes*60000};}
 else end=start.allDay?{...start,day:calDayAdd(start.day,1)}:{...start};
 const localEnd=start.allDay?{day:calDayAdd(end.day,-1),time:'00:00'}:calZoneParts(end.instant,start.timeZone);
 const event={id:uid(),title:icsUnescape(icsProperty(node,'SUMMARY')?.value||'Без названия'),body:icsUnescape(icsProperty(node,'DESCRIPTION')?.value||''),location:icsUnescape(icsProperty(node,'LOCATION')?.value||''),day:start.day,time:start.time,endDay:localEnd.day,endTime:localEnd.time,allDay:start.allDay,timeZone:start.timeZone,links:[],icalUid:icsUnescape(externalUid),participants:[],attendees:[],reminders:[],exceptions:[],recurrence:null,calendarRevision:0,icalSequence:Number(icsProperty(node,'SEQUENCE')?.value||0)};
 for(const prop of node.props.filter(p=>p.name==='ATTENDEE')){const id=prop.value.startsWith('urn:uuid:')?prop.value.slice(9):'';if(people.some(p=>p.id===id))event.participants.push(id);else event.attendees.push(prop.value);}
 event.participants=[...new Set(event.participants)];event.attendees=[...new Set(event.attendees)];
 for(const alarm of node.children.filter(n=>n.name==='VALARM')){const trigger=icsProperty(alarm,'TRIGGER'),m=trigger?.value.match(/^-P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/);if(icsProperty(alarm,'ACTION')?.value!=='DISPLAY'||!m||trigger.params.RELATED&&trigger.params.RELATED!=='START'){notes.push('Неподдержанное напоминание пропущено.');continue;}const offset=Number(m[1]||0)*1440+Number(m[2]||0)*60+Number(m[3]||0);if(offset>43200){notes.push('Напоминание больше 30 дней пропущено.');continue;}event.reminders.push(offset);}
 event.reminders=[...new Set(event.reminders)];
 if(!Number.isSafeInteger(event.icalSequence)||event.icalSequence<0)throw Error('Некорректная версия SEQUENCE.');
 const rule=icsProperty(node,'RRULE');if(rule)event.recurrence=parseIcsRule(rule.value,start);
 for(const prop of node.props.filter(p=>p.name==='EXDATE'))for(const value of prop.value.split(',')){const date=icsDateValue({...prop,value},start.timeZone),local=date.allDay?date:calZoneParts(date.instant,start.timeZone);const key=start.allDay?local.day:local.day+'T'+local.time;if(!event.exceptions.some(e=>e.key===key))event.exceptions.push({key,cancelled:true});}
 if(!icsProperty(node,'DTSTART').params.TZID&&!icsProperty(node,'DTSTART').value.endsWith('Z')&&!start.allDay)notes.push('Время без TZID интерпретировано в выбранном часовом поясе.');
 return normalizeCalendarEvent(event,start.timeZone);
}
function planCalendarIcs(model,text,folderId,zone){
 const tree=parseIcsTree(text),nodes=tree.children.filter(n=>n.name==='VEVENT'),groups=new Map(),rows=[];if(nodes.length>2000)throw Error('В одном файле поддерживается до 2000 событий.');
 for(const n of nodes){const key=icsProperty(n,'UID')?.value||'missing-'+rows.length+'-'+groups.size;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(n);}
 for(const group of groups.values()){
  const notes=[],masterNodes=group.filter(n=>!icsProperty(n,'RECURRENCE-ID')).sort((a,b)=>Number(icsProperty(b,'SEQUENCE')?.value||0)-Number(icsProperty(a,'SEQUENCE')?.value||0)),master=masterNodes[0];
  try{
   if(!master)throw Error('Нет основного события для RECURRENCE-ID.');if(icsProperty(master,'STATUS')?.value==='CANCELLED')throw Error('Отменённая серия пропущена.');if(masterNodes.length>1)notes.push('Повторяющийся UID: выбрана старшая версия SEQUENCE.');
   const event=parseIcsEvent(master,zone,model.people,notes);event.folder=folderId;
   for(const node of group.filter(n=>icsProperty(n,'RECURRENCE-ID'))){const date=icsDateValue(icsProperty(node,'RECURRENCE-ID'),event.timeZone),local=date.allDay?date:calZoneParts(date.instant,event.timeZone),key=event.allDay?local.day:local.day+'T'+local.time;let ex;
    if(icsProperty(node,'STATUS')?.value==='CANCELLED')ex={key,cancelled:true};else{const changed=parseIcsEvent(node,event.timeZone,model.people,notes);if(changed.allDay!==event.allDay)throw Error('Вхождение меняет тип даты серии.');if(changed.timeZone!==event.timeZone&&!changed.allDay){const a=calZoneParts(Date.parse(changed.startAt),event.timeZone),b=calZoneParts(Date.parse(changed.endAt),event.timeZone);Object.assign(changed,{day:a.day,time:a.time,endDay:b.day,endTime:b.time});}if(node.children.some(n=>n.name==='VALARM')&&JSON.stringify(changed.reminders)!==JSON.stringify(event.reminders))notes.push('Напоминания отдельного вхождения заменяются напоминаниями серии.');ex={key,cancelled:false,override:{day:changed.day,time:changed.time,endDay:changed.endDay,endTime:changed.endTime,title:icsProperty(node,'SUMMARY')?changed.title:event.title,body:icsProperty(node,'DESCRIPTION')?changed.body:event.body,location:icsProperty(node,'LOCATION')?changed.location:event.location}};}
    event.exceptions=event.exceptions.filter(e=>e.key!==key);event.exceptions.push(ex);
   }
   if(!validCalendarEvent(event))throw Error('Некорректные исключения серии.');
   const matches=model.events.filter(e=>(e.icalUid||e.id+'@dreamteam.local')===event.icalUid);if(matches.length>1)throw Error('В пространстве несколько событий с таким UID.');const old=matches[0];
   rows.push({event,notes,existingId:old?.id||'',expectedRevision:old?.calendarRevision||0,expectedLife:old?.lifecycleRev||0,blocked:Boolean(old&&!isActive(old))});
  }catch(error){rows.push({error:error.message,title:icsUnescape(master&&icsProperty(master,'SUMMARY')?.value||'Событие без названия')});}
 }
 if(!nodes.length)throw Error('В файле нет событий VEVENT.');return rows;
}
function applyCalendarIcs(model,rows,selected,mode='skip'){
 let created=0,updated=0,skipped=0;
 for(const index of selected){const row=rows[index];if(!row?.event||row.blocked){skipped++;continue;}const existing=model.events.find(e=>(e.icalUid||e.id+'@dreamteam.local')===row.event.icalUid);
  if(existing){if(mode!=='update'){skipped++;continue;}if(existing.id!==row.existingId||(existing.calendarRevision||0)!==row.expectedRevision||(existing.lifecycleRev||0)!==row.expectedLife)throw Error('Событие изменилось после предпросмотра. Повторите импорт.');commitCalendarEvent(model,{...existing,...row.event,id:existing.id,folder:existing.folder,links:existing.links},row.expectedRevision);updated++;}
  else{commitCalendarEvent(model,row.event,null);created++;}
 }
 return {created,updated,skipped};
}
