// One dashboard for every themed advisor: headline tiles, a measure picker that also colours the map, state and place
// rankings, and a scatter of two measures. Each advisor is a config below; `extra` adds a section of its own.
import { esc, fin, colorScale, robustDomain } from "../core/util.js";
import { fmtValue, fmtShort, mw } from "../core/fmt.js";
import { barList, stackedBars, swatchLegend } from "../core/charts.js";
import { createScatter } from "../core/scatter.js";
import { section, tiles, segmented, selectBox, topBy, sourcesHtml } from "../core/view.js";
import { rowsHighlight, LAND_KEYS, LAND_LABEL, LAND_COLOR } from "../core/data.js";
import { glyph } from "../../../ui/icon.js";
import { compact, int, pct } from "../../../format.js";

const CENSUS = "These are Census 2011 figures, the last full census. India has changed a lot since.";
const CONFIG = {
  people: {
    measures: ["density", "urban", "sex_ratio", "under30"], scatter: ["urban", "sex_ratio"],
    tiles: (n) => [["People", compact(n.population), "counted in 2011"], ["In towns and cities", pct(n.urban, 0), "of homes"], ["Women per 1,000 men", int(n.sex_ratio)], ["Under 30", pct(n.under30, 0), "of people"]],
    caveats: [CENSUS],
  },
  work: {
    measures: ["farm", "women_work", "artisan", "work_rate"], scatter: ["farm", "women_work"],
    tiles: (n) => [["Workers", compact(n.employed), `${pct(n.work_rate, 0)} of people`], ["Farm work", pct(n.farm, 0), "of workers"], ["Artisans", pct(n.artisan), "of workers"], ["Women at work", pct(n.women_work, 0), "of women and girls"]],
    caveats: [CENSUS, "A worker is anyone who worked at some time in the year, even for a few weeks. Unpaid family work is undercounted, above all women's."],
    extra: workMix,
  },
  knowledge: {
    measures: ["literacy", "lit_gap", "graduates"], scatter: ["literacy", "graduates"],
    tiles: (n) => [["Can read and write", pct(n.literacy, 0), "of all people"], ["Literacy gap", `${(n.lit_gap * 100).toFixed(0)} points`, "men above women"], ["Graduates", pct(n.graduates), "of people (estimate)"]],
    caveats: [CENSUS, "The official literacy rate, 74% in 2011, leaves out children under 7. The figure here counts everyone, so it is lower.", "Graduates are an estimate: the source file's education counts do not add up, so only its shares are used."],
  },
  homes: {
    measures: ["assets", "electricity", "toilet", "tapwater", "lpg", "phone", "internet", "tv", "two_wheeler", "car", "bicycle"], scatter: ["literacy", "toilet"],
    tiles: (n) => [["Homes", compact(n.households)], ["Electric light", pct(n.electricity, 0)], ["Toilet at home", pct(n.toilet, 0)], ["Cooks with gas", pct(n.lpg, 0)]],
    caveats: [CENSUS, "Toilets, cooking gas and electricity reached far more homes after 2014, so today's map would look very different.", "Well-equipped homes have a television, a computer, a phone and a scooter or car. India publishes no GDP by district, so this stands in for wealth."],
  },
  land: {
    measures: ["forest", "crop", "developed"], stateKey: (k) => `land_${k}`, places: ["counties"], scatter: ["crop", "forest"], scatterLevel: "counties",
    tiles: (n, d) => LAND_KEYS.filter((k) => ["forest", "crop", "developed", "barren"].includes(k)).map((k) => [LAND_LABEL[k], pct(landShare(d, k), 0), "of India's land"]),
    sources: ["worldcover"], caveats: ["Trees include plantations and orchards. Official forest area is counted differently.", "Shares are averages over the map's hexes."],
    extra: landMix,
  },
  energy: { sources: ["gppd", "curated"], caveats: ["The plant list was last released in 2021, so newer plants are missing, above all solar and wind.", "Each type has a size threshold (see the Almanac). Totals cover the mapped plants only.", "Products and mines are a hand-picked selection."], custom: energy },
  wonders: { sources: ["unesco"], caveats: ["Sites made of many parts, such as the Western Ghats or the hill forts, are drawn at one of them."], custom: wonders },
};

const landShare = (d, k) => {
  const s = d.levels.states.rows; let a = 0, t = 0;
  for (const r of s) { const v = r.v[`land_${k}`]; if (fin(v)) { a += v * r.v.land_km2; t += r.v.land_km2; } }
  return t ? a / t : null;
};
const fmt = (f, v) => fmtValue(f.format, v, f.unit);

