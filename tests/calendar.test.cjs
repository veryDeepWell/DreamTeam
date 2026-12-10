'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const c=vm.createContext({structuredClone,URL,TextEncoder,TextDecoder});for(const file of ['model.js','calendar-model.js','file-model.js','chat-model.js','document-history.js','board-model.js','fields.js','workspace.js','calendar-ics.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),c);
function fixture(){const d=c.seed();d.settings={calendarTimeZone:'Europe/Moscow'};d.projects.push({id:'p',title:'Project',description:''});d.folders.push({id:'f',project:'p',title:'Folder',sprint:'Sprint',modules:['calendar']});return d;}
function event(extra={}){return c.normalizeCalendarEvent({id:'event',folder:'f',title:'Планёрка',body:'Обсудить задачи',links:[],day:'2026-03-23',time:'10:00',endDay:'2026-03-23',endTime:'11:00',timeZone:'Europe/Berlin',reminders:[10,30],participants:['self'],...extra});}
const dates=rows=>Array.from(rows,o=>o.key.slice(0,10));
test('weekly local time survives DST while UTC and Moscow display shift correctly',()=>{
 const e=event({recurrence:{freq:'WEEKLY',interval:1,count:3,byDay:['MO']}}),rows=c.expandCalendarEvent(e,'2026-03-20','2026-04-10','Europe/Moscow');assert.deepEqual(dates(rows),['2026-03-23','2026-03-30','2026-04-06']);assert.deepEqual(Array.from(rows,r=>r.displayTime),['12:00','11:00','11:00']);assert.deepEqual(Array.from(rows,r=>new Date(r.startAt).toISOString()),['2026-03-23T09:00:00.000Z','2026-03-30T08:00:00.000Z','2026-04-06T08:00:00.000Z']);assert.ok(rows.every(o=>o.endAt-o.startAt===3600000));
});
test('calendar dates remain fixed in every display zone and all-day ends are inclusive internally',()=>{
 const e=event({allDay:true,day:'2026-03-28',endDay:'2026-03-30'});for(const zone of ['UTC','Asia/Tokyo','America/Los_Angeles']){const rows=c.expandCalendarEvent(e,'2026-03-27','2026-04-02',zone);assert.equal(rows[0].displayStart,'2026-03-28');assert.equal(rows[0].displayEnd,'2026-03-30');}
 const text=c.exportCalendarIcs([e],fixture());assert.ok(text.includes('DTSTART;VALUE=DATE:20260328'));assert.ok(text.includes('DTEND;VALUE=DATE:20260331'));
});
test('nonexistent local starts are rejected, invalid recurrence times skipped, ambiguous times use first occurrence',()=>{
 assert.throws(()=>c.calWallToUtc('2026-03-29','02:30','Europe/Berlin'));assert.equal(new Date(c.calWallToUtc('2026-10-25','02:30','Europe/Berlin')).toISOString(),'2026-10-25T00:30:00.000Z');
 const e=event({day:'2026-03-28',endDay:'2026-03-28',time:'02:30',endTime:'03:30',recurrence:{freq:'DAILY',interval:1,count:3}});assert.deepEqual(dates(c.expandCalendarEvent(e,'2026-03-28','2026-04-02','UTC')),['2026-03-28','2026-03-30','2026-03-31']);
});

