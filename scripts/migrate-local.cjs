
'use strict';
// Local one-time migration. Only serve the specified file and required client modules.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),prefix='/'+crypto.randomBytes(24).toString('hex')+'/';
const modules=['model.js','calendar-model.js','file-model.js','chat-model.js','document-history.js','board-model.js','fields.js','workspace.js','import-model.js','vendor/supabase-auth-2.121.0.min.js','cloud.js'];
const page=`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>DreamTeam · Перенос в Supabase</title>
<style>body{background:#121714;color:#e3ebe5;font:16px/1.5 system-ui;max-width:560px;margin:6vh auto;padding:24px}strong,small{color:#c3ef88}h1{font-size:28px}form{background:#1b221e;border:1px solid #374238;border-radius:16px;padding:24px}input,button{box-sizing:border-box;font:inherit;width:100%;margin:6px 0 16px;padding:10px;border:1px solid #526352;background:#121714;color:inherit;border-radius:8px}button{background:#c3ef88;color:#111;font-weight:600;cursor:pointer}button:disabled{opacity:.5}#status{white-space:pre-wrap}label{display:block}</style>
<small>DreamTeam · Supabase</small><h1>Первый перенос в облако</h1>
<strong id="summary"></strong>
<p>Копия будет записана в личное пространство аккаунта. Если в нём уже есть данные, перенос остановится без замены.</p>
<form id="login"><label>Почта аккаунта DreamTeam<input name="email" type="email" autocomplete="username" required></label>
<label>Пароль аккаунта DreamTeam<input name="password" type="password" autocomplete="current-password" required></label>
<button disabled>Войти и перенести проекты</button>Вход напрямую через Supabase Auth. Пароль базы данных не нужен.</form><p id="status" role="status">Проверяем файл…</p>
${modules.map(x=>`<script src="${x}"></script>`).join('')}<script src="migrate.js"></script></html>`;
async function migrate(){
 const form=document.querySelector('#login'),button=form.querySelector('button'),show=text=>document.querySelector('#status').textContent=text;
 try{
  const payload=await (await fetch('workspace.json')).json(),model=unpackWorkspace(payload);
  if(!validModel(model))throw Error('Неверное пространство');
  document.querySelector('#summary').textContent=model.projects.map(x=>x.title).join(' + ')+` · задач ${model.tasks.length} · документов ${model.documents.length}`;
  show('Готово к переносу.');button.disabled=false;
  form.onsubmit=async ev=>{
   ev.preventDefault();if(button.disabled)return;button.disabled=true;
   show('Вход…');
   let auth;
   try{
    auth=cloudAuth=new DreamTeamAuth.AuthClient({url:cloudUrl+'/auth/v1',headers:{apikey:cloudPublicKey},persistSession:false,autoRefreshToken:false,detectSessionInUrl:false});
    const {data,error}=await auth.signInWithPassword({email:form.elements.email.value.trim(),password:form.elements.password.value});
    form.elements.password.value='';
    if(error)throw error;
    const rpc=(action,args)=>cloudRpc(data.user.id,action,args),head=await rpc('head');
    if(!head.revision)await cloudUpload(payload,head,rpc,show);
    const latest=await rpc('head');
    if(!latest.revision)throw Error('Облако не подтвердило запись.');
    const saved=await cloudRead(latest,rpc,show);
    if(JSON.stringify(saved)!==JSON.stringify(model))throw Error('Облачная копия отличается. Дальнейшая запись остановлена. Версия '+latest.revision);
    show('Готово. Версия '+latest.revision+' прочитана из Supabase и совпадает с локальным пространством. Можно закрыть вкладку.');
    form.hidden=true;
    await fetch('verified',{method:'POST'});
   }catch(error){show(cloudMessage(error));button.disabled=false;}
   finally{form.elements.password.value='';if(auth)await auth.signOut({scope:'local'}).catch(()=>{});}
  };
 }catch(error){show(error.message);}
}
const files=new Map([['',['text/html',page]],['migrate.js',['text/javascript',`(${migrate})();`]],['workspace.json',['application/json',fs.readFileSync(process.argv[2])]]]);
for(const name of modules)files.set(name,['text/javascript',fs.readFileSync(path.join(root,name))]);
const server=http.createServer((req,res)=>{
 if(req.headers.host!==`127.0.0.1:${server.address().port}`||!req.url.startsWith(prefix)){res.writeHead(404).end();return;}
 const key=req.url.slice(prefix.length);
 if(key==='verified'&&req.method==='POST'){res.writeHead(204).end();console.log('Verified');server.close();return;}
 if(!files.has(key)||req.method!=='GET'){res.writeHead(404).end();return;}
 const [type,body]=files.get(key);
 res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self' https://gogejfxslylqtwqrzzqs.supabase.co; frame-ancestors 'none'; form-action 'none'; base-uri 'none'"}).end(body);
});
server.listen(0,'127.0.0.1',()=>console.log(`http://127.0.0.1:${server.address().port}${prefix}`));
setTimeout(()=>server.close(),3600000).unref();

