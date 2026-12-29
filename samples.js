'use strict';

const fileSamples = [
  {
    name: 'bug-report.md', title: 'Отчёт об ошибке', mime: 'text/markdown',
    content: [
      '# Ворота остаются закрыты после ремонта',
      '', '## Условия', 'Сборка 0.4.2, ночная волна, ворота разрушены.',
      '', '## Шаги', '1. Завершить волну.', '2. Нажать «Восстановить базу».', '3. Подойти к воротам.',
      '', '## Ожидаемый результат', 'Ворота открываются для игрока.',
      '', '## Фактический результат', 'Модель восстановилась, проход остался заблокирован.',
      '', '## Повторяемость', '2 раза из 3.', ''
    ].join('\n')
  },
  {
    name: 'playtest.csv', title: 'Журнал плейтеста', mime: 'text/csv',
    content: '\uFEFFСборка;Сценарий;Наблюдение;Результат\r\n0.4.2;Вход на базу;После ремонта проход закрыт;Требует исправления\r\n0.4.2;Экран наград;Награда выдана один раз;Пройдено\r\n'
  },
  {
    name: 'task-brief.json', title: 'Постановка задачи', mime: 'application/json',
    content: JSON.stringify({
      название: 'Исправить проход после ремонта ворот',
      исполнитель: '', оценка_в_часах: 2,
      критерии_готовности: ['После ремонта игрок проходит через ворота', 'Следующая волна запускается']
    }, null, 2) + '\n'
  }
];

function chooseFileSample() {
  const rows = fileSamples.map(sample =>
    `<button type="button" class="result" data-act="fill-sample" ${did(sample.name)}>
      ${icon('file',18)}<span><b>${e(sample.title)}</b><small>${e(sample.name)}</small></span>${icon('chevron',14)}</button>`
  ).join('');
  modal('samples','Образцы файлов',rows);
}

function editableFormat(name) {
  return /\.(md|csv|json)$/i.exec(name)?.[1].toLowerCase();
}

function sampleEditor(sample, file) {
  let content, source = '';
  const format = editableFormat(file?.title || sample.name);
  if (file) {
    source = file.base64;
    const bytes = Uint8Array.from(atob(source), char => char.charCodeAt(0));
    try { content = new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
    catch { notify('Редактор поддерживает файлы в UTF-8.'); return; }
  } else {
    content = sample.content.replace(/^\uFEFF/, '');
  }
  const title = file?.title || sample.name;
  modal('sample-editor',file ? 'Редактировать содержимое' : sample.title,
    `<form id="sample-editor" ${did(file?.id || '')}>
       ${input('filename','Имя файла',title,'text',true)}
       <label>Содержимое<textarea name="content" rows="13" spellcheck="false" required>${e(content)}</textarea></label>
       <div class="form-actions"><button class="btn" type="submit">Сохранить</button><button class="btn primary" type="submit" value="download">Сохранить и скачать</button></div>
     </form>`,true);
  // Keep the unmodified bytes for conflict detection across browser tabs.
  const form = document.querySelector('#sample-editor');
  form.originalSource = source;
  form.originalName = title;
  form.originalFormat = format;
  form.folderId = folder.id;
  form.fileExpected = file ? fileEditToken(file) : null;
}

async function saveSample(form, download) {if(download&&!accessExport(project?.id))return;
  const name = form.elements.filename.value.trim();
  const format = form.originalFormat;
  if (!name || editableFormat(name) !== format || /[\\/:*?"<>|]/.test(name)) {
    notify('Укажите имя файла с расширением .' + format); return;
  }
  let text = form.elements.content.value;
  if (format === 'json') {
    try { JSON.parse(text); } catch { notify('Проверьте синтаксис JSON перед сохранением.'); return; }
  }
  if (format === 'csv') text = '\uFEFF' + text.replace(/^\uFEFF/,'').replace(/\r?\n/g,'\r\n');
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > 1500000) { notify('Лимит файла — 1,5 МБ.'); return; }
  const mime = fileSamples.find(s => editableFormat(s.name) === format).mime;
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i,i+8192));
  const id = form.dataset.id || uid();
  const ok = await alter(data => {
    const current = data.files.find(f => f.id === id);
    if(current){requireActive(current);if(current.folder!==form.folderId)throw Error('Файл перемещён. Откройте редактор заново.');}
    if (form.dataset.id && (!current || current.base64 !== form.originalSource || current.title !== form.originalName)) {
      throw Error('Файл изменился в другой вкладке. Скопируйте свои правки и откройте актуальную версию.');
    }
    const payload={title:name,mime,size:bytes.length,base64:btoa(binary)};
    if(current)commitFileVersion(data,id,payload,form.fileExpected,currentUser,'Редактирование содержимого');
    else data.files.push({id,folder:form.folderId,links:[],...payload,fileRevision:1,versionId:uid(),versionAt:Date.now(),versionOwner:currentUser,versionReason:'Создание файла',versions:[]});
  });
  if (!ok) return;
  if (download) {
    const url = URL.createObjectURL(new Blob([bytes],{type:mime}));
    const link = document.createElement('a');
    link.href=url; link.download=name; link.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  closeDialog();
  openObject(id);
}