test('occurrence endpoints reflect exact duration through DST and midnight stays on the preceding display day',()=>{
 const e=event({day:'2026-03-29',endDay:'2026-03-29',time:'01:30',endTime:'03:30',recurrence:{freq:'DAILY',interval:1,count:2}}),rows=c.expandCalendarEvent(e,'2026-03-29','2026-04-01','Europe/Berlin');
 assert.deepEqual(Array.from(rows,o=>[o.endTime,o.endAt-o.startAt]),[['03:30',3600000],['02:30',3600000]]);
 const midnight=event({timeZone:'UTC',day:'2026-03-30',time:'23:00',endDay:'2026-03-31',endTime:'00:00'}),occurrence=c.expandCalendarEvent(midnight,'2026-03-30','2026-04-01','UTC')[0];assert.equal(occurrence.displayEnd,'2026-03-30');assert.equal(occurrence.endDay,'2026-03-31');assert.equal(c.expandCalendarEvent(midnight,'2026-03-31','2026-04-01','UTC').length,0);
});
test('monthly/yearly patterns skip invalid dates and support last day of the month',()=>{
 const e=event({day:'2026-01-31',endDay:'2026-01-31',recurrence:{freq:'MONTHLY',interval:1,count:3}});assert.deepEqual(dates(c.expandCalendarEvent(e,'2026-01-01','2026-07-01')),['2026-01-31','2026-03-31','2026-05-31']);
 const last=event({day:'2026-01-31',endDay:'2026-01-31',recurrence:{freq:'MONTHLY',interval:1,count:3,byMonthDay:[-1]}});assert.deepEqual(dates(c.expandCalendarEvent(last,'2026-01-01','2026-04-01')),['2026-01-31','2026-02-28','2026-03-31']);
 const leap=event({day:'2024-02-29',endDay:'2024-02-29',recurrence:{freq:'YEARLY',interval:1,count:2}});assert.deepEqual(dates(c.expandCalendarEvent(leap,'2024-01-01','2030-01-01')),['2024-02-29','2028-02-29']);
});
test('cancelled and moved occurrences keep their original keys and can move into another visible month',()=>{
 const e=event({recurrence:{freq:'WEEKLY',interval:1,count:3,byDay:['MO']},exceptions:[{key:'2026-03-30T10:00',cancelled:true},{key:'2026-04-06T10:00',cancelled:false,override:{day:'2026-06-02',time:'13:00',endDay:'2026-06-02',endTime:'14:00',title:'Перенос',body:'',location:'Онлайн'}}]});
 const march=c.expandCalendarEvent(e,'2026-03-20','2026-04-10','Europe/Moscow');assert.equal(march.length,1);const june=c.expandCalendarEvent(e,'2026-06-01','2026-06-04','Europe/Moscow');assert.equal(june.length,1);assert.equal(june[0].key,'2026-04-06T10:00');assert.equal(june[0].displayTime,'14:00');
});
test('ICS round trip preserves UID, DST, exception keys, durations, attendees and alarms',()=>{
 const d=fixture(),e=event({recurrence:{freq:'WEEKLY',interval:1,count:3,byDay:['MO']},exceptions:[{key:'2026-03-30T10:00',cancelled:true},{key:'2026-04-06T10:00',cancelled:false,override:{day:'2026-04-07',time:'13:00',endDay:'2026-04-07',endTime:'14:00',title:'Перенос',body:'Новый текст',location:'Онлайн'}}]});d.events.push(e);
 const source=c.exportCalendarIcs(d.events,d);assert.ok(source.includes('BEGIN:VTIMEZONE'));assert.ok(source.includes('EXDATE;TZID=Europe/Berlin:20260330T100000'));assert.ok(source.includes('RECURRENCE-ID;TZID=Europe/Berlin:20260406T100000'));
 const plan=c.planCalendarIcs(d,source,'f','Europe/Moscow');assert.equal(plan.length,1);assert.equal(plan[0].error,undefined);const restored=plan[0].event;assert.equal(restored.icalUid,e.icalUid);assert.deepEqual(Array.from(restored.reminders),[10,30]);assert.deepEqual(Array.from(restored.participants),['self']);assert.equal(restored.exceptions.length,2);
 const original=c.expandCalendarEvent(e,'2026-03-20','2026-04-10','Europe/Moscow'),again=c.expandCalendarEvent(restored,'2026-03-20','2026-04-10','Europe/Moscow');assert.deepEqual(Array.from(again,o=>[o.key,o.startAt,o.endAt,o.title]),Array.from(original,o=>[o.key,o.startAt,o.endAt,o.title]));
});
test('folding respects UTF-8 bytes and text escaping is lossless',()=>{
 const d=fixture(),e=event({timeZone:'UTC',body:'Строка, точка; обратная \\ и перенос\n'+('🙂 Кириллица '.repeat(30))}),text=c.exportCalendarIcs([e],d);assert.ok(text.split('\r\n').every(line=>new TextEncoder().encode(line).length<=75));const plan=c.planCalendarIcs(d,text,'f','UTC');assert.equal(plan[0].event.body,e.body);
});
test('ICS import preview is read-only, unsupported rules are reported, reimport is idempotent and updates preserve IDs',()=>{
 const d=fixture(),text=c.exportCalendarIcs([event({timeZone:'UTC'})],d),before=JSON.stringify(d),rows=c.planCalendarIcs(d,text,'f','UTC');assert.equal(JSON.stringify(d),before);assert.equal(c.applyCalendarIcs(d,rows,[0]).created,1);const id=d.events[0].id,second=c.planCalendarIcs(d,text,'f','UTC');assert.equal(c.applyCalendarIcs(d,second,[0]).skipped,1);assert.equal(d.events.length,1);assert.equal(c.applyCalendarIcs(d,second,[0],'update').updated,1);assert.equal(d.events[0].id,id);assert.ok(c.validModel(d));
 const unsupported=text.replace('END:VEVENT','RRULE:FREQ=MONTHLY;BYSETPOS=1;BYDAY=MO\r\nEND:VEVENT'),plan=c.planCalendarIcs(d,unsupported,'f','UTC');assert.ok(plan[0].error.includes('BYSETPOS'));
});
test('calendar edits detect conflicts and JSON preserves all recurrence metadata and old events',()=>{
 const d=fixture(),e=event({recurrence:{freq:'DAILY',interval:2,until:'2026-04-10'}});c.commitCalendarEvent(d,e,null);assert.throws(()=>c.commitCalendarEvent(d,{...e,title:'stale'},0));const saved=c.upgradeWorkspace(c.packWorkspace(d));assert.ok(c.validModel(saved));assert.deepEqual(JSON.parse(JSON.stringify(saved.events)),JSON.parse(JSON.stringify(d.events)));
 const old=fixture();old.events.push({id:'legacy',folder:'f',title:'Old',body:'',day:'2026-03-23',time:'10:00',remind:0,links:[]});const migrated=c.upgradeWorkspace(c.packWorkspace(old));assert.equal(migrated.events[0].calendarVersion,1);assert.equal(migrated.events[0].timeZone,'Europe/Moscow');
});
test('invalid intervals, zones, weekdays, reminders and exceptions are rejected',()=>{
 for(const change of [e=>e.endTime='09:00',e=>e.timeZone='Invalid/Zone',e=>e.reminders=[-1],e=>e.recurrence={freq:'HOURLY',interval:1},e=>e.recurrence={freq:'WEEKLY',interval:1,byDay:['TU']},e=>e.exceptions=[{key:'invalid',cancelled:true}]]){const e=event();change(e);assert.equal(c.validCalendarEvent(e),false);}
});
