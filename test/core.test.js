import test from 'node:test';
import assert from 'node:assert/strict';
import {scenarios,inspect} from '../src/core.js';
test('scenarios are unique and include accessibility stress cases',()=>{
 assert.equal(new Set(scenarios).size,scenarios.length);
 for(const s of ['long','rtl','zoom','images']) assert.ok(scenarios.includes(s));
});
test('reports page overflow and clipped elements',()=>{
 const el={id:'card',scrollWidth:150,clientWidth:100};
 const doc={documentElement:{scrollWidth:420,clientWidth:390},querySelectorAll:()=>[el],defaultView:{getComputedStyle:()=>({overflowX:'hidden'})}};
 assert.deepEqual(inspect(doc).map(x=>x.kind),['Page overflow','Clipped content']);
});
test('does not flag a fitting layout',()=>{
 const doc={documentElement:{scrollWidth:390,clientWidth:390},querySelectorAll:()=>[],defaultView:{}};
 assert.deepEqual(inspect(doc),[]);
});
