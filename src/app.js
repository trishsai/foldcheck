import {transform,inspect} from './core.js';
const $=id=>document.getElementById(id);
const sample=`<!doctype html><html lang="en"><head><style>
*{box-sizing:border-box}body{font-family:system-ui,sans-serif;margin:0;background:#fff;color:#19243a}nav{display:flex;justify-content:space-between;align-items:center;padding:20px 24px;border-bottom:1px solid #e2e6ef}b{font-size:20px}button{border:0;border-radius:8px;background:#2448e5;color:white;padding:12px 18px;font-weight:700}main{padding:30px 24px}h1{font-size:clamp(28px,7vw,52px);letter-spacing:-.06em;line-height:1.05;margin:14px 0}p{color:#526175;line-height:1.5}.card{margin-top:24px;padding:18px;background:#eff3ff;border-radius:14px}.row{display:flex;gap:12px;align-items:center}.dot{background:#bce86b;width:32px;height:32px;flex:none;border-radius:50%}small{color:#2448e5;font-weight:700}
</style></head><body><nav><b>Northstar</b><button>Get started</button></nav><main><small>WORKSPACE</small><h1>A clearer view of your work.</h1><p>Bring projects, notes and ideas together in one place.</p><button>Explore workspace</button><div class="card"><div class="row"><i class="dot"></i><b>Project overview</b></div><p>Review your latest activity and upcoming milestones.</p></div></main></body></html>`;
let html=sample, report={};
function render(){
 const width=+$('size').value,scenario=$('scenario').value;
 $('width').textContent=width+' px';$('frame').style.width=width+'px';
 $('frame').srcdoc=transform(html,scenario);
}
$('frame').addEventListener('load',()=>{
 try{
 const findings=inspect($('frame').contentDocument);
 report={viewport:+$('size').value,scenario:$('scenario').value,findings};
 $('status').textContent=findings.length?findings.length+' potential issue(s) found.':'No horizontal overflow or clipping detected.';
 $('findings').replaceChildren(...findings.map(f=>{const li=document.createElement('li');li.textContent=f.kind+' · '+f.element+' · '+f.detail;return li}));
 }catch{$('status').textContent='Preview could not be inspected.'}
});
['size','scenario'].forEach(id=>$(id).addEventListener('change',render));
$('file').addEventListener('change',async()=>{const f=$('file').files[0];if(f){if(f.size>2000000){$('status').textContent='Choose an HTML file under 2 MB.';return}html=await f.text();render()}});
$('reset').onclick=()=>{html=sample;$('file').value='';$('size').value='390';$('scenario').value='default';render()};
$('export').onclick=()=>{const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='foldcheck-report.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
render();

$('spec').onclick=()=>{
 const content=transform(html,$('scenario').value), width=+$('size').value;
 const spec="import { test, expect } from '@playwright/test';\n\ntest('layout has no horizontal overflow', async ({ page }) => {\n  await page.setViewportSize("+JSON.stringify({width,height:800})+");\n  await page.setContent("+JSON.stringify(content)+");\n  const sizes = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, viewport: document.documentElement.clientWidth }));\n  expect(sizes.scroll).toBeLessThanOrEqual(sizes.viewport + 1);\n});\n";
 const url=URL.createObjectURL(new Blob([spec],{type:'text/javascript'}));
 const a=document.createElement('a');a.href=url;a.download='foldcheck.spec.js';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
