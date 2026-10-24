export const scenarios = ['default','long','unbroken','rtl','zoom','images'];
export function scaleFontSizes(css, factor = 2) {
  return css.replace(/(font-size\s*:\s*)([^;}]+)/gi, (_, head, value) =>
    head + value.replace(/(\d*\.?\d+)(px|pt)\b/gi, (__, n, unit) => +(parseFloat(n) * factor).toFixed(2) + unit));
}
const fileOf = href => { try { return decodeURIComponent(new URL(href, 'https://x.invalid/').pathname.split('/').pop()).toLowerCase(); } catch { return ''; } };
/** The stylesheets a page links to, by file name. Without them the page has no real layout to measure. */
export const linkedSheets = html => [...new Set([...String(html).replace(/<!--[\s\S]*?-->/g, '').matchAll(/<link\b[^>]*>/gi)].map(m => m[0])
  .filter(tag => /\brel\s*=\s*("[^"]*\bstylesheet\b[^"]*"|'[^']*\bstylesheet\b[^']*'|stylesheet\b)/i.test(tag) && !/\bmedia\s*=\s*["']?print\b/i.test(tag) && !/\bdisabled\b/i.test(tag))
  .map(tag => tag.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i)).filter(Boolean).map(m => m[1] ?? m[2] ?? m[3]).map(fileOf).filter(Boolean))];
/** Font files change how text looks, not whether the page's own layout was loaded. */
const fontSheet = href => /^(https?:)?\/\/(fonts\.googleapis\.com|use\.typekit\.net|fonts\.bunny\.net)\//i.test(href || '');
export const missingSheets = (html, sheets = {}) => linkedSheets(String(html).replace(/<link\b[^>]*(fonts\.googleapis\.com|use\.typekit\.net|fonts\.bunny\.net)[^>]*>/gi, '')).filter(name => !(name in sheets));

export function transform(html, scenario, notes = [], sheets = {}) {
  if (!scenarios.includes(scenario)) throw new Error('Unknown scenario');
  const doc = new DOMParser().parseFromString(html,'text/html');
  const removed = doc.querySelectorAll('script,iframe,object,embed,link,base,meta[http-equiv]');
  let fonts = 0; const lost = new Set();
  doc.querySelectorAll('link[rel~="stylesheet"]').forEach(link => {
    const href = link.getAttribute('href') || '', name = fileOf(href);
    if (Object.hasOwn(sheets, name)) {
      const style = doc.createElement('style'); if (link.media) style.media = link.media;
      style.textContent = sheets[name].replace(/@import[^;]+;/gi, ''); link.replaceWith(style);
    } else if (fontSheet(href)) fonts++; else if (name) lost.add(name);
  });
  if (lost.size) notes.push('Missing stylesheet' + (lost.size > 1 ? 's' : '') + ': ' + [...lost].join(', '));
  if (fonts) notes.push('web fonts not loaded; text is measured in a fallback font');
  const scripts = doc.querySelectorAll('script').length;
  if (scripts) notes.push(scripts + ' script' + (scripts > 1 ? 's' : '') + ' disabled');
  removed.forEach(n=>n.remove());
  let remote = 0;
  doc.querySelectorAll('*').forEach(n=>[...n.attributes].forEach(a=>{
    const keep = a.name === 'src' && /^data:image\//i.test(a.value.trim());
    if(!keep && (a.name.startsWith('on') || ['src','srcset','href','xlink:href','action','formaction','poster','data','background','ping'].includes(a.name))) { if(n.tagName==='IMG' && a.name==='src') remote++; n.removeAttribute(a.name); }
  }));
  if (remote) notes.push(remote + ' remote image' + (remote > 1 ? 's' : '') + ' not loaded');
  const walker=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT);
  const nodes=[]; while(walker.nextNode()) if(walker.currentNode.textContent.trim() && !['STYLE','SCRIPT'].includes(walker.currentNode.parentElement?.tagName)) nodes.push(walker.currentNode);
  if(scenario==='long') nodes.forEach(n=>n.textContent=n.textContent.replace(/\S+/g,w=>w+'·'+w.slice(0,Math.ceil(w.length/2))));
  if(scenario==='unbroken') nodes.slice(0,8).forEach(n=>n.textContent+='UnbrokenContent'.repeat(5));
  if(scenario==='rtl') doc.documentElement.dir='rtl';
  if(scenario==='zoom') {
    doc.querySelectorAll('style').forEach(st=>{st.textContent=scaleFontSizes(st.textContent)});
    doc.querySelectorAll('[style]').forEach(el=>el.setAttribute('style',scaleFontSizes(el.getAttribute('style'))));
    const s=doc.createElement('style');s.textContent='html{font-size:200%}';doc.head.prepend(s);
  }
  if(scenario==='images') doc.querySelectorAll('img').forEach(n=>{n.src='data:image/png;base64,invalid';});
  const policy=doc.createElement('meta');policy.httpEquiv='Content-Security-Policy';policy.content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:";doc.head.prepend(policy);
  return '<!doctype html>'+doc.documentElement.outerHTML;
}
export const scenarioInfo = {
  default: { label: 'Original', blurb: 'Your page exactly as written.' },
  long: { label: 'Expanded text', blurb: 'Every word grows by about half, like a wordier translation.' },
  unbroken: { label: 'Unbroken strings', blurb: 'Long IDs and URLs with no place to wrap.' },
  rtl: { label: 'Right to left', blurb: 'Reading direction flips, as in Arabic or Hebrew.' },
  zoom: { label: '200% text', blurb: 'Type and root size doubled, like browser zoom.' },
  images: { label: 'Missing images', blurb: 'Every image fails to load.' }
};

