// Turns src/page.html into a fast static page in site/. Run: node build.js
const fs = require('fs'), path = require('path');
const URL_ = 'https://ai.sparkbetatech.com/';
let src = fs.readFileSync('src/page.html', 'utf8');
const css = src.match(/<style>([\s\S]*?)<\/style>/)[1];
let body = src.split('</helmet>')[1].split('</x-dc>')[0].trim();
let js = src.match(/data-dc-script[^>]*>([\s\S]*?)<\/script>/)[1].trim();
const ld = JSON.parse(src.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const pick = (r) => src.match(r)[1];
const title = pick(/<title>([^<]*)</), desc = pick(/name="description" content="([^"]*)"/);
const must = (s, a, b) => { if (s.split(a).length !== 2) throw new Error('expected once: ' + a); return s.replace(a, () => b); };

// The form sends to the SparkBeta admin panel (Enquiries).
body = must(body, '<form onSubmit="{{ send }}">', '<form onSubmit="{{ send }}" action="/api/lead" method="post"><input type="hidden" name="page" value="ai.sparkbetatech.com"><label class="hpt" aria-hidden="true">Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label>');
body = must(body, 'name="about"', 'name="message" maxlength="4000"');
body = must(body, 'name="name" autocomplete="name" required', 'name="name" autocomplete="name" minlength="2" maxlength="160" required');
body = must(body, 'name="email" autocomplete="email" required', 'name="email" autocomplete="email" maxlength="160" required');
body = body.replace(/(<div class="send">[\s\S]*?<\/div>)(<\/form>)/, '$1<p class="err" role="alert"></p>$2');
body = must(body, '<span>© 2026 SparkBeta Tech</span>', '<a href="https://sparkbetatech.com/privacy-policy">Privacy Policy</a><span>© 2026 SparkBeta Tech</span>');
js = must(js, "send: (e) => { e.preventDefault(); this.setState({ sent: true }); }", "send: (e) => sendLead(e, () => { this.setState({ sent: true }); document.querySelector('.bf').scrollIntoView({ block: 'nearest', behavior: 'instant' }); })");

const names = JSON.parse(fs.readFileSync('src/images.json'));
global.DCLogic = class { constructor(p) { this.props = p; } };
const C = eval('(' + js + ')');
const get = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const base = new C({}), start = { ...base.state };
const view = (st, held) => { base.state = { ...start, ...st }; base.held = held; return base.renderVals(); };
const first = view({});
// Every state the page can be in, to find out which parts of it ever change.
const all = [first];
for (let i = 0; i < 11; i++) all.push(view({ step: i }));
for (const run of [true, false]) for (let t = 0; t < 4; t++) for (let k = 0; k < 4; k++) all.push(view({ run, tab: t, tt: k }), view({ run, tab: t, tt: k }, true));
for (let i = -1; i < 7; i++) all.push(view({ open: i }));
for (let i = -1; i < 6; i++) all.push(view({ need: i }));
for (let i = 0; i < 6; i++) all.push(view({ eg: i }));
all.push(view({ sent: true }), view({ still: true }), view({ hold: true }));
view({});

