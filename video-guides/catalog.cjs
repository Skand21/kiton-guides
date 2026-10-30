const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const registry = require('./registry.json');
const args=process.argv.slice(2); const root=path.resolve(args[args.indexOf('--out')+1]||'');
if(!args.includes('--out'))throw new Error('Use --out OUTPUT_DIRECTORY after native playback and visual review');
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rel=file=>path.relative(root,file).replaceAll('\\','/');
const href=(file,label)=>`<a href="${esc(rel(file))}">${esc(label)}</a>`;
const selected=new Map();
const attempts=[];
for(const runName of fs.readdirSync(path.join(root,'runs')).sort()){
  const run=path.join(root,'runs',runName);
  if(!fs.statSync(run).isDirectory())continue;
  const resultPath=path.join(run,'results.json');
  if(fs.existsSync(resultPath))for(const item of JSON.parse(fs.readFileSync(resultPath,'utf8')))
    attempts.push({run:runName,key:item.key,status:item.status,eligible:item.eligible!==false,qualityReason:item.qualityReason||null,error:item.error||null,evidence:rel(path.join(run,item.key,'failure.png'))});
  for(const qaName of fs.readdirSync(run).filter(n=>n.startsWith('qa-'))){
    const file=path.join(run,qaName,'verification.json');if(!fs.existsSync(file))continue;
    const qa=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
    for(const item of qa){
      if(!String(item.visualReview).startsWith('passed')||item.nativeBrowserPlayback!=='passed')continue;
      const recorded=JSON.parse(fs.readFileSync(path.join(run,item.key+'.json'),'utf8'));
      if(recorded.eligible===false)continue;
      const retained = item.sourceCommit !== registry.source_commit;
      const review = retained && registry.retained_recordings?.find(r => r.key === item.key && r.source_commit === item.sourceCommit && r.sha256 === item.sha256
        && r.reviewed_against === registry.source_commit && r.status === 'applicable' && r.evidence && fs.existsSync(path.resolve(root, r.evidence)));
      // Mixed versions are accepted only by an explicit per-file review. Old
      // affected clips remain history and cannot silently become current.
      if (retained && !review) continue;
      if (retained) {
        const replay = JSON.parse(fs.readFileSync(path.resolve(root, review.evidence), 'utf8'));
        if (!Array.isArray(replay) || !replay.some(r => r.key === item.key && r.sourceCommit === registry.source_commit && r.status === 'preflight-passed')) {
          throw new Error('Retained clip lacks a successful current-release replay: '+item.key);
        }
      }
      const digest=crypto.createHash('sha256').update(fs.readFileSync(item.file)).digest('hex');
      if(digest!==item.sha256)throw new Error('Verified file changed: '+item.file);
      selected.set(item.key,{...item,qaFile:file,retainedReview:review || null});
    }
  }
}
const keys=registry.scenarios.flatMap(s=>s.devices.map(d=>s.id+'-'+d));
const missing=keys.filter(key=>!selected.has(key));
if(missing.length)throw new Error('Not verified: '+missing.join(', '));
const clips=keys.map(key=>selected.get(key));
const refreshed=clips.filter(c=>c.sourceCommit===registry.source_commit);
const retained=clips.filter(c=>c.sourceCommit!==registry.source_commit);
for (const key of registry.refresh_required || []) if (!refreshed.some(c => c.key === key)) throw new Error('Required new recording missing: '+key);
const narrationAudit=[];
for(const clip of clips){
 const result=JSON.parse(fs.readFileSync(path.join(path.dirname(clip.file),clip.key+'.json'),'utf8'));
 const spec=registry.scenarios.find(s=>s.id===result.id);
 if(JSON.stringify(spec.steps)!==JSON.stringify(result.steps.map(s=>[s.id,s.caption])))throw new Error('Clip does not match current registry steps: '+clip.key);
 const narration=JSON.parse(fs.readFileSync(path.join(path.dirname(clip.file),'narration-input.json'),'utf8'));
 for(const step of result.steps.filter(step=>step.audio)){
  const spoken=narration.find(item=>path.resolve(item.path)===path.resolve(step.audio));
  if(spoken?.text!==step.caption)throw new Error('Narration/caption mismatch in '+clip.key+' '+step.id);
 }
 narrationAudit.push({key:clip.key,matched:true,spokenSteps:result.steps.filter(step=>step.audio).length});
}
fs.writeFileSync(path.join(root,'narration-audit.json'),JSON.stringify(narrationAudit,null,2));
const allAudio=clips.every(c=>c.audioCodec==='aac');
const audioDescription=allAudio?'Есть русская локальная озвучка, встроенные подписи, SRT/VTT и заметный курсор.':'Есть русские встроенные подписи, SRT/VTT и заметный курсор; часть роликов без озвучки.';
const seconds=clips.reduce((sum,c)=>sum+c.duration,0);
const format=s=>{const total=Math.round(s);return `${Math.floor(total/60)}:${String(total%60).padStart(2,'0')}`;};
const sourceCommit=execFileSync('git',['-C',path.dirname(__dirname),'rev-parse','HEAD'],{encoding:'utf8',windowsHide:true}).trim();
fs.writeFileSync(path.join(root,'mp4-index.json'),JSON.stringify({sourceRelease:registry.source_commit,guideSourceCommit:sourceCommit,
  refreshedClips:refreshed.length,retainedApplicableClips:retained.length,totalClips:clips.length,totalSeconds:seconds,clips:clips.map(c=>({...c,file:rel(c.file),qaFile:rel(c.qaFile),contactSheet:rel(c.contactSheet)}))},null,2));
