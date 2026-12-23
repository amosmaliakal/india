// The city screen: a docked dashboard (a bottom sheet on phones): Citizens, Districts, Homes, Work, Resources, Compare.
// HTML strings; render(el, model, handlers) fills `el`. citizens.json and districts.json load on demand.
// The city's own population is shown big; every other number covers its home district(s), and the page says so.
import { compact, esc, int, pct, popShort, yieldValue } from "../../format.js";
import { icon, glyph } from "../../ui/icon.js";
import { css } from "../../color.js";
import { isCapital } from "../../world.js";
import { meter, bar } from "./charts.js";
import { rankCount, resourceValue, LAND } from "./model.js";
import { citizensHtml, mountCitizens } from "./citizens.js";
import { badgeHtml, cityDistricts, districtsHtml } from "./districts.js";

const TABS = [
  ["citizens", "Citizens", "pop"], ["districts", "Districts", "l-developed"], ["homes", "Homes", "l-home"],
  ["work", "Work", "y-production"], ["resources", "Resources", "resources"], ["compare", "Compare", "layers"],
];
const rankCache = new WeakMap();
function countOf(cities, key) {
  let m = rankCache.get(cities);
  if (!m) rankCache.set(cities, (m = new Map()));
  if (!m.has(key)) m.set(key, rankCount(cities, key));
  return m.get(key);
}
function rankBadge(rank, of, label) {
  if (rank == null) return "";
  const tier = rank <= 10 ? "gold" : rank <= 50 ? "silver" : "bronze";
  return `<div class="cv-rank ${tier}" title="${esc(`${label}: #${rank} of ${of} city regions (1 = highest)`)}">
    <span class="cv-medal">#${rank}</span><span class="cv-rank-l">${esc(label)}</span></div>`;
}
function lqBadge(lq) {
  if (lq == null) return "";
  const cls = lq >= 1.25 ? "hi" : lq <= 0.75 ? "lo" : "mid";
  return `<span class="cv-lq ${cls}" title="This share is ${lq.toFixed(2)} times the national share">×${lq.toFixed(1)}</span>`;
}

function header(m) {
  const c = m.city, cities = m.cityList, r = c.ranks || {};
  const chips = m.states.map((s) => (s.index >= 0
    ? `<button class="chip" data-state="${s.index}" title="Open ${esc(s.name)}">${esc(s.name)}</button>` : `<span class="chip">${esc(s.abbr)}</span>`)).join("");
  const badge = (k, l) => rankBadge(r[k], countOf(cities, k), l);
  return `
  <div class="sheet-grip cv-grip" aria-hidden="true"></div>
  <header class="cv-head" style="--sc:${css(m.stateRGB)}">
    <div class="cv-ribbon" aria-hidden="true"></div>
    <button class="icon-btn cv-close" data-close aria-label="Close the City View (Esc)" title="Back to the map (Esc)">${icon("close", "✕", { size: 13 })}</button>
    <div class="cv-kind">City View · ${c.ua ? "Urban agglomeration" : "Town"}</div>
    <div class="cv-title">
      <div class="cv-crest" aria-hidden="true"><span>${esc(popShort(c.population))}</span></div>
      <div class="cv-tt">
        <h2 class="cv-name" tabindex="-1">${isCapital(c) ? `<span class="cv-cap" title="National capital">★</span> ` : ""}${esc(c.name)}</h2>
        <div class="cv-full">Region: ${esc(c.full || "")}</div>
        <div class="cv-typeslot" data-ctype></div>
        ${chips ? `<div class="chips">${chips}</div>` : ""}
      </div>
    </div>
    <div class="cv-headline">
      <div class="cv-big"><span class="lbl">${icon("pop", "", { size: 13 })} ${c.ua ? "City" : "Town"}</span><b>${int(c.population)}</b></div>
      <div class="cv-big"><span class="lbl">${icon("terrain", "", { size: 13 })} Region</span><b>${int(c.region_pop)}</b><span class="cv-sub">${int(c.density)} people / km²</span></div>
    </div>
    <div class="cv-ranks" aria-label="Ranks among ${cities.length} city regions">
      ${badge("population", "City size")}${badge("literacy", "Literacy")}${badge("graduates", "Graduates")}${badge("assets", "Well-equipped homes")}
    </div>
  </header>
  <nav class="cv-tabs" aria-label="City View sections">
    ${TABS.map(([id, label, ic]) => `<button type="button" data-tab="${id}">${icon(ic, "•", { size: 14 })}<span>${label}</span></button>`).join("")}
  </nav>`;
}

