export const scenarios = ['default','long','unbroken','rtl','zoom','images'];
export function transform(html, scenario) {
  if (!scenarios.includes(scenario)) throw new Error('Unknown scenario');
  const doc = new DOMParser().parseFromString(html,'text/html');
  doc.querySelectorAll('script,iframe,object,embed,link,base,meta[http-equiv]').forEach(n=>n.remove());
  doc.querySelectorAll('*').forEach(n=>[...n.attributes].forEach(a=>{if(a.name.startsWith('on') || ['src','srcset','href','action'].includes(a.name)) n.removeAttribute(a.name)}));
  const walker=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT);
  const nodes=[]; while(walker.nextNode()) if(walker.currentNode.textContent.trim() && !['STYLE','SCRIPT'].includes(walker.currentNode.parentElement?.tagName)) nodes.push(walker.currentNode);
  if(scenario==='long') nodes.forEach(n=>n.textContent=n.textContent.replace(/\S+/g,w=>w+'·'+w.slice(0,Math.ceil(w.length/2))));
  if(scenario==='unbroken') nodes.slice(0,8).forEach(n=>n.textContent+='UnbrokenContent'.repeat(5));
  if(scenario==='rtl') doc.documentElement.dir='rtl';
  if(scenario==='zoom') { const s=doc.createElement('style');s.textContent='*{font-size:200% !important}';doc.head.append(s); }
  if(scenario==='images') doc.querySelectorAll('img').forEach(n=>{n.src='data:image/png;base64,invalid';});
  const policy=doc.createElement('meta');policy.httpEquiv='Content-Security-Policy';policy.content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:";doc.head.prepend(policy);
  return '<!doctype html>'+doc.documentElement.outerHTML;
}
export function inspect(doc) {
  const root=doc.documentElement, out=[];
  if(root.scrollWidth>root.clientWidth+1) out.push({kind:'Page overflow',element:'html',detail:(root.scrollWidth-root.clientWidth)+' px beyond viewport'});
  for(const el of doc.querySelectorAll('body *')) {
    const css=doc.defaultView.getComputedStyle(el);
    if((css.overflowX==='hidden'||css.overflowX==='clip') && el.scrollWidth>el.clientWidth+2 && el.clientWidth>0) out.push({kind:'Clipped content',element:el.id?'#'+el.id:el.tagName.toLowerCase(),detail:(el.scrollWidth-el.clientWidth)+' px clipped'});
    if(out.length>=50) break;
  }
  return out;
}
