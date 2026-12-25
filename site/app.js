{
const RACE_DAY = [2027, 6, 5];   // year, month, day
const RACE_MILES = 200;
const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt = n => n.toLocaleString('en-US', {maximumFractionDigits: n < 100 ? 1 : 0});

/* ---------- The two riders ---------- */
const HIP = [78, 54], CRANK = [90, 116], LEG = 38, ARM = 11;
const wheel = x => `<g class="wheel" data-x="${x}"><circle cx="${x}" cy="114" r="30" fill="none" stroke="#041e42" stroke-width="5"/>${
  [0, 30, 60, 90, 120, 150].map(a => `<path d="M${x - 28} 114H${x + 28}" stroke="#041e42" stroke-width="1" transform="rotate(${a} ${x} 114)"/>`).join('')}</g>`;
const rider = (jersey, bike, skin) => `<svg viewBox="0 0 190 148" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
  ${wheel(44)}${wheel(150)}
  <path class="leg back" stroke="${skin}" stroke-width="9" opacity=".75"/>
  <path d="M44 114L82 74L132 70L90 116ZM82 74L90 116M78 62L82 74M130 60L133 72L150 114" stroke="${bike}" stroke-width="5"/>
  <path d="M68 61H88" stroke="#041e42" stroke-width="6"/>
  <path d="M130 60H146Q154 66 146 73" stroke="#041e42" stroke-width="4"/>
  <path class="crank" stroke="#041e42" stroke-width="4"/>
  <path class="leg front" stroke="${skin}" stroke-width="10"/>
  <path class="short" stroke="#041e42" stroke-width="14"/>
  <path d="M79 51Q92 28 113 29" stroke="${jersey}" stroke-width="19"/>
  <path d="M114 32L125 49L143 60" stroke="${skin}" stroke-width="7"/>
  <path d="M114 32L122 44" stroke="${jersey}" stroke-width="10"/>
  <circle cx="129" cy="15" r="9" fill="${skin}"/>
  <path d="M117 14Q119 1 131 2Q141 4 141 12Z" fill="#fff" stroke="#041e42" stroke-width="2"/>
</svg>`;
$('riders').innerHTML = rider('#e4002b', '#e4002b', '#c98f6b') + rider('#ffffff', '#ffffff', '#c98f6b');
const riders = [...$('riders').children].map((el, i) => ({
  offset: i * 1.9,
  wheels: [...el.querySelectorAll('.wheel')],
  back: el.querySelector('.back'), front: el.querySelector('.front'),
  short: el.querySelector('.short'), crank: el.querySelector('.crank')
}));

// Bend the knee so hip and pedal always connect
function leg(angle) {
  const foot = [CRANK[0] + ARM * Math.cos(angle), CRANK[1] + ARM * Math.sin(angle)];
  const dx = foot[0] - HIP[0], dy = foot[1] - HIP[1], d = Math.hypot(dx, dy);
  const bend = Math.sqrt(Math.max(0, LEG * LEG - d * d / 4)) / d;
  return {foot, knee: [HIP[0] + dx / 2 + dy * bend, HIP[1] + dy / 2 - dx * bend]};
}
function pose(t) {
  for (const r of riders) {
    const a = t * 6 + r.offset, near = leg(a), far = leg(a + Math.PI);
    for (const w of r.wheels) w.setAttribute('transform', `rotate(${t * 500 % 360} ${w.dataset.x} 114)`);
    r.front.setAttribute('d', `M${HIP}L${near.knee}L${near.foot}h7`);
    r.back.setAttribute('d', `M${HIP}L${far.knee}L${far.foot}h7`);
    r.short.setAttribute('d', `M${HIP}L${HIP.map((h, i) => h + (near.knee[i] - h) * .6)}`);
    r.crank.setAttribute('d', `M${far.foot}L${near.foot}`);
  }
}
let paused = false, visible = true, clock = 0, last = 0, frame = 0;
function tick(now) {
  clock += Math.min(now - last, 50) / 1000;
  last = now;
  pose(clock);
  frame = requestAnimationFrame(tick);
}
function setMotion() {
  const go = !paused && visible && !calm;
  $('scene').classList.toggle('still', !go);
  cancelAnimationFrame(frame);
  if (go) { last = performance.now(); frame = requestAnimationFrame(tick); }
}
pose(0);
setMotion();
new IntersectionObserver(([e]) => { visible = e.isIntersecting; setMotion(); }).observe($('scene'));
$('pause').onclick = () => {
  paused = !paused;
  $('pause').textContent = paused ? 'Resume ride' : 'Pause ride';
  setMotion();
};

/* ---------- Miles ---------- */
function countUp(target) {
  if (calm) { $('miles').textContent = fmt(target); return; }
  const start = performance.now();
  const step = now => {
    const p = Math.min(1, Math.max(0, (now - start) / 1800));
    const n = target * (1 - (1 - p) ** 3);
    $('miles').textContent = p === 1 ? fmt(target) : target < 100 ? n.toFixed(1) : fmt(Math.round(n));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function showStats(data) {
  const now = new Date();
  const days = Math.round((Date.UTC(RACE_DAY[0], RACE_DAY[1] - 1, RACE_DAY[2]) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
  const items = [];
  if (data && data.rides) items.push([fmt(data.rides), data.rides === 1 ? 'ride so far' : 'rides so far']);
  if (data && data.longest_miles) items.push([`${fmt(data.longest_miles)} mi`, 'longest ride']);
  if (days > 0) items.push([fmt(days), days === 1 ? 'day until UNBOUND' : 'days until UNBOUND']);
  if (days === 0) items.push(['Today', 'is race day']);
  $('stats').replaceChildren(...items.map(([n, label]) => {
    const div = document.createElement('div'), b = document.createElement('b');
    b.textContent = n;
    div.append(b, label);
    return div;
  }));
  $('stats').hidden = !items.length;
}
function showMiles(data) {
  const miles = data.miles, laps = Math.floor(miles / RACE_MILES), into = miles - laps * RACE_MILES;
  countUp(miles);
  $('miles-sr').textContent = `${fmt(miles)} miles`;
  $('fill').style.width = `${into / RACE_MILES * 100}%`;
  $('lap').textContent = laps
    ? `That's ${laps} full UNBOUND${laps > 1 ? 's' : ''}, and ${fmt(into)} miles into the next 200.`
    : `${fmt(RACE_MILES - into)} more and I'll have trained one full UNBOUND.`;
  if (data.source === 'strava') {
    const day = new Date(data.updated).toLocaleDateString('en-US', {month: 'long', day: 'numeric'});
    $('credit').textContent = `Miles last synced ${day}. Powered by Strava.`;
  }
}
function showDays(days) {
  if (!days || !days.length) return;
  const make = (tag, text) => { const el = document.createElement(tag); el.textContent = text; return el; };
  const time = s => {
    const m = Math.round(s / 60);
    return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`;
  };
  $('days').replaceChildren(...days.map(d => {
    const li = document.createElement('li'), dl = document.createElement('dl');
    const [y, m, day] = d.date.split('-').map(Number);   // built by hand so time zones can't shift it
    const title = new Date(y, m - 1, day).toLocaleDateString('en-US', {weekday: 'short', month: 'short', day: 'numeric'});
    const dist = make('p', `${d.miles.toFixed(1)} `);
    dist.className = 'dist';
    dist.append(make('small', 'miles'));
    for (const [label, value] of [
      ['Time', time(d.seconds)],
      ['Avg speed', d.mph == null ? '–' : `${d.mph.toFixed(1)} mph`],
      ['Avg power', d.watts == null ? '–' : `${d.watts} W${d.watts_estimated ? '*' : ''}`]
    ]) {
      const div = document.createElement('div');
      div.append(make('dt', label), make('dd', value));
      dl.append(div);
    }
    li.append(make('h3', title), dist, dl);
    return li;
  }));
  $('est').hidden = !days.some(d => d.watts_estimated);
  $('daily').hidden = false;

  const list = $('days');
  const update = () => {
    $('newer').disabled = list.scrollLeft < 5;
    $('older').disabled = list.scrollLeft + list.clientWidth > list.scrollWidth - 5;
  };
  const move = dir => list.scrollBy({left: dir * list.clientWidth * .8, behavior: calm ? 'auto' : 'smooth'});
  $('newer').onclick = () => move(-1);
  $('older').onclick = () => move(1);
  list.addEventListener('scroll', update, {passive: true});
  new ResizeObserver(update).observe(list);
}
function noMiles(message) {
  $('miles').textContent = '–';
  $('miles-sr').textContent = 'Mileage not available yet';
  $('lap').textContent = message;
}
showStats(null);
fetch('data/miles.json', {cache: 'no-cache'})
  .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(data => {
    showStats(data);
    showDays(data.days);
    if (typeof data.miles === 'number') showMiles(data);
    else noMiles('My first miles will show up here soon.');
  })
  .catch(() => noMiles("My miles couldn't load just now. Try refreshing."));

/* ---------- Photo and sharing ---------- */
const img = $('photo').querySelector('img');
img.onload = () => { $('photo').hidden = false; };
img.src = 'photo.jpg';

$('share').onclick = async () => {
  const url = location.href.split('#')[0];
  try {
    if (navigator.share) {
      await navigator.share({title: document.title, text: "My dad and I are riding UNBOUND Gravel to raise money for the American Cancer Society.", url});
    } else {
      await navigator.clipboard.writeText(url);
      $('shared').textContent = 'Link copied. Thank you!';
    }
  } catch (e) {
    if (e.name !== 'AbortError') $('shared').textContent = `Copy this link: ${url}`;
  }
};
}