fs.writeFileSync(path.join(root,'attempts.json'),JSON.stringify(attempts,null,2));
fs.copyFileSync(path.join(__dirname,'issues.json'),path.join(root,'issues.json'));
fs.mkdirSync(path.join(root,'logs'),{recursive:true});
for(const name of fs.readdirSync(path.dirname(root)).filter(n=>n.startsWith('student-video-guides-20261030-')&&n.endsWith('.log')))
  fs.copyFileSync(path.join(path.dirname(root),name),path.join(root,'logs',name));
const template=fs.readFileSync('C:/Users/Artem/.codex/report-templates/concise-report.html','utf8');
const css=template.match(/<style>([\s\S]*?)<\/style>/)[1]+'\nvideo{display:block;width:100%;max-height:640px;margin:14px 0;background:#000}';
const wrap=(title,body)=>`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${css}</style></head><body><main>${body}</main></body></html>`;
const sourceLink=name=>href(path.join(__dirname,name),name);
const issues=require('./issues.json').issues;
const preview=selected.get('SG01-desktop');
const list=registry.scenarios.map(s=>{
  const files=s.devices.map(d=>{const clip=selected.get(s.id+'-'+d);return href(clip.file,`${d==='mobile'?'Телефон':'Ноутбук'} (${format(clip.duration)})`);}).join(' · ');
  return `<li><strong>${esc(s.title)}</strong><br>${files}</li>`;
}).join('\n');
const indexBody=`<h1>Видеогайды ученика КИТОН</h1><p>17 готовых роликов, 14 сценариев. Общая длительность ${format(seconds)}. ${audioDescription}</p>
<p>Вход показан на настоящей публичной странице. В защищённой части данные демонстрационные и API полностью подменён. Авторизация, реальные регистрации, сдачи, оценки, платежи и сообщения не выполнялись. «Телефон» означает эмуляцию ширины в Chromium.</p>
<p><a href="report.html">Краткий отчёт и ограничения</a> · <a href="mp4-index.json">Индекс MP4 и контрольные суммы</a></p>
<p>${refreshed.length} ролика перезаписаны после исправлений UI. ${retained.length} прежних версий проверены на применимость и сохранены. Версия записи указана у каждого файла; это смешанный каталог.</p>
${registry.scenarios.map(s=>s.devices.map(d=>{const c=selected.get(s.id+'-'+d);return `<details${s.id==='SG01'&&d==='desktop'?' open':''}><summary>${esc(s.id)} · ${esc(s.title)} · ${d==='mobile'?'Телефон':'Ноутбук'} · ${format(c.duration)}</summary><p>${esc(s.goal)} ${esc(s.applies)}</p><p><small>Версия записи: ${esc(c.sourceCommit.slice(0,7))}. ${c.retainedReview?'Прежний ролик, применимость проверена.':'Перезаписан на исправленном релизе.'}</small></p><video controls preload="none" playsinline src="${esc(rel(c.file))}"></video><p>${href(c.file,'Открыть MP4')} · ${href(c.file.replace(/\.mp4$/,'.srt'),'SRT')} · ${href(c.file.replace(/\.mp4$/,'.vtt'),'VTT')}</p></details>`;}).join('')).join('\n')}`;
fs.writeFileSync(path.join(root,'mp4-index.html'),wrap('КИТОН: все ученические MP4',indexBody));
const reportBody=`<h1>Ученические видеогайды готовы</h1>
<p><strong>Записаны и проверены 17 MP4 по 14 сохранённым сценариям.</strong> ${audioDescription} Отдельные мобильные ролики показывают вход, меню, сдачу и расписание. Общая длительность ${format(seconds)}.</p>
<p>После исправления трёх проблем интерфейса перезаписаны ${refreshed.length} ролика. ${retained.length} прежних роликов сохранены с исходным коммитом после проверки применимости. Вход снят на настоящем публичном сайте. Защищённый кабинет явно обозначен как демонстрационный: используются опубликованные версии интерфейса с полностью подменённым API. Настоящие ученики, решения, пароли, коды входа и финансовые строки не использовались.</p>
<p><strong>Границы:</strong> это проверка воспроизводимого интерфейса, а не живого OAuth, доставки файлов, уведомлений или созвона. Мобильные варианты сняты в эмуляции. Учебные PDF и видео созданы для демонстрации; исходная проблема неизвестного учебного видео не исследовалась. Видео наружу не опубликованы. UI-исправления опубликованы отдельно: <a href="../student-video-guides-ui-fixes-20261030/report.html">отчёт релиза</a>.</p>
<p><a href="mp4-index.html">Открыть весь набор с видеоплеерами</a> · <a href="mp4-index.json">Индекс MP4</a></p>
<h2>Первый ролик: вход на сайт</h2><video controls preload="metadata" playsinline src="${esc(rel(preview.file))}"></video>
<p>${href(preview.file,'Открыть первый MP4')} · В роликах для ноутбука при необходимости разверните видео на весь экран.</p>
<h2>Оглавление</h2><ol>${list}</ol>
<details><summary>Что проверено и что не записывалось</summary>
<p>Для каждого MP4 проверены разрешение, H.264/yuv420p, AAC при наличии озвучки, длительность, наличие SRT/VTT и SHA-256. Каждый файл проигран локально в Chromium с переходами к середине и концу; начало, середина и конец просмотрены на кадрах. Проверены читаемость подписей, конечный результат, обозначение демо и отсутствие секретов. Все выбранные 17 вариантов записаны; пропущенных вариантов в реестре нет.</p>
<p>Во время действий проверяются точный ID задания, состояние формы, текст/файл/время сдачи, сохранение прежнего вложения, блокировка checked-работы, воспроизведение собственного видео, настоящая новая вкладка образца созвона, профиль, категории уведомлений и восстановление после намеренной fixture-ошибки. Неизвестные API, изменившийся UI и обрезанные подписи останавливают конкретную запись.</p>
<p>Не записаны ввод пароля/OTP, подтверждение OAuth, реальная регистрация, привязка мессенджеров, создание преподавательских заданий, настоящая проверка/возврат преподавателем и платежи. Возврат показан отдельным явно обозначенным демо-состоянием, а созвон открывает собственный безопасный образец.</p>
<p>${clips.map(c=>href(c.qaFile,c.key+' QA')).join(' · ')}</p>
</details>
<details><summary>Ошибки и ограничения записи</summary>
<p>BUG-001/002/003 исправлены и проверены на опубликованном релизе ${esc(registry.source_commit.slice(0,7))}; исходные воспроизведения сохранены в журнале. При QA отдельно найден прежний конфликт поля загрузки фото (BUG-004) и регрессия редактора профиля; они исправлены в приложении и проверены без recorder. Новые ролики показывают прямое поведение без прежних обходов. Два расхождения старой документации отмечены отдельно, их исправление не входит в релиз.</p>
<p><a href="issues.html">Читаемый журнал</a> · <a href="issues.json">Структурированный журнал</a> · <a href="attempts.json">Все сохранённые попытки</a></p>
</details>
<details><summary>Как перезаписать после изменения интерфейса</summary>
<p>Стабильные ID, начальные состояния, точные шаги, тексты подписей, ожидаемые результаты и устройства сохранены в реестре. Команды для всего набора и одного ролика находятся в README. Перед новым выпуском harness требует совпадения публичного manifest/index с чистым проверенным source; затем проверяет каждый шаг. Новый релиз сначала требует осмысленного пересмотра сценариев.</p>
<p>${sourceLink('registry.json')} · ${sourceLink('SCENARIOS.md')} · ${sourceLink('README.md')} · ${sourceLink('record.cjs')} · ${sourceLink('verify.cjs')} · ${sourceLink('PLAN.md')}</p>
<p>Frontend release: <code>${esc(registry.source_commit)}</code>. Исходники сценариев сохранены в каноническом kiton-guides, ветка <code>docs/student-video-guides-20261030</code>, commit <code>${esc(sourceCommit)}</code>. Публикация документации не выполнялась. Большие видео и исходные попытки остаются в outputs. Отдельная заметка памяти сохраняет назначение сценариев и точные пути.</p>
</details>`;
fs.writeFileSync(path.join(root,'report.html'),wrap('КИТОН: готовые ученические видеогайды',reportBody));
const issueBody=`<h1>Журнал ошибок видеогайдов</h1><p><a href="report.html">Отчёт</a> · <a href="attempts.json">Полные попытки</a>. Дата: 30 октября 2026. Продукт, документация и ограничения производства разделены.</p>`+
issues.map(issue=>`<details open><summary>${esc(issue.id)} · ${esc(issue.type)} · ${esc(issue.severity)}</summary><p><strong>Статус:</strong> ${esc(issue.status||'logged')}</p><p>${esc(issue.actual)}</p><p><strong>Ожидалось:</strong> ${esc(issue.expected||'')}</p><p><strong>Воспроизведение:</strong> ${esc(issue.reproduce||'')}</p><p><strong>Влияние:</strong> ${esc(issue.impact||'')}</p><p><strong>Результат:</strong> ${esc(issue.handling||'')}</p><p><small>${esc(issue.environment||'')}<br>${esc(issue.evidence||'')}</small></p><p>${(issue.evidence_links||[]).map(v=>`<a href="${esc(v.href)}">${esc(v.label)}</a>`).join(' · ')}</p></details>`).join('');
fs.writeFileSync(path.join(root,'issues.html'),wrap('Журнал ошибок ученических видеогайдов',issueBody));
console.log(JSON.stringify({clips:clips.length,seconds,report:path.join(root,'report.html'),index:path.join(root,'mp4-index.html')}));