export async function mount(ctx) {
  const { app, data, el, link, advisor } = ctx, cfg = CONFIG[advisor.id];
  const foot = () => el.insertAdjacentHTML("beforeend", sourcesHtml(data, cfg.sources || ["census2011", "datameet"], (cfg.caveats || []).map(esc)));
  if (cfg.custom) { await cfg.custom(ctx); foot(); return { destroy() {} }; }

  const L = data.levels, dist = L.counties;
  section(el, {}).innerHTML = tiles(cfg.tiles(data.nat, data).map(([label, value, sub]) => ({ label, value: String(value), sub, color: advisor.color })));
  let key = cfg.measures.includes(ctx.params.measure) ? ctx.params.measure : cfg.measures[0], asc = false, place = (cfg.places || ["metros", "counties"])[0];
  const f0 = (k) => dist.field(k) || L.states.field(k);
  const box = section(el, { title: "Rank places by one measure", note: "The map takes the same colours. Hover a bar to find it on the map; click to go there." });
  const ctl = document.createElement("div"); ctl.className = "adv-row"; box.appendChild(ctl);
  selectBox(ctl, { label: "Measure", value: key, options: cfg.measures.map((k) => ({ value: k, label: f0(k).label })), onChange: (v) => { key = v; draw(); } });
  segmented(ctl, { label: "Order", value: "hi", options: [{ value: "hi", label: "Highest" }, { value: "lo", label: "Lowest" }], onChange: (v) => { asc = v === "lo"; draw(); } });
  const desc = document.createElement("p"); desc.className = "adv-note"; box.appendChild(desc);
  const lists = document.createElement("div"); box.appendChild(lists);
  let bars = [];
  const list = (title, level, k, n, min) => {
    const h = document.createElement("h4"); h.className = "adv-h4"; h.textContent = title; lists.appendChild(h);
    const f = level.field(k), rows = topBy(level.rows, (r) => r.v[k], { n, asc, min });
    const max = Math.max(...level.rows.map((r) => (!min || r.v.population >= min) && fin(r.v[k]) ? r.v[k] : 0));
    const b = barList(lists, { rank: true, max, rows: rows.map(({ r, v }) => ({ key: r.key, label: r.name, sub: r.sub, value: v, text: fmt(f, v), color: advisor.color, row: r })),
      onHover: (x) => link.hover(x ? rowsHighlight(level, [x.row]) : null), onClick: (x) => level.focus(x.row) });
    bars.push({ level, b });
  };
  function draw() {
    const f = f0(key);
    ctx.setLens(app.lensById.has(key) ? key : null);
    desc.textContent = f.description;
    lists.replaceChildren(); bars = [];
    list("States and union territories", L.states, cfg.stateKey ? cfg.stateKey(key) : key, 10);
    if (place === "metros") list("Cities of 5 lakh or more, by their home district", L.metros, key, 10, 5e5);
    list("Districts", dist, key, 10);
  }
  draw();
  cfg.extra?.(ctx);

  // --- two measures against each other
  const lv = L[cfg.scatterLevel || "states"], all = lv.numericFields();
  let [xk, yk] = cfg.scatter;
  const sBox = section(el, { title: "Compare two measures", note: `Each dot is a ${lv.noun}, sized by population. Drag across dots to outline them on the map.` });
  const sCtl = document.createElement("div"); sCtl.className = "adv-axes"; sBox.appendChild(sCtl);
  const opts = all.map((f) => ({ value: f.key, label: f.label, group: f.group }));
  selectBox(sCtl, { label: "Across", value: xk, options: opts, onChange: (v) => { xk = v; plot(); } });
  selectBox(sCtl, { label: "Up", value: yk, options: opts, onChange: (v) => { yk = v; plot(); } });
  const axis = (k) => { const f = lv.field(k), vs = lv.rows.map((r) => r.v[k]).filter(fin); return { label: f.label, fmt: (v) => fmtShort(f.format, v), log: vs.every((v) => v > 0) && Math.max(...vs) / Math.min(...vs) > 60 }; };
  const spec = () => ({
    height: 300, ariaLabel: `${lv.field(yk).label} against ${lv.field(xk).label}`, x: axis(xk), y: axis(yk), size: { label: "Population", fmt: int, max: lv.id === "states" ? 15 : 9, min: 2 }, color: () => advisor.color,
    points: lv.rows.map((r) => ({ key: r.key, x: r.v[xk], y: r.v[yk], s: r.v.population, label: r.name, sub: lv.id === "states" ? "" : r.sub, row: r })),
    labels: lv.id === "states" ? topBy(lv.rows, (r) => r.v.population, { n: 8 }).map((t) => t.r.key) : [],
  });
  const sc = createScatter(sBox, { ...spec(), onHover: (p) => link.hover(p ? rowsHighlight(lv, [p.row]) : null), onClick: (p) => lv.focus(p.row), onBrush: (set) => link.base(set ? rowsHighlight(lv, lv.rows.filter((r) => set.has(r.key)), { dim: true }) : null) });
  const plot = () => sc.update(spec());
  foot();
  return { onMapHover: (h) => { for (const { level, b } of bars) b.setHot(h?.cell >= 0 ? level.rowAtCell(h.cell)?.key ?? null : null); }, destroy: () => sc.destroy?.() };
}

