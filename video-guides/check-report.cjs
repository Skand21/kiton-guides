const fs=require('node:fs');const path=require('node:path');const {pathToFileURL}=require('node:url');const {createRequire}=require('node:module');
const args=process.argv.slice(2);const arg=k=>args[args.indexOf(k)+1];
if(!args.includes('--out')||!args.includes('--source'))throw new Error('Use --out OUTPUT --source FRONTEND');
const out=path.resolve(arg('--out'));const source=path.resolve(arg('--source'));
const {chromium,expect}=createRequire(path.join(source,'package.json'))('@playwright/test');
(async()=>{
 const browser=await chromium.launch({headless:true});const results=[];
 try{
  for(const name of (args.includes('--files') ? arg('--files').split(',') : ['report.html','mp4-index.html','issues.html'])){
   const file=path.join(out,name);const html=fs.readFileSync(file,'utf8');
   expect(/<script\b|<link\b|https?:\/\/[^"']+\.(css|js|woff)/.test(html)).toBe(false);
   const local=[...html.matchAll(/(?:href|src)="([^"]+)"/g)].map(m=>m[1]).filter(v=>!v.startsWith('#')&&!/^https?:/.test(v));
   const missing=local.filter(v=>{const target=path.resolve(out,decodeURIComponent(v.replaceAll('&amp;','&')));return !fs.existsSync(target);});
   expect(missing).toEqual([]);
   for(const width of [1366,390]){
    const page=await browser.newPage({viewport:{width,height:900}});
    await page.goto(pathToFileURL(file).href);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:path.join(out,`${name.replace('.html','')}-${width}.png`),fullPage:true});
    await page.screenshot({path:path.join(out,`${name.replace('.html','')}-${width}-viewport.png`)});
    await page.locator('details').evaluateAll(items=>items.forEach(item=>{item.open=true;}));
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    results.push({file:name,width,links:local.length,missing,defaultAndExpandedOverflow:false});await page.close();
   }
  }
 }finally{await browser.close();}
 fs.writeFileSync(path.join(out,'report-validation.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results));
})().catch(e=>{console.error(e);process.exitCode=1;});
