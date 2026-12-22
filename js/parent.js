// 家长面板：今天的情况、常错的、拼音表、读得怎么样、时间、小岛进度。
// 这里只管显示和点选。记成绩、算时间、出题都在 app.js 里，用到的东西从 api 传进来

const GRADE = ['还没学', '在学', '快记牢', '记牢'];
const INKS = ['#7d7089', '#3b2a4a', '#ffffff', '#ffffff'];   // 四种底色上的字母颜色
const MOST = 12;   // 一次最多练几个
const DAY = 86400000;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sum = (list) => list.reduce((a, b) => a + b, 0);

export function makeParent(api) {
  const { state, nameOf, gradeOf } = api;
  const root = document.querySelector('#parent'), body = root.querySelector('.pbody'), foot = root.querySelector('.pfoot');
  const GROUPS = [['声母', api.INITIALS], ['韵母', api.VOWELS], ['整体认读音节', api.WHOLE], ['声调', api.TONES]];
  let chosen = [], from = null, due = new Set();

  const names = (list) => list.map(nameOf).join('、');
  const mins = (s) => (s >= 60 ? Math.round(s / 60) : s > 0 ? '不到 1' : 0);
  // 和谁混过，次数多的在前。hat 是戴声调帽时把声调标错了位置
  const mixOf = (k) => Object.entries((state.rec[k] || { mix: {} }).mix).filter(([m, n]) => n > 0 && m !== k && (m === 'hat' || api.KEYS.includes(m) || api.isToneKey(m))).sort((a, b) => b[1] - a[1]);
  // 常错的：答错过、还没记牢的，错得多的在前
  const slips = () => [...api.KEYS, ...api.TONES].filter((k) => state.rec[k] && state.rec[k].bad > 0 && gradeOf(k) < 3)
    .sort((a, b) => state.rec[b].bad - state.rec[a].bad || state.rec[a].lv - state.rec[b].lv || state.rec[b].last - state.rec[a].last).slice(0, 6);

  // 一个拼音的格子。点一下听读音、看记录，同时选上
  const tile = (k, small = false) => `<button class="tile g${gradeOf(k)}${small ? ' mini' : ''}" data-k="${k}" aria-pressed="${chosen.includes(k)}" aria-label="${nameOf(k)}，${GRADE[gradeOf(k)]}${due.has(k) ? '，该复习了' : ''}"><canvas></canvas>${due.has(k) && !small ? '<i></i>' : ''}</button>`;
  function paint(box) {
    const d = Math.min(devicePixelRatio || 1, 2);
    box.querySelectorAll('.tile').forEach((b) => {
      const cv = b.firstElementChild, k = b.dataset.k, w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
      cv.width = Math.round(w * d); cv.height = Math.round(h * d);
      const x = cv.getContext('2d'), color = INKS[gradeOf(k)]; x.scale(d, d);
      const letters = api.isToneKey(k) ? 'a' : k, group = b.classList.contains('mini') || letters !== k ? [letters] : GROUPS.find((g) => g[1].includes(k))[1];
      const s = Math.min(w * 0.82 / Math.max(...group.map(api.advOf)), h / 1.68);
      api.drawTile(x, letters, w / 2, h / 2 + (letters === k ? 0 : s * 0.14), s, color, letters === k ? 0 : +k[1]);
    });
  }

  // ---------- 各个部分 ----------
  function today() {
    const d = api.today(), list = api.dueItems(), said = d.ok + d.re, played = Object.keys(state.rec).length > 0 || state.prog.flat().some(Boolean);
    const lead = d.s || said ? `今天玩了${d.s >= 60 ? ' ' : ''}${mins(d.s)} 分钟` : '今天还没玩';
    const more = !played ? '玩过以后，这里会写玩了多久、哪些拼音该复习了。学校先教到的，可以在拼音表里挑出来练。'
      : list.length ? `有 ${list.length} 个拼音该复习了：${names(list.slice(0, 8))}${list.length > 8 ? '……' : ''}。` : '现在没有要复习的拼音。';
    return `<section class="p1"><p class="lead">${lead}</p><p>${said ? `跟读时读对 ${d.ok} 次，再读 ${d.re} 次。` : ''}${more}</p>${list.length ? `<button class="big primary small" data-do="warm">${list.length > 8 ? '先复习 8 个' : '现在复习'}</button>` : ''}</section>`;
  }
  function wrong() {
    const list = slips();
    const row = (k) => { const mix = mixOf(k).slice(0, 2);
      return `<li>${tile(k)}<div><b>${nameOf(k)}</b> 错 ${state.rec[k].bad} 次${mix.length ? `<p>${mix.map(([m, n]) => (m === 'hat' ? `<span>声调标错位置 ${n} 次</span>` : `<span>听成${tile(m, true)}${n} 次</span>`)).join('')}</p>` : ''}</div></li>`; };
    return `<section class="p2"><h3>常错的拼音</h3>${list.length ? `<ul class="slips">${list.map(row).join('')}</ul><button class="big primary small" data-do="slips">再练这几个</button>` : '<p>还没有。答错的拼音会列在这里，还会写明和哪个听混了。</p>'}</section>`;
  }
  function table() {
    const n = [0, 0, 0, 0]; api.KEYS.forEach((k) => { n[gradeOf(k)]++; });
    const group = ([title, list]) => `<h4>${title}<small>${list.length} 个${title === '声调' ? '' : `，记牢 ${list.filter((k) => gradeOf(k) === 3).length} 个`}</small></h4><div class="tiles">${list.map((k) => tile(k)).join('')}</div>`;
    return `<section class="p3"><h3>拼音表</h3><p>点一个拼音，听读音、看记录。点几个，可以一起练。</p>
      <ul class="keys">${[0, 1, 2, 3].map((g) => `<li><i class="g${g}"></i>${GRADE[g]} ${n[g]}</li>`).join('')}<li><i class="dot"></i>该复习了</li></ul>${GROUPS.map(group).join('')}</section>`;
  }
  function read() {
    const all = Object.entries(state.read), ok = sum(all.map((x) => x[1][0])), re = sum(all.map((x) => x[1][1]));
    const again = all.filter((x) => x[1][1] > 0).sort((a, b) => b[1][1] - a[1][1]).slice(0, 5);
    return `<section class="p4"><h3>读得怎么样</h3>${ok + re ? `<p>一共读对 ${ok} 次，再读 ${re} 次。${again.length ? `再读最多的：${again.map(([k, r]) => `${esc(k)}（${r[1]} 次）`).join('、')}。` : ''}</p>`
      : '<p>还没有记录。认一认、读词语、读短句的时候，由你来判断：读准了点“读对了”，不准就点“再读一次”，这里会记下来。</p>'}</section>`;
  }
  function time() {
    const t = new Date(api.now()), week = Array.from({ length: 7 }, (_, i) => { const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() - 6 + i, 12); return { d, s: (state.days[api.dayKey(d.getTime())] || { s: 0 }).s }; });
    const lim = state.limit, top = Math.max(10, lim, ...week.map((x) => x.s / 60)) * 1.04, px = (m) => Math.round(m / top * 88);
    const say = (s) => (s >= 60 ? Math.round(s / 60) : s > 0 ? '<1' : '');
    const bars = week.map((x, i) => `<li aria-label="${x.d.getMonth() + 1} 月 ${x.d.getDate()} 日，${mins(x.s)} 分钟"><b>${esc(say(x.s))}</b><i style="height:${x.s ? Math.max(3, px(x.s / 60)) : 0}px"></i><span>${i === 6 ? '今天' : `周${'日一二三四五六'[x.d.getDay()]}`}</span></li>`).join('');
    const extra = api.today().x > 0 && lim ? `今天多给了 ${Math.round(Math.max(0, api.today().x) / 60)} 分钟。` : '';
    return `<section class="p5"><div><h3>玩的时间</h3><p>最近 7 天，每天几分钟</p><div class="week"><ol>${bars}</ol>${lim ? `<div class="cap" style="bottom:${px(lim) + 22}px"><span>上限 ${lim}</span></div>` : ''}</div></div>
      <div><p id="limlab">每天最多玩几分钟</p><div class="chips" role="group" aria-labelledby="limlab">${api.LIMITS.map((m) => `<button class="opt" data-limit="${m}" aria-pressed="${m === lim}">${m || '不限'}</button>`).join('')}</div>
      <p class="tiny">${lim ? `玩到 ${lim} 分钟，做完手上这一站，就提醒休息。${extra}` : '选了分钟数，到时间会提醒休息。'}</p></div></section>`;
  }
  function isles() {
    const stars = (n) => sum(state.prog[n]), passed = api.ISLES.filter((_, n) => state.prog[n].every(Boolean)).length, lit = state.light.filter(Boolean).length;
    const row = (it, n) => `<li${n === state.isle ? ' class="here"' : ''}><b>${it.name}</b><span>${it.letters.join(' ')}</span><i class="segs" aria-label="过了 ${state.prog[n].filter(Boolean).length} 站">${state.prog[n].map((x) => `<u${x ? ' class="on"' : ''}></u>`).join('')}</i><em>★ ${stars(n)} / 15</em></li>`;
    const sea = (name, s) => `<div><h4>${name}</h4><ul>${api.ISLES.map((it, n) => ((it.sea || 0) === s ? row(it, n) : '')).join('')}<li><b>${api.LIGHTS[s].name || '灯塔关'}</b><span></span><i class="segs"></i><em>★ ${state.light[s]} / 3</em></li></ul></div>`;
    return `<section class="p6"><h3>小岛进度</h3><p>14 座岛过完 ${passed} 座，4 座灯塔点亮 ${lit} 座。现在玩到${api.ISLES[state.isle].name}。</p><div class="seas4">${api.SEAS.map(sea).join('')}</div></section>`;
  }

  // ---------- 底下的一条：刚点的拼音的记录，和“练这几个” ----------
  function about(k) {
    const r = state.rec[k], n = r ? r.ok + r.bad : 0, home = api.ISLES[api.homeOf(k)].name, rd = state.read[k], bits = [];
    if (!n) bits.push(api.isToneKey(k) ? '还没考过' : api.known(k) ? `在${home}学过，还没考过` : `还没学，在${home}学`);
    else {
      bits.push(`${GRADE[gradeOf(k)]}。考过 ${n} 次，${r.bad ? `错 ${r.bad} 次` : '没有错过'}`);
      const mix = mixOf(k).slice(0, 2); if (mix.length) bits.push(mix.map(([m, c]) => (m === 'hat' ? `声调标错位置 ${c} 次` : `听成 ${nameOf(m)} ${c} 次`)).join('，'));
    }
    if (rd && rd[1]) bits.push(`跟读时再读过 ${rd[1]} 次`);
    if (n && api.known(k)) { const t = api.now(), d = new Date(r.due), days = Math.round((d.setHours(12, 0, 0, 0) - new Date(t).setHours(12, 0, 0, 0)) / DAY); bits.push(r.due <= t ? '该复习了' : days < 1 ? '今天会再考' : days === 1 ? '明天再考' : `${d.getMonth() + 1} 月 ${d.getDate()} 日再考`); }
    return `${bits.join('。')}。`;
  }
  function bar(k) {
    foot.hidden = !chosen.length; if (!chosen.length) return;
    const last = chosen.includes(k) ? k : chosen[chosen.length - 1];
    foot.innerHTML = `<div class="about"><button class="round" data-do="hear" data-k="${last}" aria-label="再听一遍 ${nameOf(last)}">${api.SPEAKER}</button><p><b>${nameOf(last)}</b>${about(last)}</p></div>
      <div class="go"><span>已选 ${chosen.length} 个${chosen.length > 1 ? `：${names(chosen)}` : ''}</span><button class="big ghost small" data-do="clear">清空</button><button class="big primary small" data-do="drill">练这 ${chosen.length} 个</button></div>`;
  }
  const mark = () => body.querySelectorAll('.tile').forEach((b) => { b.setAttribute('aria-pressed', String(chosen.includes(b.dataset.k))); });
  function toggle(k) {
    if (chosen.includes(k)) chosen = chosen.filter((x) => x !== k);
    else if (chosen.length >= MOST) { bar(k); foot.querySelector('.go span').textContent = `一次最多练 ${MOST} 个，先去掉几个再选。`; return; }
    else { chosen.push(k); api.hear(k); }
    mark(); bar(k);
  }

  function render() {
    due = new Set(api.dueItems()); chosen = chosen.filter((k) => api.KEYS.includes(k) || api.isToneKey(k));
    body.innerHTML = `<div class="cols"><div class="side">${today()}${wrong()}${read()}</div>${table()}</div>${time()}${isles()}<p class="tiny">记录只存在这台设备的浏览器里，换设备或者清除浏览器数据以后就没有了。</p>`;
    paint(body); bar();
  }
  const others = () => [...document.body.children].filter((e) => e !== root && e.tagName !== 'SCRIPT');
  function open(btn = null) {
    if (!root.hidden) return;
    from = btn; chosen = []; root.hidden = false; root.scrollTop = 0; others().forEach((e) => { e.inert = true; });
    render(); api.opened(); root.querySelector('h2').focus({ preventScroll: true });
  }
  function close() {
    if (root.hidden) return;
    root.hidden = true; others().forEach((e) => { e.inert = false; }); body.innerHTML = foot.innerHTML = '';
    api.closed(); if (from && from.isConnected) from.focus({ preventScroll: true });
  }
  const start = (keys, warm = false) => { from = null; close(); api.drill(keys, warm); };

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('tile')) return toggle(b.dataset.k);
    if (b.dataset.limit) { state.limit = +b.dataset.limit; api.save(); const box = body.querySelector('.p5'); box.outerHTML = time(); body.querySelector(`[data-limit="${state.limit}"]`).focus({ preventScroll: true }); return; }
    const act = b.dataset.do;
    if (act === 'close') close();
    if (act === 'hear') api.hear(b.dataset.k);
    if (act === 'clear') { chosen = []; mark(); bar(); }
    if (act === 'drill') start([...chosen]);
    if (act === 'slips') start(slips());
    if (act === 'warm') start([], true);
  });
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  addEventListener('resize', () => { if (!root.hidden) paint(body); });
  return { open, close, isOpen: () => !root.hidden };
}
