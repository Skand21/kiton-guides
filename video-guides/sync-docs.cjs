const fs=require('node:fs');const path=require('node:path');const r=require('./registry.json');
const lines=['# Сценарии ученических видеогайдов','',`Frontend: \`${r.source_commit}\`. Дата демо: \`${r.demo_time}\`.`,
'','Роль: ученик. Каждый action ниже реализован в flows.cjs с точными доступными именами контролов и проверками промежуточных состояний. record.cjs прекращает конкретную запись при несовпадении UI, неизвестном API, неверном тексте озвучки или изменении релиза.','',r.authorization_boundary,''];
for(const s of r.scenarios){
 lines.push(`## ${s.id}: ${s.title}`,'',`Цель: ${s.goal}`,`Устройства: ${s.devices.join(', ')}. Начальное состояние: \`${s.initial}\`.`,s.applies,'','Шаги и дословный текст подписей/озвучки:','');
 if(s.start_path)lines.splice(lines.length-2,0,`Стартовая страница: \`${s.start_path}\`. ${s.prepare_first_step?'Начальная навигация проверяется в raw pre-roll; первая озвучка и выдаваемый MP4 начинаются на готовом экране. Остальные действия записываются целиком.':''}`,'');
 s.steps.forEach(([key,caption],i)=>lines.push(`${i+1}. \`${key}\`: ${caption}`));
 lines.push('','Ожидаемый результат:','',...s.expected_final.map(x=>'- '+x),'',`Файлы: ${s.outputs.join(', ')}. Ссылки на проверенные версии находятся в outputs/mp4-index.json.`,'');
}
lines.push('## Изменения логики','', 'При новом frontend-релизе сначала остановить перезапись, сверить исходник и осознанно обновить registry/fixtures/actions. Если изменилась только backend-логика, отдельно сверить API-контракт и правила статусов: совпадение frontend commit не доказывает актуальность fixtures. Не отключать защиту неизвестных запросов и не выдавать демо за живой OAuth.');
fs.writeFileSync(path.join(__dirname,'SCENARIOS.md'),lines.join('\n')+'\n','utf8');
const qa=['# QA inventory','',`Источник: ${r.source_commit}. ${r.scenarios.length} сценариев, ${r.scenarios.reduce((n,s)=>n+s.devices.length,0)} вариантов.`,'',
'Для каждого варианта: обязательные assertions действий; обозначение публичного входа или демо; читаемые подписи; отсутствие личных данных/секретов; кодек H.264/yuv420p и AAC при озвучке; SRT/VTT; соответствие текста озвучки подписи; SHA-256; локальное воспроизведение и seek; просмотр начала/середины/конца.','',
'Дополнительно: настоящий переход в новую вкладку собственного образца созвона; кадр воспроизведения собственного видео; сохранение attachment ID при дополнении; неверная сеть и Retry; checked-работа без самостоятельной пересдачи; возврат как отдельное демо-состояние.','',
'Off-happy paths: SG14 намеренная fixture-ошибка HTTP 500; SG07 запрет checked-пересдачи; неизвестный API и смена релиза останавливают запись.',''];
for(const s of r.scenarios)qa.push(`- ${s.id} (${s.devices.join(', ')}): ${s.expected_final.join(' ')}`);
fs.writeFileSync(path.join(__dirname,'QA_INVENTORY.md'),qa.join('\n')+'\n','utf8');
console.log('Registry documentation and QA inventory synchronized.');