// One measure beside the national value: a bar with a tick at India's.
function stat(ic, label, v, nat, fmt, better, max) {
  return `<div class="cv-stat"><div class="cv-stat-top"><span class="sl">${icon(ic, "", { size: 14 })}${esc(label)}</span>
    <span class="sv"><b>${v == null ? "–" : fmt(v)}</b>${nat != null ? `<small>India ${fmt(nat)}</small>` : ""}</span></div>${meter(v, nat, max ?? Math.max(v || 0, nat || 0) * 1.35, better)}</div>`;
}
const section = (id, ic, title, body) => `<section class="cv-sec" id="cv-${id}" data-sec="${id}" aria-labelledby="cv-h-${id}"><h3 id="cv-h-${id}">${icon(ic, "", { size: 15 })}${title}</h3>${body}</section>`;

function citizens(m) {
  const c = m.city, n = m.nation.nation;
  const tiles = m.tiles.length > 1
    ? `On the map each hex of the region shows <b>≈ people</b> (density × area, an estimate) and its <b>main land use</b>.` : `This region fits inside one map hex (about ${int(m.hexArea)} km²).`;
  return section("citizens", "pop", "Citizens", `
    <div class="cv-citizens" data-citizens>${citizensHtml(m, undefined)}</div>
    <div class="cv-stats">
      ${stat("l-bachelors", "Literacy (all ages)", c.literacy, n.literacy, pct, "high", 1)}
      ${stat("y-science", "Literacy gap, men minus women", c.lit_gap, n.lit_gap, pct, "low")}
      ${stat("g-people", "Women per 1,000 men", c.sex_ratio, n.sex_ratio, int, null)}
      ${stat("l-developed", "Homes in towns and cities", c.urban, n.urban, pct, null, 1)}
    </div>
    <div class="cv-legend-tiles">${tileLegend(m)}<p>${tiles}</p></div>
    <h4 class="cv-h4">Districts in this region <span class="muted">(${(c.counties || []).length})</span></h4>
    <div class="cv-counties" data-counties><p class="muted cv-note">Loading districts…</p></div>`);
}

function tileLegend(m) {
  const counts = new Map();
  for (const t of m.tiles) if (t.land) counts.set(t.land.key, (counts.get(t.land.key) || 0) + 1);
  return `<div class="cv-tl">${LAND.filter((g) => counts.has(g.key)).map((g) =>
    `<span class="cv-tl-i"><i style="background:${esc(m.landColor(g.key))}"></i>${esc(g.label)} <small>${counts.get(g.key)}</small></span>`).join("")}</div>`;
}

export function countiesTable(m, data) {
  if (!data || !Array.isArray(data.rows)) return `<p class="muted cv-note">District table not available.</p>`;
  const col = Object.fromEntries(data.columns.map((k, j) => [k, j]));
  const want = new Set(m.city.counties || []);
  const rows = data.rows.filter((r) => want.has(r[col.geoid])).sort((a, b) => b[col.population] - a[col.population]);
  const max = rows[0]?.[col.population] || 1;
  return `<div class="cv-ctable" role="table" aria-label="Districts in this region">
    <div class="cv-cr cv-cr-h" role="row"><span role="columnheader">District</span><span role="columnheader">People</span><span role="columnheader">/km²</span><span role="columnheader">Literate</span></div>
    ${rows.map((r) => `<div class="cv-cr" role="row">
      <span role="cell" class="cv-cn">${esc(r[col.name])} <small>${esc(r[col.state])}</small>${bar(r[col.population] / max, "var(--sc, #c9a45c)")}</span>
      <span role="cell">${compact(r[col.population])}</span><span role="cell">${int(r[col.density])}</span><span role="cell">${pct(r[col.literacy], 0)}</span></div>`).join("")}
  </div>`;
}

