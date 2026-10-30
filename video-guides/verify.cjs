const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const args = process.argv.slice(2); const arg = key => args[args.indexOf(key)+1];
if (!args.includes('--source') || !args.includes('--run')) throw new Error('Use --source FRONTEND --run RUN_DIRECTORY');
const source = path.resolve(arg('--source')); const run = path.resolve(arg('--run'));
const { chromium, expect } = createRequire(path.join(source,'package.json'))('@playwright/test');
const results = JSON.parse(fs.readFileSync(path.join(run,'results.json'),'utf8'));
const narration=JSON.parse(fs.readFileSync(path.join(run,'narration-input.json'),'utf8'));
const qa = path.join(run,'qa-'+new Date().toISOString().replace(/[:.]/g,'-'));fs.mkdirSync(qa);
const exec = (command,args) => execFileSync(command,args,{encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024});
(async()=>{
  const browser=await chromium.launch({headless:true}); const checked=[];
  try {
    for (const result of results.filter(x=>x.file && x.status==='encoded' && x.eligible!==false)) {
      console.log('VERIFY '+result.key);
      const metadata=JSON.parse(exec('ffprobe',['-v','error','-show_format','-show_streams','-of','json',result.file]));
      const video=metadata.streams.find(x=>x.codec_type==='video'); const audio=metadata.streams.find(x=>x.codec_type==='audio');
      expect(video.codec_name).toBe('h264');expect(video.pix_fmt).toBe('yuv420p');
      expect(video.width).toBe(result.size.width);expect(video.height).toBe(result.size.height);
      expect(Number(metadata.format.duration)).toBeGreaterThan(15);
      if(result.steps.some(x=>x.audio)) expect(audio.codec_name).toBe('aac');
      for(const step of result.steps.filter(step=>step.audio)) {
        const spoken=narration.find(item=>path.resolve(item.path)===path.resolve(step.audio));
        expect(spoken?.text).toBe(step.caption);
      }
      expect(fs.existsSync(result.file.replace(/\.mp4$/,'.srt'))).toBe(true);
      expect(fs.existsSync(result.file.replace(/\.mp4$/,'.vtt'))).toBe(true);
      const length=Number(metadata.format.duration);
      for (const [name,time] of [['begin',0.5],['middle',length/2],['end',Math.max(1,length-0.7)]])
        exec('ffmpeg',['-hide_banner','-loglevel','error','-n','-ss',String(time),'-i',result.file,'-frames:v','1',path.join(qa,result.key+'-'+name+'.png')]);
      for(const [actionId,name] of [['schedule-popup','popup'],['video-preview','video'],['theory-preview','theory'],['groups-schedule','group'],['recovery-open','error'],['material-complete','completion'],['settings-timezone','timezone'],['settings-confirm','profile'],['notifications-open','settings']]) {
        const step=result.steps.find(step=>step.id===actionId);
        if(step)exec('ffmpeg',['-hide_banner','-loglevel','error','-n','-ss',String((step.start+step.end)/2-result.trimStart),'-i',result.file,'-frames:v','1',path.join(qa,result.key+'-'+name+'.png')]);
      }
      exec('python',[path.join(__dirname,'contact.py'),qa,result.key]);
      const page=await browser.newPage({viewport:{width:result.size.width,height:result.size.height}});
      await page.goto(pathToFileURL(result.file).href);
      const player=page.locator('video'); await expect(player).toBeVisible();
      await player.evaluate(async el=>{el.muted=true;await el.play();});
      await expect.poll(()=>player.evaluate(el=>el.currentTime)).toBeGreaterThan(0.5);
      for(const position of [length/2,Math.max(1,length-0.7)]) {
        await player.evaluate((el,time)=>{el.pause();el.currentTime=time;},position);
        await expect.poll(()=>player.evaluate(el=>!el.seeking&&el.readyState>=2)).toBe(true);
        expect(await player.evaluate(el=>el.error)).toBeNull();
      }
      await player.screenshot({path:path.join(qa,result.key+'-browser-end.png')});
      await page.close();
      const item={key:result.key,file:result.file,duration:length,width:video.width,height:video.height,
        codec:video.codec_name,pixelFormat:video.pix_fmt,audioCodec:audio?.codec_name||null,
        sha256:crypto.createHash('sha256').update(fs.readFileSync(result.file)).digest('hex'),
        nativeBrowserPlayback:'passed',beginMiddleEndDecoded:true,contactSheet:path.join(qa,result.key+'-contact.png'),
        visualReview:'pending',narrationCaptionMatch:true,sourceCommit:result.sourceCommit};
      checked.push(item);fs.writeFileSync(path.join(qa,'verification.json'),JSON.stringify(checked,null,2));
    }
  } finally {await browser.close();}
  console.log(JSON.stringify({qa,verifiedProgrammatically:checked.length,visualReview:'pending'}));
})().catch(error=>{fs.writeFileSync(path.join(qa,'failure.txt'),error.stack);console.error(error.message);process.exitCode=1;});