export function describeElement(el) {
  if (!el) return 'element';
  if (el.id) return '#' + el.id;
  if (!el.tagName) return 'element';
  const cls = [...(el.classList || [])].slice(0, 2).map(c => '.' + c).join('');
  const self = el.tagName.toLowerCase() + cls;
  const p = el.parentElement;
  if (p && p.tagName && !['BODY', 'HTML'].includes(p.tagName)) {
    const pc = [...(p.classList || [])][0];
    return (p.id ? '#' + p.id : p.tagName.toLowerCase() + (pc ? '.' + pc : '')) + ' > ' + self;
  }
  return self;
}

/** Text kept for screen readers on purpose: a box of a pixel or so, or one clipped away to nothing. It isn't cut off by mistake. */
export const visuallyHidden = (el, css) => {
  if (css.display !== 'inline' && el.clientWidth <= 1 && el.clientHeight <= 1 && hides(css.overflowX)) return true;
  if (!/absolute|fixed/.test(css.position || '')) return false;
  const inset = /^inset\((\d+(?:\.\d+)?)%/.exec(css.clipPath || '');
  return (inset && +inset[1] >= 50) || /^rect\((0px|1px)?,? ?(0px|1px),? ?(0px|1px),? ?(0px|1px)\)$/.test(css.clip || '');
};
/** Whether hiding what sticks out sideways loses words or controls. A picture that bleeds off the edge is usually meant to. */
const losesText = el => {
  if (!el.childNodes || !el.querySelectorAll || !el.getBoundingClientRect) return true;
  const box = el.getBoundingClientRect(), out = r => r.width > 0 && r.height > 0 && (r.right > box.right + 2 || r.left < box.left - 2);
  if (!el.querySelector('*')) return true;
  const doc = el.ownerDocument, range = doc.createRange(), walk = doc.createTreeWalker(el, 4), win = doc.defaultView;
  while (walk.nextNode()) {
    const node = walk.currentNode; if (!node.nodeValue.trim()) continue;
    range.selectNodeContents(node); if (!out(range.getBoundingClientRect())) continue;
    const css = win.getComputedStyle(node.parentElement); if (css.visibility === 'hidden' || css.opacity === '0') continue;
    let p = node.parentElement, hidden = false; while (p && p !== el) { if (visuallyHidden(p, win.getComputedStyle(p))) { hidden = true; break; } p = p.parentElement; }
    if (!hidden) return true;
  }
  return [...el.querySelectorAll('input,select,textarea,button')].some(n => out(n.getBoundingClientRect()));
};
const hides = v => v === 'hidden' || v === 'clip';
const tagFix = el => ({
  IMG: 'Give the image max-width: 100%; height: auto.',
  TABLE: 'Wrap the table in a container with overflow-x: auto, or let cells wrap.',
  PRE: 'Add overflow-x: auto to the block, or white-space: pre-wrap.'
}[el && el.tagName] || 'Replace the fixed width with max-width: 100%, or let the content wrap.');

export function inspect(doc) {
  const root = doc.documentElement, out = [];
  const add = (kind, el, detail, explain, fix, extra = {}) => {
    const f = { kind, element: describeElement(el), detail, explain, fix, ...extra };
    Object.defineProperty(f, 'el', { value: el, enumerable: false, writable: true });
    out.push(f);
    return f;
  };
  const cw = root.clientWidth;
  const pageOver = root.scrollWidth > cw + 1;
  let page = null;
  if (pageOver) page = add('Page overflow', root, (root.scrollWidth - cw) + ' px beyond viewport',
    'The page is wider than the screen, so people have to scroll sideways.',
    'Start with the marked elements below. Usually that means max-width: 100%, min-width: 0 on flex or grid children, or overflow-wrap: anywhere on text.', { element: 'html' });
  const boxOut = [], spills = [], clips = [];
  for (const el of doc.querySelectorAll('body *')) {
    const css = doc.defaultView.getComputedStyle(el);
    if (visuallyHidden(el, css)) continue;
    if (hides(css.overflowX) && el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) { if (losesText(el)) clips.push([el, 'x']); continue; }
    if (hides(css.overflowY) && el.scrollHeight > el.clientHeight + 2 && el.clientHeight > 0 && (css.webkitLineClamp || 'none') === 'none' && (el.textContent || '').trim()) { clips.push([el, 'y']); continue; }
    if (pageOver && typeof el.getBoundingClientRect === 'function') {
      const r = el.getBoundingClientRect(), pr = el.parentElement?.getBoundingClientRect?.();
      const out_ = b => b && (b.right > cw + 1 || b.left < -1);
      if (out_(r) && !(el.parentElement && el.parentElement !== doc.body && out_(pr))) boxOut.push(el);
      else if (!out_(r) && el.scrollWidth > el.clientWidth + 1 && r.left + el.scrollWidth > cw + 1) spills.push(el);
    }
  }
  const leafSpills = spills.filter(a => !spills.some(b => b !== a && a.contains(b)) && !boxOut.some(b => a.contains(b)));
  const related = [];
  for (const el of boxOut.slice(0, 5)) {
    const r = el.getBoundingClientRect();
    const px = Math.round(Math.max(r.right - cw, -r.left));
    related.push(add('Overflow source', el, 'extends ' + px + ' px past the ' + (r.right > cw + 1 ? 'right' : 'left') + ' edge',
      'This element is wider than the viewport and pushes the page sideways.', tagFix(el)));
  }
  for (const el of leafSpills.slice(0, 5)) {
    related.push(add('Overflow source', el, 'content spills ' + Math.round(el.scrollWidth - el.clientWidth) + ' px outside its box',
      'Text or a child element is sticking out of this box, usually a long word or a fixed-width child.',
      'Add overflow-wrap: anywhere for long words, or min-width: 0 if this is a flex or grid item.'));
  }
  if (page) Object.defineProperty(page, 'group', { value: related.map(f => f.el), enumerable: false });
  for (const [el, axis] of clips) {
    if (out.length >= 50) break;
    add('Clipped content', el,
      axis === 'x' ? (el.scrollWidth - el.clientWidth) + ' px hidden sideways' : (el.scrollHeight - el.clientHeight) + ' px hidden below',
      'Part of this element is cut off by overflow: hidden, and nobody can scroll to it.',
      axis === 'x' ? 'Let the text wrap, widen the container, or use overflow-x: auto if scrolling is intended.' : 'Use min-height instead of a fixed height so the box can grow with its content.',
      { axis });
  }
  return out.slice(0, 50);
}

export function playwrightSpec(content, width, scenario = 'default') {
  return "import { test, expect } from '@playwright/test';\n\n// Generated by Foldcheck · scenario: " + scenario + " · " + width + " px\ntest('layout has no horizontal overflow', async ({ page }) => {\n  await page.setViewportSize(" + JSON.stringify({ width, height: 800 }) + ");\n  await page.setContent(" + JSON.stringify(content) + ");\n  const sizes = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, viewport: document.documentElement.clientWidth }));\n  expect(sizes.scroll).toBeLessThanOrEqual(sizes.viewport + 1);\n});\n";
}

/* ---------- breakpoints declared in the page's own CSS ---------- */
export function breakpoints(doc) {
  const seen = new Map();
  const px = (n, u) => Math.round(parseFloat(n) * (u === 'px' ? 1 : 16));
  const note = (p, kind) => { if (p >= 200 && p <= 3000) seen.set(kind + p, { px: p, kind }); };
  const walk = rules => {
    for (const r of rules || []) {
      const text = r.media?.mediaText ?? r.conditionText;
      if (text) {
        for (const m of text.matchAll(/\b(min|max)-width\s*:\s*([\d.]+)(px|em|rem)/g)) note(px(m[2], m[3]), m[1]);
        for (const m of text.matchAll(/\bwidth\s*(>=|<=|>|<)\s*([\d.]+)(px|em|rem)/g)) note(px(m[2], m[3]), m[1][0] === '>' ? 'min' : 'max');
      }
      if (r.cssRules) walk(r.cssRules);
    }
  };
  for (const s of doc.styleSheets || []) { try { walk(s.cssRules); } catch {} }
  return [...seen.values()].sort((a, b) => a.px - b.px || (a.kind < b.kind ? 1 : -1));
}

/* ---------- advice: real problems that are not overflow, kept out of the layout counts ---------- */
export function audit(doc) {
  const out = [], per = {}, win = doc.defaultView;
  const add = (kind, el, detail, explain, fix) => {
    if ((per[kind] = (per[kind] || 0) + 1) > 5) return;
    const f = { kind, element: describeElement(el), detail, explain, fix, advice: true };
    Object.defineProperty(f, 'el', { value: el, enumerable: false, writable: true });
    out.push(f);
  };
  for (const el of doc.querySelectorAll('body *')) {
    if (out.length >= 15) break;
    const css = win.getComputedStyle(el);
    if (css.display === 'none' || css.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect?.(); if (!r || !r.width || !r.height) continue;
    const tag = el.tagName;
    const control = el.matches?.('button,select,textarea,summary,[role=button],input:not([type=hidden]):not([type=checkbox]):not([type=radio]),a');
    if (control && !(tag === 'A' && css.display === 'inline') && (r.width < 24 || r.height < 24))
      add('Small tap target', el, Math.round(r.width) + ' × ' + Math.round(r.height) + ' px',
        'Fingers and cursors miss controls this small. WCAG 2.2 asks for at least 24 px, and 44 px is comfortable.', 'Give it min-width: 44px and min-height: 44px, or add padding.');
    const fs = parseFloat(css.fontSize);
    if (fs < 12 && [...el.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim()))
      add('Tiny text', el, fs.toFixed(1).replace(/\.0$/, '') + ' px',
        'Text under 12 px is hard to read on a phone and gets worse when people zoom.', 'Use at least 12 px, ideally 14 px or more for body copy.');
    if (tag === 'IMG' && !el.hasAttribute('alt'))
      add('Missing alt', el, 'no alt attribute',
        'Screen readers will read out the file name, or skip the image with no explanation.', 'Add alt="…" describing the image, or alt="" if it is purely decorative.');
  }
  return out;
}

/* ---------- fixes Foldcheck can apply and verify ---------- */
const FIXES = f => {
  if (f.kind === 'Overflow source') return f.detail.startsWith('content spills') ? 'min-width: 0; overflow-wrap: anywhere' : 'max-width: 100%; box-sizing: border-box; min-width: 0; overflow-wrap: anywhere';
  if (f.kind === 'Clipped content') return f.axis === 'y' ? 'height: auto; max-height: none' : 'overflow-x: auto';
  if (f.kind === 'Small tap target') return 'min-width: 44px; min-height: 44px';
  if (f.kind === 'Tiny text') return 'font-size: 12px';
  return '';
};
export function suggestFixes(findings) {
  const seen = new Set(), out = [];
  for (const f of findings) {
    const css = FIXES(f); if (!css || !f.el || seen.has(f.el)) continue;
    seen.add(f.el); out.push({ el: f.el, selector: f.element, css, kind: f.kind });
  }
  return out;
}
export const fixCss = fixes => fixes.map(x => `${x.selector} {\n  ${x.css.split('; ').join(';\n  ')};\n}`).join('\n\n');

/* ---------- a prompt that hands an AI the measured facts, not a screenshot ---------- */
export function aiPrompt({ file, width, scenario, findings, css, widths, note }) {
  const list = findings.map((f, i) => `${i + 1}. ${f.kind} (${f.detail}) at \`${f.element}\`. ${f.explain}`).join('\n');
  return [
    `Fix the responsive layout problems in ${file}. These were measured in a real browser at ${width}px wide in the "${scenario}" stress test, not guessed.`,
    `Findings:\n${list || '(none)'}`,
    widths ? `Width sweep: ${widths}.` : null,
    css ? `${note || 'A starting point:'}\n\`\`\`css\n${css}\n\`\`\`` : null,
    'Rules: keep the design and the desktop layout unchanged, prefer fixing the cause (min-width: 0 on flex or grid children, max-width: 100%, wrapping) over hiding overflow, and do not add JavaScript.',
    'Return the full corrected file. I will re-check it at 280–1600px in all six scenarios.'
  ].filter(Boolean).join('\n\n');
}