const districts = (m) => section("districts", "l-developed", "Districts", `<div data-districts>${districtsHtml(m, undefined)}</div>`);

function homes(m) {
  const c = m.city, n = m.nation.nation;
  const g = (rows) => `<div class="cv-stats">${rows.map(([ic, l, k, b]) => stat(ic, l, c[k], n[k], pct, b, 1)).join("")}</div>`;
  return section("homes", "l-home", "Homes", `
    <p class="cv-lead">What the region's ${int(c.households)} homes had in 2011. The tick marks India's share.</p>
    ${g([["i-utilities", "Electric light", "electricity", "high"], ["l-home", "Toilet at home", "toilet", "high"], ["r-hydro", "Tap water", "tapwater", "high"], ["r-gas", "Cooks with gas", "lpg", "high"]])}
    <h4 class="cv-h4">Owned at home</h4>
    ${g([["i-information", "Phone", "phone", "high"], ["l-broadband", "Television", "tv", "high"], ["l-commute", "Bicycle", "bicycle", null], ["i-transportation", "Scooter or motorcycle", "two_wheeler", null], ["t-road", "Car", "car", null], ["i-information", "Internet", "internet", "high"], ["y-gold", "All of TV, computer, phone and vehicle", "assets", "high"]])}
    <p class="cv-note">Much has changed since. Toilets, gas and electricity in particular reached most homes after 2014.</p>`);
}