const binds = [], hooks = []; let n = 0;
const EV = { onclick: 'click', onchange: 'change', onsubmit: 'submit' };
const real = (p, sc) => { const [h, ...r] = p.trim().split('.'); return [sc[h] ?? h, ...r].join('.'); };
const text = (parts, v) => parts.map((x, i) => (i % 2 ? String(get(v, x) ?? '') : x)).join('');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const split = (s, sc) => s.split(/\{\{([^}]+)\}\}/).map((x, i) => (i % 2 ? real(x, sc) : x));
const moves = (parts) => all.some((v) => text(parts, v) !== text(parts, first));
function tags(t, sc) {
  t = t.replace(/<([a-z][\w-]*)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>/gi, (m, tag, attrs, end) => {
    if (!attrs.includes('{{')) return m;
    let id = null; const mark = () => (id ??= n++);
    const out = attrs.replace(/\s+([\w:-]+)="([^"]*)"/g, (a, name, val) => {
      if (!val.includes('{{')) return a;
      const parts = split(val, sc), low = name.toLowerCase();
      if (EV[low]) { hooks.push([mark(), EV[low], parts[1]]); return ''; }
      if (low === 'ref') { hooks.push([mark(), 'ref', parts[1]]); return ''; }
      if (moves(parts)) binds.push([mark(), name, parts]);
      return ` ${name}="${esc(text(parts, first))}"`;
    });
    return `<${tag}${out}${id === null ? '' : ` data-b="${id}"`}${end}>`;
  });
  return t.replace(/\{\{([^}]+)\}\}/g, (m, p) => {
    const parts = ['', real(p, sc), ''];
    if (!moves(parts)) return `<span>${esc(text(parts, first))}</span>`;
    binds.push([n, '', parts]); return `<span data-b="${n++}">${esc(text(parts, first))}</span>`;
  });
}
function grow(t, sc) {
  let o = '';
  for (;;) {
    const m = /<sc-(for|if)\b([^>]*)>/.exec(t);
    if (!m) return o + tags(t, sc);
    o += tags(t.slice(0, m.index), sc);
    let d = 1, e; const r = new RegExp(`<(/?)sc-${m[1]}\\b[^>]*>`, 'g'); r.lastIndex = m.index + m[0].length;
    const from = r.lastIndex; while (d) { e = r.exec(t); d += e[1] ? -1 : 1; }
    const inner = t.slice(from, e.index); t = t.slice(r.lastIndex);
    if (m[1] === 'for') {
      const list = real(m[2].match(/list="\{\{([^}]+)\}\}"/)[1], sc), as = m[2].match(/as="(\w+)"/)[1];
      get(first, list).forEach((_, i) => { o += grow(inner, { ...sc, [as]: `${list}.${i}` }); });
    } else {
      const p = real(m[2].match(/value="\{\{([^}]+)\}\}"/)[1], sc); binds.push([n, '?', ['', p, '']]);
      o += `<span class="if" data-b="${n++}"${get(first, p) ? '' : ' hidden'}>${grow(inner, sc)}</span>`;
    }
  }
}
let html = grow(body, {}).replace(/\/_blob\/(\w+)/g, (m, id) => { if (!names[id]) throw new Error('no picture ' + id); return '/img/' + names[id]; });
const cut = html.indexOf('class="facts"');
html = html.slice(0, cut) + html.slice(cut).replace(/<img /g, '<img loading="lazy" decoding="async" ');
if (/\{\{|sc-(for|if)|_blob/.test(html)) throw new Error('something was left over');

const runtime = `(function(){
var B=${JSON.stringify(binds)},H=${JSON.stringify(hooks)},E={},opened=Date.now();
document.querySelectorAll('[data-b]').forEach(function(e){E[e.dataset.b]=e});
function get(o,p){return p.split('.').reduce(function(a,k){return a==null?a:a[k]},o)}
function text(p,v){return p.map(function(x,i){if(!(i%2))return x;var y=get(v,x);return y==null?'':String(y)}).join('')}
var last=[],V;
function draw(){V=app.renderVals();B.forEach(function(b,i){var t=text(b[2],V);if(last[i]===t)return;var old=last[i];last[i]=t;if(old===undefined&&b[1]!=='?'&&text(b[2],F)===t)return;var e=E[b[0]];if(b[1]==='?')e.hidden=t!=='true';else if(b[1])e.setAttribute(b[1],t);else e.textContent=t})}
class DCLogic{constructor(p){this.props=p}setState(o){Object.assign(this.state,o);draw()}}
async function sendLead(e,done){e.preventDefault();var f=e.target,b=f.querySelector('[type=submit]'),say=f.querySelector('.err');if(b.disabled)return;b.disabled=true;say.textContent='';
var d=Object.fromEntries(new FormData(f)),u={};new URLSearchParams(location.search).forEach(function(v,k){if(/^(utm_\\w+|gclid|fbclid)$/.test(k))u[k.slice(0,40)]=v.slice(0,300)});
d.took=Date.now()-opened;d.referrer=document.referrer.slice(0,500);if(Object.keys(u).length)d.utm=u;
try{var r=await fetch('/api/lead',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(d)});if(r.ok)done();else{var j=await r.json().catch(function(){return{}});say.textContent=j.message||'That did not go through. Please try again, or call us.'}}
catch(x){say.textContent='No connection. Please try again, or call us.'}b.disabled=false}
var app=new (${js})({}),F=app.renderVals();
V=F;H.forEach(function(h){var e=E[h[0]];if(h[1]==='ref')get(F,h[2])(e);else e.addEventListener(h[1],function(x){get(V,h[2])(x)})});
draw();app.componentDidMount();
})();`;
new Function(runtime); // stops here if the script has a mistake

ld['@graph'][0].url = 'https://sparkbetatech.com/'; ld['@graph'][0].logo = URL_ + 'icon-512.png';
const more = `@font-face{font-family:Geist;src:url(/font/geist.woff2) format("woff2");font-weight:100 900;font-display:swap}html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}.sb [id]{scroll-margin-top:76px}.if{display:contents}.if[hidden]{display:none}.bf{scroll-margin:96px 0 24px}.hpt{position:absolute;left:-9999px}.err{color:#a3203f!important;font-size:15px}.err:empty{display:none}.sb .btn:disabled{opacity:.6;cursor:wait}@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}`;
const head = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><meta name="description" content="${desc}"><link rel="canonical" href="${URL_}"><meta property="og:type" content="website"><meta property="og:url" content="${URL_}"><meta property="og:site_name" content="SparkBeta Tech"><meta property="og:title" content="${title}"><meta property="og:description" content="${desc}"><meta property="og:image" content="${URL_}share.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#ffffff"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/icon-512.png"><link rel="preload" href="/font/geist.woff2" as="font" type="font/woff2" crossorigin><style>${more}${css.trim()}</style><script type="application/ld+json">${JSON.stringify(ld)}</script></head>`;
fs.mkdirSync('site', { recursive: true });
fs.writeFileSync('site/index.html', `${head}<body>${html}<script>${runtime}</script></body></html>`);
fs.writeFileSync('site/404.html', `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Page not found | SparkBeta Tech</title><body style="font:18px/1.5 Arial,sans-serif;max-width:520px;margin:15vh auto;padding:0 20px"><h1>Page not found</h1><p>This address does not exist.</p><p><a href="/">Go to the homepage</a></p></body></html>`);
fs.writeFileSync('site/robots.txt', `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${URL_}sitemap.xml\n`);
fs.writeFileSync('site/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${URL_}</loc></url></urlset>\n`);
console.log('built', (fs.statSync('site/index.html').size / 1024).toFixed(0) + ' KB,', binds.length, 'moving parts,', hooks.length, 'hooks');
