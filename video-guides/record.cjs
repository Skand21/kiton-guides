const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { createRequire } = require('node:module');
const { stageHtml, pointerScript } = require('./stage.cjs');
const { installDemo } = require('./fixtures.cjs');
const { action } = require('./flows.cjs');
const registry = require('./registry.json');
const argv = process.argv.slice(2);
const arg = name => argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined;
const source = path.resolve(arg('--source') || '');
const output = path.resolve(arg('--out') || '');
const preflight = argv.includes('--preflight');
if (!arg('--source') || !arg('--out') || (!argv.includes('--all') && !arg('--id'))) throw new Error('Use --source, --out and --all or --id SGxx [--device desktop|mobile] [--preflight]');
const req = createRequire(path.join(source, 'package.json'));
const { chromium, expect } = req('@playwright/test');
expect.configure({ timeout: 15_000 });
const runId = new Date().toISOString().replace(/[:.]/g, '-') + (preflight ? '-preflight' : '-record') + '-' + crypto.randomBytes(2).toString('hex');
const runDir = path.join(output, 'runs', runId);
fs.mkdirSync(runDir, { recursive: true });
const write = (name, data) => fs.writeFileSync(path.join(runDir, name), typeof data === 'string' ? data : JSON.stringify(data, null, 2), 'utf8');
const exec = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', windowsHide: true, maxBuffer: 8 * 1024 * 1024, ...opts });
const probe = file => JSON.parse(exec('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file]));
const duration = file => Number(probe(file).format.duration);
const esc = value => String(value).replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
const chosen = registry.scenarios.filter(s => argv.includes('--all') || (arg('--id') || '').split(',').includes(s.id)).flatMap(s =>
  s.devices.filter(d => !arg('--device') || d === arg('--device')).map(d => ({ scenario: s, device: d })))
  .filter(x => !(arg('--exclude') || '').split(',').includes(x.scenario.id+'-'+x.device));
if (!chosen.length) throw new Error('No matching registered scenario/device');
const errors = [];
const results = [];
write('plan.json', { runId, mode: preflight ? 'preflight' : 'record', source, registry: path.join(__dirname, 'registry.json'), chosen: chosen.map(x => `${x.scenario.id}-${x.device}`) });
const recordIssue = value => { const row = { time: new Date().toISOString(), ...value }; errors.push(row); fs.appendFileSync(path.join(runDir, 'issues.jsonl'), JSON.stringify(row) + '\n', 'utf8'); };

async function verifyRelease() {
  const response = await fetch(registry.site + '/release-manifest.json?guide=' + Date.now(), { cache: 'no-store' });
  if (!response.ok) throw new Error('Current release manifest unavailable');
  const manifest = await response.json();
  const head = exec('git', ['-C', source, 'rev-parse', 'HEAD']).trim();
  const tree = exec('git', ['-C', source, 'rev-parse', 'HEAD^{tree}']).trim();
  const status = exec('git', ['-C', source, 'status', '--porcelain']).trim();
  if (head !== registry.source_commit || manifest.commit !== head || manifest.source_tree !== tree || status) throw new Error('Release/source drift or dirty source; review registry before rerecording');
  const index = Buffer.from(await (await fetch(registry.site + '/?guide=' + Date.now(), { cache: 'no-store' })).arrayBuffer());
  const digest = crypto.createHash('sha256').update(index).digest('hex');
  if (digest !== registry.source_index_sha256 || manifest.index_sha256 !== digest) throw new Error('Published index drift');
  write('release.json', manifest);
  return manifest;
}

async function prepareSpeech() {
  const dir = path.join(runDir, 'narration'); fs.mkdirSync(dir);
  const items = [...new Map(chosen.flatMap(({ scenario }) => scenario.steps.map(([actionId, text]) => {
    const key=scenario.id+'-'+actionId; return [key, {key,text,path:path.join(dir,key+'.wav')}];
  }))).values()];
  write('narration-input.json', items);
  let available = !preflight && !argv.includes('--silent');
  if (available) {
    try { exec('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'speech.ps1'), '-Manifest', path.join(runDir, 'narration-input.json')]); }
    catch (error) { available = false; recordIssue({ type: 'recording-limitation', severity: 'info', action: 'local-TTS', actual: 'SAPI unavailable; readable captions remain', detail: error.message.slice(0, 300) }); }
  }
  return Object.fromEntries(items.map(item => [item.key, { ...item,
    audio: available && fs.existsSync(item.path) ? item.path : null,
    seconds: available && fs.existsSync(item.path) ? duration(item.path) + 0.8 : Math.max(5, item.text.length / 15) }]));
}

function timeCode(value, separator = ',') {
  const ms = Math.max(0, Math.round(value * 1000));
  return [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60].map(x => String(x).padStart(2, '0')).join(':') + separator + String(ms % 1000).padStart(3, '0');
}

function encode(result, contextData) {
  const { mainRaw, popupRaw, popupCreated, popupStarted, popupEnded, steps } = contextData;
  const start = Math.max(0, steps[0].start - 0.15); const end = steps.at(-1).end;
  const length = end - start;
  const inputs = ['-i', mainRaw]; const filters = [];
  let inputIndex = 1;
  if (popupRaw) {
    inputs.push('-i', popupRaw); inputIndex++;
    const popupOffset = Math.max(0, duration(popupRaw) - (popupEnded-popupStarted));
    filters.push(`[0:v]trim=start=${start}:end=${popupStarted},setpts=PTS-STARTPTS[v0]`,
      `[1:v]trim=start=${popupOffset}:duration=${popupEnded-popupStarted},setpts=PTS-STARTPTS[v1]`,
      `[0:v]trim=start=${popupEnded}:end=${end},setpts=PTS-STARTPTS[v2]`, '[v0][v1][v2]concat=n=3:v=1:a=0[v]');
  } else filters.push(`[0:v]trim=start=${start}:end=${end},setpts=PTS-STARTPTS[v]`);
  const audioLabels = [];
  for (const step of steps.filter(step => step.audio)) {
    inputs.push('-i', step.audio); const label = 'a' + inputIndex;
    filters.push(`[${inputIndex}:a]adelay=${Math.round(Math.max(0,step.start-start)*1000)}:all=1[${label}]`);
    audioLabels.push(`[${label}]`); inputIndex++;
  }
  const audioMap = [];
  if (audioLabels.length) {
    filters.push(audioLabels.join('') + `amix=inputs=${audioLabels.length}:normalize=0,alimiter=limit=0.95,apad,atrim=duration=${length}[a]`);
    audioMap.push('-map', '[a]', '-c:a', 'aac', '-b:a', '96k', '-ac', '1');
  }
  const mp4 = path.join(runDir, result.key + '.mp4');
  exec('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-n', ...inputs, '-filter_complex', filters.join(';'),
    '-map', '[v]', ...audioMap, '-t', String(length), '-r', '25', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4]);
  const srt = steps.map((step, index) => `${index+1}\n${timeCode(step.start-start)} --> ${timeCode(step.end-start)}\n${step.caption}\n`).join('\n');
  const vtt = 'WEBVTT\n\n' + steps.map((step, index) => `${index+1}\n${timeCode(step.start-start,'.')} --> ${timeCode(step.end-start,'.')}\n${step.caption}\n`).join('\n');
  fs.writeFileSync(path.join(runDir, result.key + '.srt'), srt, 'utf8');
  fs.writeFileSync(path.join(runDir, result.key + '.vtt'), vtt, 'utf8');
  return { file: mp4, duration: duration(mp4), metadata: probe(mp4), trimStart: start };
}

async function recordOne(browser, selection, speech) {
  const { scenario, device: deviceName } = selection; const device = registry.devices[deviceName];
  const key = scenario.id + '-' + deviceName;
  console.log((preflight ? 'PREFLIGHT ' : 'RECORD ') + key + ': ' + scenario.title);
  await verifyRelease();
  const localIssues = []; const traffic = [];
  const dir = path.join(runDir, key); fs.mkdirSync(dir);
  const context = await browser.newContext({ viewport: { width: device.width, height: device.height }, timezoneId: 'Europe/Moscow',
    locale: 'ru-RU', serviceWorkers: 'block', reducedMotion: 'reduce',
    ...(preflight ? {} : { recordVideo: { dir, size: { width: device.width, height: device.height } } }) });
  const clocks = new Map(); let started = performance.now();
  context.on('page', page => clocks.set(page, (performance.now()-started)/1000));
  await context.addInitScript(pointerScript);
  await context.addInitScript(() => localStorage.setItem('kiton_theme', 'light'));
  await context.route('**/*', async route => {
    const request = route.request(); const url = new URL(request.url());
    if (url.pathname === '/__student-guide-stage') return route.fulfill({ contentType: 'text/html', body: stageHtml({ device, title: scenario.steps[0][1], publicLogin: scenario.initial === 'public', initialPath: scenario.start_path }) });
    if (url.pathname === '/__guide-meeting' || url.pathname === '/__guide-board') return route.fulfill({ contentType: 'text/html', body:
      `<html lang="ru"><meta charset="utf-8"><style>body{margin:0;font:22px/1.5 Arial;color:#172034;background:white;overflow-wrap:anywhere}main{padding:40px 24px}h1{font-size:${device.width<600?28:36}px;line-height:1.2}#caption{position:fixed;bottom:0;left:0;right:0;min-height:${device.caption_height}px;padding:18px;border-top:2px solid #194dc9;background:white;font-size:${device.width<600?18:22}px}.label{background:#172034;color:white;font-size:13px;padding:6px}</style><div class="label">Собственный демонстрационный образец</div><main><h1>Демонстрационный созвон</h1><p>Это собственный учебный образец, реальный звонок не начат.</p><p>Настоящую ссылку и сервис выбирает преподаватель.</p></main><div id="caption"></div></html>` });
    if (url.pathname === '/__guide-media/lesson.mp4') {
      const data = fs.readFileSync(path.join(output, 'assets', 'lesson.mp4'));
      const range = request.headers().range?.match(/bytes=(\d+)-(\d*)/);
      if (range) { const start = Number(range[1]); const end = Math.min(Number(range[2] || data.length-1), data.length-1);
        return route.fulfill({ status: 206, headers: { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${data.length}` }, body: data.subarray(start,end+1) }); }
      return route.fulfill({ contentType: 'video/mp4', body: data });
    }
    if (url.pathname.startsWith('/api/') && scenario.initial !== 'public') {
      localIssues.push({ type: 'safety-stop', severity: 'stop', method: request.method(), path: url.pathname, actual: 'API reached network guard' });
      return route.abort('blockedbyclient');
    }
    if (!['GET','HEAD','OPTIONS'].includes(request.method())) {
      // Passive third-party CSP telemetry is neither needed nor sent. Do not
      // treat its suppression as a student business-action failure.
      if (request.resourceType() === 'cspreport' || url.pathname.startsWith('/csp/') || url.hostname !== 'kiton.pw') {
        traffic.push({method:request.method(),host:url.hostname,path:url.pathname,disposition:'external-telemetry-suppressed'});
        return route.fulfill({ status:204,body:'' });
      }
      if (scenario.initial === 'public' && url.pathname === '/api/auth/refresh') return route.fulfill({ status: 401, json: { detail: 'No authentication recorded' } });
      localIssues.push({ type: 'safety-stop', severity: 'stop', method: request.method(), path: url.pathname, actual: 'Mutation blocked before network' });
      return route.abort('blockedbyclient');
    }
    return route.continue();
  });
  started = performance.now();
  const page = await context.newPage(); clocks.set(page,0);
  page.setDefaultTimeout(15_000);
  let fixture;
  if (scenario.initial !== 'public') {
    await page.clock.setFixedTime(new Date(registry.demo_time));
    fixture = await installDemo(page, source, path.join(output,'assets'), scenario.initial, localIssues, traffic);
  }
  const steps = [];
  const c = { page, expect: expect.configure({ timeout: 15_000 }), fixture, assets: path.join(output,'assets'), preflight, device: deviceName,
    evidence: (name,data)=>fs.writeFileSync(path.join(dir,name),JSON.stringify(data,null,2),'utf8'),
    elapsed: () => (performance.now()-started)/1000,
    async go(route) { const frame = page.frame({ name: 'kiton-guide-app' });
      if (frame.url() !== registry.site + route) await frame.goto(registry.site + route, { waitUntil: 'domcontentloaded' }); },
    async click(locator) {
      // Ant Design radios use an invisible input inside a visible label.
      // Record a real click on that associated label, not the hidden input.
      if (await locator.evaluate(el=>el.matches('input[type="radio"]'))) locator=locator.locator('..');
      await locator.scrollIntoViewIfNeeded(); await c.expect(locator).toBeVisible(); const box = await locator.boundingBox();
      if (!box) throw new Error('Control has no visible bounding box');
      await page.mouse.move(box.x+box.width/2,box.y+box.height/2,{steps:preflight?1:14});
      await page.waitForTimeout(preflight?10:350); await locator.click();
    }
  };
  const result = { key, id: scenario.id, title: scenario.title, device: deviceName, mode: scenario.initial === 'public' ? 'public-login' : 'intercepted-demo',
    sourceCommit: registry.source_commit, status: 'started', size: { width:device.width, height:device.height }, steps };
  try {
    await page.goto(registry.site + '/__student-guide-stage', { waitUntil: 'domcontentloaded' });
    await c.expect(page.locator('iframe')).toBeVisible();
    await c.expect.poll(() => Boolean(page.frame({ name:'kiton-guide-app' }))).toBe(true);
    await page.frame({ name:'kiton-guide-app' }).waitForLoadState('domcontentloaded');
    const initialFrame = page.frame({ name:'kiton-guide-app' });
    await c.expect(scenario.initial === 'public' ? initialFrame.getByRole('button',{name:'Войти',exact:true}) : initialFrame.locator('.kiton-app-shell')).toBeVisible();
    if (scenario.start_path === '/student/settings') await c.expect(initialFrame.locator('.student-profile-summary')).toBeVisible();
    if (scenario.start_path === '/student/materials?section=todo') await c.expect(initialFrame.getByRole('button', { name: 'Сдать решение', exact: true })).toBeVisible();
    await page.waitForTimeout(preflight ? 50 : 700);
    for (const [stepId, caption] of scenario.steps) {
      console.log('  ' + key + ' / ' + stepId);
      for (const visiblePage of context.pages()) await visiblePage.locator('#caption').evaluate((el,text) => { el.textContent=text; }, caption).catch(() => {});
      const captionFits = await page.locator('#caption').evaluate(el=>el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1);
      if (!captionFits) throw new Error('Recording caption does not fit; adjust caption/device layout before publishing a clip');
      const actionStart = c.elapsed();
      let start = actionStart;
      const voice=speech[scenario.id+'-'+stepId];
      if(!voice||voice.text!==caption)throw new Error('Narration text does not match this scenario caption');
      await action(stepId,c);
      if (localIssues.length) throw new Error('Blocked or unknown request: ' + localIssues.map(x=>x.method+' '+x.path).join(', '));
      const preparedInitial = !preflight && steps.length === 0 && scenario.prepare_first_step === true;
      if (preparedInitial) {
        // The initial navigation is checked in the raw pre-roll. Begin the
        // delivered MP4 and its first voice segment on the fully ready page.
        // Keep every subsequent interaction and its original timing intact.
        await page.waitForTimeout(350);
        start = c.elapsed();
      }
      const minTime = preflight ? 0.15 : voice.seconds;
      await page.waitForTimeout(Math.max(100,(minTime-(c.elapsed()-start))*1000));
      steps.push({ id:stepId, caption, start, actionStart, preparedInitial, end:c.elapsed(), audio:preflight?null:voice.audio, ttsText:voice.text, expected:'Action assertions passed' });
      if (preflight) await page.screenshot({ path:path.join(dir,stepId+'.png'), animations:'disabled' });
    }
    result.status = preflight ? 'preflight-passed' : 'recorded';
  } catch(error) {
    result.status='failed'; result.error=error.message;
    await page.screenshot({ path:path.join(dir,'failure.png'),fullPage:true }).catch(()=>{});
    const frame = page.frame({name:'kiton-guide-app'});
    if (frame) fs.writeFileSync(path.join(dir,'fixture-ui.txt'),await frame.locator('body').innerText().catch(()=>''),'utf8');
    recordIssue({ scenario:key, type:localIssues[0]?.type || 'ui-mismatch',severity:'stop', action:scenario.steps[steps.length]?.[0],
      expected:'Registered control and expected state', actual:error.message, evidence:path.join(dir,'failure.png') });
  } finally {
    for (const issue of localIssues) recordIssue({ scenario:key,...issue });
    result.traffic=traffic;
    const mainVideo=page.video(); const popupVideo=c.popup?.video();
    await context.close();
    if (result.status==='recorded') {
      const encoded = encode(result,{mainRaw:await mainVideo.path(),popupRaw:popupVideo?await popupVideo.path():null,
        popupCreated:c.popup?clocks.get(c.popup):null,popupStarted:c.popupStarted,popupEnded:c.popupEnded,steps});
      Object.assign(result,encoded); result.status='encoded';
    }
    write(key+'.json',result); results.push(result); write('results.json',results);
  }
  return result;
}

(async()=>{
  await verifyRelease();
  if (!fs.existsSync(path.join(output,'assets','lesson.mp4'))) exec('python',[''+path.join(__dirname,'assets.py'),path.join(output,'assets')]);
  if (!fs.existsSync(path.join(output,'assets','Решение.pdf'))) fs.copyFileSync(path.join(output,'assets','solution.pdf'),path.join(output,'assets','Решение.pdf'));
  const speech=await prepareSpeech();
  const browser=await chromium.launch({headless:true});
  try { for (const selection of chosen) await recordOne(browser,selection,speech); }
  finally { await browser.close(); }
  write('summary.json',{runId,preflight,sourceCommit:registry.source_commit,results:results.map(x=>({key:x.key,status:x.status,file:x.file,duration:x.duration})),errors:errors.length});
  console.log(JSON.stringify({runDir,passed:results.filter(x=>x.status!=='failed').length,failed:results.filter(x=>x.status==='failed').length}));
  if(results.some(x=>x.status==='failed'))process.exitCode=1;
})().catch(error=>{recordIssue({type:'pipeline-stop',severity:'stop',actual:error.message});write('results.json',results);console.error(error.message);process.exitCode=1;});
