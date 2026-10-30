function stageHtml({ device, title, publicLogin, initialPath }) {
  const mobile = device.width < 600;
  const status = publicLogin ? 'Публичная страница входа · kiton.pw' : 'Демонстрационный кабинет · данные учебные';
  return `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden;background:white;font-family:Arial,sans-serif}
#label{height:28px;padding:5px 12px;background:#172034;color:white;font-size:${mobile ? 11 : 14}px;line-height:18px;white-space:nowrap}
iframe{border:0;display:block;width:100%;height:calc(100% - ${device.caption_height + 28}px)}
#caption{height:${device.caption_height}px;border-top:2px solid #194dc9;padding:${mobile ? '12px 14px' : '16px 28px'};background:#fff;color:#172034;font-size:${mobile ? 18 : 22}px;line-height:1.4;display:flex;align-items:center}
</style><div id="label">${status}</div><iframe name="kiton-guide-app" title="КИТОН" src="${publicLogin ? '/login' : initialPath || '/student'}"></iframe><div id="caption">${title}</div></html>`;
}
function pointerScript() {
  if (window.top === window) return;
  const install = () => {
    if (document.getElementById('guide-pointer')) return;
    const cursor = document.createElement('div'); cursor.id = 'guide-pointer';
    cursor.style.cssText = 'position:fixed;left:0;top:0;width:26px;height:34px;pointer-events:none;z-index:2147483647;transform:translate(-100px,-100px)';
    cursor.innerHTML = '<svg width="26" height="34" viewBox="0 0 26 34"><path d="M2 2 L2 27 L9 21 L15 32 L21 29 L15 18 L24 18 Z" fill="#172034" stroke="white" stroke-width="2"/></svg>';
    const ring = document.createElement('div'); ring.style.cssText='position:fixed;left:0;top:0;width:38px;height:38px;border:3px solid #194dc9;background:#fff8;box-shadow:0 0 0 2px white;border-radius:50%;pointer-events:none;z-index:2147483646;display:none';
    document.documentElement.append(cursor, ring);
    addEventListener('mousemove', event => { cursor.style.transform=`translate(${event.clientX}px,${event.clientY}px)`; });
    addEventListener('pointerdown', event => { ring.style.display='block';ring.style.transform=`translate(${event.clientX-19}px,${event.clientY-19}px)`;setTimeout(()=>ring.style.display='none',650); },true);
  };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', install); else install();
}
module.exports = { stageHtml, pointerScript };
