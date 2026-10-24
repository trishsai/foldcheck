import test from 'node:test';
import assert from 'node:assert/strict';
import {scenarios,scenarioInfo,inspect,linkedSheets,missingSheets,visuallyHidden,scaleFontSizes,describeElement,playwrightSpec,breakpoints,audit,suggestFixes,fixCss,aiPrompt} from '../src/core.js';
test('scenarios are unique, documented and include accessibility stress cases',()=>{
 assert.equal(new Set(scenarios).size,scenarios.length);
 for(const s of ['long','rtl','zoom','images']) assert.ok(scenarios.includes(s));
 for(const s of scenarios) assert.ok(scenarioInfo[s].label&&scenarioInfo[s].blurb);
});
test('reports page overflow and clipped elements',()=>{
 const el={id:'card',scrollWidth:150,clientWidth:100};
 const doc={documentElement:{scrollWidth:420,clientWidth:390},querySelectorAll:()=>[el],defaultView:{getComputedStyle:()=>({overflowX:'hidden'})}};
 const f=inspect(doc);
 assert.deepEqual(f.map(x=>x.kind),['Page overflow','Clipped content']);
 assert.equal(f[1].element,'#card');
 assert.ok(f[1].explain&&f[1].fix);
 assert.equal(f[1].el,el);
 assert.ok(!JSON.stringify(f).includes('"el"'),'element references must not leak into exports');
});
test('finds the element that makes the page wider than the viewport',()=>{
 const wide={tagName:'DIV',classList:['hero'],scrollWidth:600,clientWidth:600,parentElement:{tagName:'MAIN',getBoundingClientRect:()=>({left:0,right:390})},getBoundingClientRect:()=>({left:0,right:600})};
 const doc={body:{},documentElement:{scrollWidth:600,clientWidth:390},querySelectorAll:()=>[wide],defaultView:{getComputedStyle:()=>({overflowX:'visible',overflowY:'visible'})}};
 const f=inspect(doc);
 assert.deepEqual(f.map(x=>x.kind),['Page overflow','Overflow source']);
 assert.equal(f[1].detail,'extends 210 px past the right edge');
 assert.deepEqual(f[0].group,[wide]);
});
test('does not flag a fitting layout',()=>{
 const doc={documentElement:{scrollWidth:390,clientWidth:390},querySelectorAll:()=>[],defaultView:{}};
 assert.deepEqual(inspect(doc),[]);
});
test('describes elements with ids, classes and parents',()=>{
 assert.equal(describeElement({id:'x'}),'#x');
 assert.equal(describeElement({tagName:'P',classList:['a','b','c'],parentElement:{tagName:'SECTION',classList:['hero']}}),'section.hero > p.a.b');
});
test('scales px and pt font sizes once, leaving relative units alone',()=>{
 assert.equal(scaleFontSizes('h1{font-size:28px;margin:4px}'),'h1{font-size:56px;margin:4px}');
 assert.equal(scaleFontSizes('p{font-size:clamp(28px,7vw,52px)}'),'p{font-size:clamp(56px,7vw,104px)}');
 assert.equal(scaleFontSizes('small{font-size:.8em}'),'small{font-size:.8em}');
});
test('playwright spec embeds viewport and content safely',()=>{
 const s=playwrightSpec('<p>"hi"</p>',390,'long');
 assert.match(s,/setViewportSize\(\{"width":390,"height":800\}\)/);
 assert.ok(s.includes(JSON.stringify('<p>"hi"</p>')));
});

test('breakpoints reads min/max and range media queries, em converted',()=>{
 const doc={styleSheets:[{cssRules:[{media:{mediaText:'(min-width: 768px)'},cssRules:[{media:{mediaText:'(max-width: 30em)'}}]},{conditionText:'(width <= 600px)'},{media:{mediaText:'print'}}]}]};
 assert.deepEqual(breakpoints(doc).map(b=>b.kind+b.px),['max480','max600','min768']);
});
test('audit flags tiny text, small taps and missing alt without counting as layout',()=>{
 const mk=(tag,w,h,fs,extra={})=>({tagName:tag,childNodes:[{nodeType:3,nodeValue:'x'}],getBoundingClientRect:()=>({width:w,height:h}),matches:s=>!!extra.control,hasAttribute:()=>!!extra.alt,id:'a'+tag,className:'',parentElement:null,_fs:fs});
 const els=[mk('BUTTON',20,20,16,{control:1}),mk('P',100,20,10),mk('IMG',50,50,16)];
 const doc={querySelectorAll:()=>els,defaultView:{getComputedStyle:e=>({display:'block',visibility:'visible',fontSize:e._fs+'px'})}};
 assert.deepEqual(audit(doc).map(f=>f.kind),['Small tap target','Tiny text','Missing alt']);
 assert.ok(audit(doc).every(f=>f.advice));
});
test('fixes dedupe by element, produce css and a prompt with the facts',()=>{
 const el={};const fs=[{kind:'Overflow source',detail:'extends 40 px past the right edge',element:'nav > b',el,explain:'x'},{kind:'Tiny text',detail:'9 px',element:'nav > b',el,explain:'y'}];
 const fx=suggestFixes(fs);assert.equal(fx.length,1);
 const css=fixCss(fx);assert.match(css,/nav > b \{\n  max-width: 100%;/);
 const p=aiPrompt({file:'a.html',width:390,scenario:'Original',findings:fs,css,widths:'Issues below 568 px'});
 assert.match(p,/390px/);assert.match(p,/nav > b/);assert.match(p,/Issues below 568 px/);
});

test('knows which stylesheets a page needs, and which are missing',()=>{
 const html='<link rel="preload" href="/a.css" as="style"><link rel=stylesheet href=/assets/main-1f.css?v=2><link href="https://fonts.googleapis.com/css2?family=X" rel="stylesheet"><link rel="stylesheet" media="print" href="print.css"><!-- <link rel="stylesheet" href="old.css"> --><link rel="icon" href="x.svg">';
 assert.ok(linkedSheets(html).includes('main-1f.css'));
 assert.deepEqual(missingSheets(html),['main-1f.css']);
 assert.deepEqual(missingSheets(html,{'main-1f.css':'body{}'}),[]);
 assert.deepEqual(missingSheets('<style>p{}</style><p>x'),[]);
});
test('text hidden for screen readers is not reported as cut off',()=>{
 assert.ok(visuallyHidden({clientWidth:1,clientHeight:1},{overflowX:'hidden'}));
 assert.ok(visuallyHidden({clientWidth:80,clientHeight:20},{position:'absolute',clipPath:'inset(50%)'}));
 assert.ok(!visuallyHidden({clientWidth:0,clientHeight:0},{display:'inline',overflowX:'visible'}));
 assert.ok(!visuallyHidden({clientWidth:80,clientHeight:20},{position:'static',clipPath:'none'}));
 const el={id:'sr',scrollWidth:150,clientWidth:1,scrollHeight:20,clientHeight:1};
 const doc={documentElement:{scrollWidth:390,clientWidth:390},querySelectorAll:()=>[el],defaultView:{getComputedStyle:()=>({overflowX:'hidden',position:'absolute'})}};
 assert.deepEqual(inspect(doc),[]);
});