function mix(ctx, title, note, keys, rowsOf) {
  const box = section(ctx.el, { title, note }), L = ctx.data.levels.states;
  box.insertAdjacentHTML("beforeend", swatchLegend(keys));
  stackedBars(box, { normalize: true, keys, rows: topBy(L.rows, (r) => r.v.population, { n: 20 }).map(({ r }) => ({ key: r.key, label: r.name, parts: rowsOf(r), row: r })),
    onHover: (h) => ctx.link.hover(h?.row ? rowsHighlight(L, [h.row.row || h.row]) : null), onClick: (h) => h?.row && L.focus(h.row.row || h.row) });
}
function workMix(ctx) {
  const keys = [{ key: "cultivators", label: "Cultivators", color: "#7fb04a" }, { key: "labourers", label: "Farm labourers", color: "#d8c45a" }, { key: "artisans", label: "Household industry", color: "#c06ab0" }, { key: "other", label: "All other work", color: "#5a94c8" }];
  mix(ctx, "What people do, state by state", "The 20 largest states. All other work is everything outside farming and household industry.", keys, (r) => ctx.app.data.states[r.ref].jobs);
}
function landMix(ctx) {
  const keys = LAND_KEYS.map((k) => ({ key: k, label: LAND_LABEL[k], color: LAND_COLOR[k] }));
  mix(ctx, "What covers each state", "The 20 largest states by population.", keys, (r) => Object.fromEntries(LAND_KEYS.map((k) => [k, r.v[`land_${k}`] || 0])));
}

function flyTo(app, it) { app.flyTo(it.x, it.y, Math.max(app.cam.scale, 46 / app.w.grid.R), 700); }
const spot = (it) => (it ? { cells: new Set([it.cell]), label: it.name } : null);

async function energy(ctx) {
  const { app, data, el, link, advisor } = ctx, items = data.items, types = [...data.typeById.values()], L = data.levels.states;
  ctx.setShowResources(true); ctx.setLens(null);
  const plants = items.filter((i) => data.typeById.get(i.type).unit === "MW"), total = plants.reduce((a, i) => a + i.value, 0);
  section(el, {}).innerHTML = tiles([{ label: "Mapped power", value: mw(total), sub: `${plants.length} large plants` }, { label: "Largest", value: mw(Math.max(...plants.map((p) => p.value))), sub: plants.reduce((a, b) => (b.value > a.value ? b : a)).name }, { label: "Mines and products", value: String(items.length - plants.length), sub: "hand-picked" }].map((t) => ({ ...t, color: advisor.color })));
  const box = section(el, { title: "Pick a resource", note: "The map shows only that type. Click a site to fly there." });
  const list = document.createElement("div");
  selectBox(box, { label: "Type", value: "", options: [{ value: "", label: "Everything" }, ...types.map((t) => ({ value: t.id, label: t.name, group: t.unit ? "Power plants" : t.category === "agri" ? "Famous products" : "Mines and wells" }))], onChange: draw });
  box.appendChild(list);
  function draw(id) {
    ctx.setResourceFilter(id ? new Set([id]) : null);
    list.replaceChildren();
    const show = id ? items.filter((i) => i.type === id) : plants;
    barList(list, { rows: [...show].sort((a, b) => (b.value ?? 0) - (a.value ?? 0)).slice(0, 25).map((it, k) => ({ key: String(k), label: it.name, sub: it.state, value: it.value ?? 0, text: it.value != null ? mw(it.value) : "", color: data.typeById.get(it.type).color, icon: glyph(data.typeById.get(it.type), 14), it })), onHover: (r) => link.hover(spot(r?.it)), onClick: (r) => flyTo(app, r.it) });
  }
  draw("");
  const s = section(el, { title: "Mapped power by state" });
  barList(s, { rank: true, rows: topBy(L.rows, (r) => r.v.energy_mw || null, { n: 12 }).map(({ r, v }) => ({ key: r.key, label: r.name, value: v, text: mw(v), color: advisor.color, row: r })), onHover: (x) => link.hover(x ? rowsHighlight(L, [x.row]) : null), onClick: (x) => L.focus(x.row) });
}

async function wonders(ctx) {
  const { app, data, el, link, advisor } = ctx, file = await app.loadData("wonders"), L = data.levels.states, list = file?.wonders || [];
  ctx.setLens(null);
  section(el, {}).innerHTML = tiles([{ label: "World Heritage sites", value: String(list.length) }, { label: "Natural", value: String(list.filter((w) => w.kind === "natural").length) }, { label: "First listed", value: String(Math.min(...list.map((w) => w.metrics.designated))) }].map((t) => ({ ...t, color: advisor.color })));
  const box = section(el, { title: "Every site, by year of listing", note: "Click one to fly there." });
  barList(box, { compact: true, max: 1, rows: [...list].sort((a, b) => a.metrics.designated - b.metrics.designated || a.rank - b.rank).map((w) => ({ key: w.id, label: w.name, sub: w.state, value: 0, text: String(w.metrics.designated), w })), onHover: (r) => link.hover(spot(r?.w)), onClick: (r) => flyTo(app, r.w) });
  const s = section(el, { title: "Sites by state" });
  barList(s, { rows: topBy(L.rows, (r) => r.v.wonders || null, { n: 30 }).map(({ r, v }) => ({ key: r.key, label: r.name, value: v, text: String(v), color: advisor.color, row: r })), onHover: (x) => link.hover(x ? rowsHighlight(L, [x.row]) : null), onClick: (x) => L.focus(x.row) });
}
