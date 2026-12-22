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

// Questions open and close with their own few lines of script, so the admin panel can add and remove them.
const own = new Set();
html = html.replace(/<div class="fq">[\s\S]*?<\/p><\/div><\/div><\/div>/g, (q) => q.replace(/ data-b="(\d+)"/g, (m, id) => { own.add(+id); return ''; }));
for (const list of [binds, hooks]) for (let i = list.length - 1; i >= 0; i--) if (own.has(list[i][0])) list.splice(i, 1);

// edit.html is the same page with a slot for every text that can be changed in the admin panel
// (AI site), and edit.json holds the texts as they are now. The sparkbetatech.com app joins the two.
const texts = {}, blocks = {}; let tpl = html;
const plain = (t) => t.replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const put = (key, v) => { const k = key.split('.'), last = k.pop(); k.reduce((o, x) => (o[x] ??= {}), texts)[last] = v; };
const slot = (key, find, from = 0) => {
  const re = new RegExp(find.source, 'dg'); re.lastIndex = from;
  const m = re.exec(tpl); if (!m) throw new Error('no text for ' + key);
  put(key, plain(m[1])); const [a, b] = m.indices[1];
  tpl = tpl.slice(0, a) + `{{@${key}}}` + tpl.slice(b);
};
const after = (mark) => { const i = tpl.indexOf(mark); if (i < 0) throw new Error('no ' + mark); return i; };
const words = [...tpl.match(/<h1>([\s\S]*?)<\/h1>/)[1].matchAll(/<span class="wd[^>]*>([^<]*)<\/span>/g)].map((m) => m[1]);
put('top.headline', plain(words.join(' ')));
tpl = tpl.replace(/<h1>[\s\S]*?<\/h1>/, '<h1>{{@top.headline}}</h1>');
blocks.word = '<span class="wd{{c}}" style="--i:{{i}}">{{w}}</span>';
slot('top.text', /<p class="lead">([^<]*)</, after('<h1>'));
slot('top.button', /<div class="cta"><a[^>]*>([^<]*)</);
slot('top.button2', /<div class="cta"><a[^>]*>[^<]*<\/a><a[^>]*>([^<]*)</);
if (tpl.split(texts.top.button).length !== 3) throw new Error('the button text should be left twice');
tpl = tpl.replaceAll(texts.top.button, '{{@top.button}}');
for (let i = 1; i <= 4; i++) { const at = after('class="facts"'); slot(`facts.n${i}`, /<div><b>([^<{]*)</, at); slot(`facts.l${i}`, /<span>([^<{]*)</, at); }
for (const [key, mark] of [['ai', 'id="ai"'], ['apps', 'id="apps"'], ['saas', 'id="saas"'], ['steps', 'class="hd c4"']]) { slot(`titles.${key}.title`, /<h2>([^<]*)</, after(mark)); slot(`titles.${key}.text`, /<p>([^<]*)</, after(mark)); }
slot('titles.work.title', /<h2>([^<]*)</, after('id="work"'));
slot('titles.faq.title', /<h2>([^<]*)</, after('id="faq"'));
slot('titles.end.title', /<h2>([^<]*)</, after('class="endhd"'));
slot('titles.end.text', /<p class="lead">([^<]*)</, after('class="endhd"'));
for (let i = 1; i <= 6; i++) { slot(`services.s${i}.title`, /<\/div><h3>([^<{]*)</, after('class="grid"')); slot(`services.s${i}.text`, /<h3>\{\{@[^}]*\}\}<\/h3><p>([^<{]*)</, after('class="grid"')); }
for (let i = 1; i <= 4; i++) { slot(`steps.s${i}.title`, /<b class="n">\d<\/b><h3>([^<{]*)</, after('class="steps"')); slot(`steps.s${i}.text`, /<h3>\{\{@[^}]*\}\}<\/h3><p>([^<{]*)</, after('class="steps"')); }
const list = (key, find, names) => {
  const all = [...tpl.matchAll(find)]; if (!all.length) throw new Error('no list ' + key);
  put(key, all.map((m) => Object.fromEntries(names.map((n, i) => [n, plain(m[i + 1])]))));
  const [a, z] = [all[0].index, all.at(-1).index + all.at(-1)[0].length];
  tpl = tpl.slice(0, a) + `{{@${key}}}` + tpl.slice(z); return all.map((m) => m[0]);
};
const q = list('faqs', /<div class="fq">[\s\S]*?<span><span>([^<]*)<[\s\S]*?<p><span>([^<]*)<[\s\S]*?<\/div><\/div><\/div>/g, ['question', 'answer']);
blocks.faq = q[1].replace(texts.faqs[1].question, '{{question}}').replace(texts.faqs[1].answer, '{{answer}}');
const quotes = list('reviews', /<figure><blockquote>“([^<]*)”<\/blockquote><figcaption>([^<]*)<\/figcaption><\/figure>/g, ['quote', 'who']);
blocks.review = '<figure><blockquote>“{{quote}}”</blockquote><figcaption>{{who}}</figcaption></figure>';
tpl = tpl.replace(/href="tel:[^"]*"/, 'href="tel:{{@tel}}"');
slot('contact.phone', /<small>Prefer to talk\?<\/small><b class="num">([^<]*)</);
slot('contact.address', /<footer[\s\S]*?<span>([^<]*)</);
put('seo.title', plain(title)); put('seo.description', plain(desc)); put('seo.image', '');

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
catch(x){say.textContent='No connection. Please try again, or call us.'}b.disabled=false;if(say.textContent)say.scrollIntoView({block:'center',behavior:'smooth'})}
var app=new (${js})({}),F=app.renderVals();
V=F;H.forEach(function(h){var e=E[h[0]];if(h[1]==='ref')get(F,h[2])(e);else e.addEventListener(h[1],function(x){get(V,h[2])(x)})});
draw();app.componentDidMount();
document.querySelectorAll('.fq button').forEach(function(b){b.addEventListener('click',function(){var on=b.getAttribute('aria-expanded')!=='true';document.querySelectorAll('.fq').forEach(function(q){var me=on&&q.contains(b);q.querySelector('button').setAttribute('aria-expanded',me);q.querySelector('.pl').classList.toggle('cur',me);q.querySelector('.fa').style.gridTemplateRows=me?'1fr':'0fr'})})});
})();`;
new Function(runtime); // stops here if the script has a mistake

ld['@graph'][0].url = 'https://sparkbetatech.com/'; ld['@graph'][0].logo = URL_ + 'icon-512.png';
const more = `@font-face{font-family:Geist;src:url(/font/geist.woff2) format("woff2");font-weight:100 900;font-display:swap}html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}.sb [id]{scroll-margin-top:76px}.if{display:contents}.if[hidden]{display:none}.bf{scroll-margin:96px 0 24px}.hpt{position:absolute;left:-9999px}.err{color:#a3203f!important;font-size:15px}.err:empty{display:none}.sb .btn:disabled{opacity:.6;cursor:wait}@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}`;
// Google Analytics (property: SparkBeta AI website). Loads after the page, never blocks it.
const GA_ID = 'G-JYMVCBRR72';
const GA = `<script async src="https://www.googletagmanager.com/gtag/js?id=${GA_ID}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${GA_ID}')</script>`;
const makeHead = (title, desc, image, data) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><meta name="description" content="${desc}"><link rel="canonical" href="${URL_}"><meta property="og:type" content="website"><meta property="og:url" content="${URL_}"><meta property="og:site_name" content="SparkBeta Tech"><meta property="og:title" content="${title}"><meta property="og:description" content="${desc}"><meta property="og:image" content="${image}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#ffffff"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/icon-512.png"><link rel="preload" href="/font/geist.woff2" as="font" type="font/woff2" crossorigin><style>${more}${css.trim()}</style><script type="application/ld+json">${data}</script>${GA}</head>`;
const head = makeHead(title, desc, URL_ + 'share.jpg', JSON.stringify(ld));
fs.mkdirSync('site', { recursive: true });
fs.mkdirSync('edit', { recursive: true });
fs.writeFileSync('site/index.html', `${head}<body>${html}<script>${runtime}</script></body></html>`);
fs.writeFileSync('edit/edit.html', `${makeHead('{{@seo.title}}', '{{@seo.description}}', '{{@image}}', '{{@ld}}')}<body>${tpl}<script>${runtime}</script></body></html>`);
fs.writeFileSync('edit/edit.json', JSON.stringify({ texts, blocks, ld, image: URL_ + 'share.jpg' }, null, 1));
fs.writeFileSync('site/404.html', `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Page not found | SparkBeta Tech</title><body style="font:18px/1.5 Arial,sans-serif;max-width:520px;margin:15vh auto;padding:0 20px"><h1>Page not found</h1><p>This address does not exist.</p><p><a href="/">Go to the homepage</a></p></body></html>`);
fs.writeFileSync('site/robots.txt', `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${URL_}sitemap.xml\n`);
fs.writeFileSync('site/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${URL_}</loc></url></urlset>\n`);
console.log('built', (fs.statSync('site/index.html').size / 1024).toFixed(0) + ' KB,', binds.length, 'moving parts,', hooks.length, 'hooks');