function work(m) {
  const c = m.city, nat = m.nation, n = nat.nation;
  const yields = nat.yields.map((y) => `<div class="cv-yield" style="--yc:${esc(y.color)}" title="${esc(y.description || "")}">
      <div class="ico">${glyph(y, 20)}</div><div class="val">${yieldValue(y, c.yields?.[y.key])}</div><div class="lbl">${esc(y.label)}</div>
      ${c.ranks?.[y.key] != null ? `<div class="rk">#${c.ranks[y.key]} <small>of ${countOf(m.cityList, y.key)}</small></div>` : ""}</div>`).join("");
  const max = Math.max(...m.inds.map((d) => Math.max(d.share, d.natShare)), 0.01);
  const rows = m.inds.map((d) => `<div class="cv-ind" title="${esc(d.label)}: ${int(d.jobs)} people">
      <span class="cv-ind-ic" style="--bg:${esc(d.color)}">${icon(d.icon, "•", { size: 13 })}</span><span class="cv-ind-n">${esc(d.short)}${lqBadge(d.lq)}</span>
      <span class="cv-ind-v">${compact(d.jobs)} <small>${pct(d.share, 0)}</small></span>${bar(d.share / max, d.lq >= 1.25 ? "#9fd76a" : "#c9a45c", d.natShare / max)}</div>`).join("");
  return section("work", "y-production", "Work", `
    <h4 class="cv-h4">Yields <span class="muted">rank among city regions</span></h4><div class="cv-yields">${yields}</div>
    <h4 class="cv-h4">What ${int(c.employed)} workers do <span class="muted">tick = India's share</span></h4><div class="cv-inds">${rows}</div>
    <div class="cv-stats">${stat("y-production", "People at work", c.work_rate, n.work_rate, pct, null)}${stat("g-people", "Women at work", c.women_work, n.women_work, pct, null)}</div>
    <p class="cv-note">Workers are people who worked at any time in the year before the Census. “All other work” is everything outside farming and household industry: the district tables do not split it further.</p>`);
}

function resources(m) {
  const list = m.sites.map((s, k) => `<button type="button" class="cv-site" data-site="${k}" title="Fly to ${esc(s.item.name)}">
      <span class="cv-med" style="--bg:${esc(s.type?.color || "#3a4a5e")}">${glyph(s.type, 16)}</span>
      <span class="cv-site-t"><b>${esc(s.item.name)}</b><small>${esc(s.type?.name || s.item.type)}</small>${s.item.detail ? `<small class="cv-site-d">${esc(s.item.detail)}</small>` : ""}</span>
      <span class="cv-site-v">${esc(resourceValue(s.item, s.type, compact))}<i aria-hidden="true">›</i></span></button>`).join("");
  const mw = m.sites.reduce((a, s) => a + (s.type?.unit === "MW" ? s.item.value || 0 : 0), 0);
  return section("resources", "resources", "Resources", m.sites.length
    ? `<p class="cv-lead">${m.sites.length} mapped site${m.sites.length === 1 ? "" : "s"}${mw ? `, ${mw >= 1000 ? `${(mw / 1000).toFixed(1)} GW` : `${Math.round(mw)} MW`} of power plants` : ""}. Click one to fly there.</p><div class="cv-sites">${list}</div>`
    : `<p class="muted cv-note">No mapped power plant, mine or famous product in this region. Only large or well-known sites are on the map.</p>`);
}

const COMPARE = {
  people: [["People", (c) => c.population, popShort], ["Literacy", (c) => c.literacy, (v) => pct(v, 0)], ["Women work", (c) => c.women_work, (v) => pct(v, 0)], ["Farm work", (c) => c.farm, (v) => pct(v, 0)]],
  homes: [["Toilet", (c) => c.toilet, (v) => pct(v, 0)], ["Gas", (c) => c.lpg, (v) => pct(v, 0)], ["Car", (c) => c.car, (v) => pct(v, 0)], ["Internet", (c) => c.internet, (v) => pct(v, 0)]],
};
export function compareTable(m, set = "people") {
  const rows = [m.city, ...m.peers], cols = COMPARE[set] || COMPARE.people;
  const max = cols.map(([, f]) => Math.max(...rows.map((c) => f(c) ?? 0)) || 1);
  return `<div class="cv-cmp" role="table" aria-label="${esc(m.city.name)} and its peers">
    <div class="cv-cmp-r cv-cmp-h" role="row"><span role="columnheader">City</span>${cols.map(([l]) => `<span role="columnheader">${esc(l)}</span>`).join("")}</div>
    ${rows.map((c, k) => `<div class="cv-cmp-r${k === 0 ? " me" : ""}" role="row">
      <span role="cell">${k === 0 ? `<b class="cv-cmp-n">${esc(c.name)}</b>` : `<button type="button" class="cv-cmp-n" data-peer="${esc(c.id)}" title="Open ${esc(c.name)}">${esc(c.name)}</button>`}<small>${esc((c.states || []).join("–"))}</small></span>
      ${cols.map(([, f, fmt], j) => `<span role="cell"><em>${f(c) == null ? "–" : esc(fmt(f(c)))}</em>${bar((f(c) ?? 0) / max[j], k === 0 ? "#ecd08e" : "#8fa6bd")}</span>`).join("")}</div>`).join("")}
  </div>`;
}
const compare = (m) => section("compare", "layers", "Compare", `
    <p class="cv-lead">The ${m.peers.length} cities closest in size. Click one to open it.</p>
    <div class="cv-seg" role="group" aria-label="Measures"><button type="button" data-set="people" aria-pressed="true">People &amp; work</button><button type="button" data-set="homes" aria-pressed="false">Homes</button></div>
    <div data-compare>${compareTable(m)}</div>`);

const footer = (m) => `<div class="cv-foot">Census of India 2011. City sizes: Census and GeoNames. Everything except the city's own population covers its home district${(m.city.counties || []).length > 1 ? "s" : ""}. <a href="#" data-pedia>Almanac ›</a></div>`;

/**
 * Scrolls the dock to a section (its tab id, e.g. "districts"). Citizens and districts arrive later and change the
 * heights above, so the section is re-aligned as they do, for up to 4 s or until the user scrolls themselves.
 */
export function goToSection(el, id) {
  const sec = el?.querySelector(`[data-sec="${id}"]`);
  if (!sec) return false;
  const align = () => {
    const nav = el.querySelector(".cv-tabs");
    el.scrollTop = Math.max(0, sec.offsetTop - (nav?.offsetHeight || 0) - 4);
    el.onscroll?.(); // the tab spy (a scroll event is not always sent for a programmatic jump)
  };
  align();
  let ro = null;
  const stop = () => {
    ro?.disconnect();
    ro = null;
    for (const t of ["wheel", "touchstart", "keydown", "pointerdown"]) el.removeEventListener(t, stop);
  };
  for (const t of ["wheel", "touchstart", "keydown", "pointerdown"]) el.addEventListener(t, stop, { passive: true });
  if (typeof ResizeObserver === "function") {
    ro = new ResizeObserver(() => { if (sec.isConnected) align(); else stop(); });
    for (const c of el.children) ro.observe(c);
  }
  setTimeout(stop, 4000);
  return true;
}

export function render(el, m, h) {
  el.classList.add("cv-dock");
  el.style.setProperty("--sc", css(m.stateRGB));
  el.innerHTML = header(m) + citizens(m) + districts(m) + homes(m) + work(m) + resources(m) + compare(m) + footer(m);
  el.scrollTop = 0;

  el.querySelector("[data-close]").onclick = () => h.onClose();
  el.querySelectorAll("[data-state]").forEach((b) => (b.onclick = () => h.onState(+b.dataset.state)));
  el.querySelector("[data-pedia]").onclick = (e) => { e.preventDefault(); h.onPedia(); };

  // Sites: hover lights the hex on the map, click flies there.
  el.querySelectorAll("[data-site]").forEach((b) => {
    const s = m.sites[+b.dataset.site];
    b.onclick = () => h.onSite(s);
    b.onmouseenter = b.onfocus = () => h.onSiteHover(s);
    b.onmouseleave = b.onblur = () => h.onSiteHover(null);
  });

  // Compare: metric sets and peer links (delegated, the table is re-rendered).
  const cmp = el.querySelector("[data-compare]");
  el.querySelectorAll("[data-set]").forEach((b) => (b.onclick = () => {
    el.querySelectorAll("[data-set]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    cmp.innerHTML = compareTable(m, b.dataset.set);
  }));
  cmp.addEventListener("click", (e) => {
    const b = e.target.closest("[data-peer]");
    if (b) h.onPeer(b.dataset.peer);
  });

  // Tabs scroll to their section; the active tab follows the scroll position.
  const nav = el.querySelector(".cv-tabs");
  const tabs = [...el.querySelectorAll("[data-tab]")];
  const secs = tabs.map((t) => el.querySelector(`[data-sec="${t.dataset.tab}"]`));
  tabs.forEach((t, k) => (t.onclick = () => {
    const top = secs[k].offsetTop - nav.offsetHeight - 4;
    el.scrollTo({ top, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }));
  const spy = () => {
    const y = el.scrollTop + nav.offsetHeight + 24;
    let k = 0;
    secs.forEach((s, j) => { if (s.offsetTop <= y) k = j; });
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4) k = secs.length - 1;
    tabs.forEach((t, j) => t.classList.toggle("on", j === k));
  };
  el.onscroll = spy;
  spy();

  // Citizens and districts arrive with their files (each loaded once, on demand).
  const czHost = el.querySelector("[data-citizens]");
  Promise.resolve(h.loadData?.("citizens")).then((data) => {
    if (!czHost.isConnected) return;
    czHost.innerHTML = citizensHtml(m, data ?? null);
    mountCitizens(czHost, m, data);
  }, () => { if (czHost.isConnected) czHost.innerHTML = citizensHtml(m, null); });
  const dHost = el.querySelector("[data-districts]");
  const typeSlot = el.querySelector("[data-ctype]");
  Promise.resolve(h.loadData?.("districts")).then((dd) => {
    if (!dHost.isConnected) return;
    dHost.innerHTML = districtsHtml(m, dd ?? null);
    typeSlot.innerHTML = badgeHtml(m, dd ?? null);
    h.onDistricts?.(dd ? cityDistricts(dd, m.city.id) : []);
  }, () => { if (dHost.isConnected) dHost.innerHTML = districtsHtml(m, null); });

  // Member counties arrive with counties.json (loaded once, on demand).
  const host = el.querySelector("[data-counties]");
  Promise.resolve(h.loadCounties()).then((data) => {
    if (host.isConnected) host.innerHTML = countiesTable(m, data);
  }, () => { if (host.isConnected) host.innerHTML = `<p class="muted cv-note">District table not available.</p>`; });
}
