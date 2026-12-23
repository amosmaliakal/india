// The advisors' data model: three "levels" (states, cities, districts) of rows with typed fields, plus the links
// between rows and the hex map (row → highlight, cell → row). Built once from app.data (counties.json = districts).
//   level = {id, label, noun, rows, fields, field(key), value(row, key), highlight(rows, opts), rowAtCell(cell), focus(row), byKey}
//   row   = {key, name, sub, level, ref, v: {fieldKey: value}}
//   field = {key, label, format, unit, higher_is, source, description, lens, group}
import { frameBox } from "./frame.js";

export const LAND_KEYS = ["forest", "crop", "grass", "shrub", "wetland", "developed", "barren", "ice"];
export const LAND_LABEL = { forest: "Trees", crop: "Cropland", grass: "Grassland", shrub: "Scrub", wetland: "Wetland", developed: "Built-up", barren: "Bare ground", ice: "Snow & ice" };
export const LAND_COLOR = { forest: "#3f7a3a", crop: "#d2c457", grass: "#a3b45a", shrub: "#c9a874", wetland: "#4f9a86", developed: "#a08aa4", barren: "#8f8272", ice: "#dbe7ef" };

const GROUP = {
  population: "People", land_km2: "People", density: "People", urban: "People", sex_ratio: "People", under30: "People",
  farm: "Work", women_work: "Work", artisan: "Work", work_rate: "Work", literacy: "Knowledge", lit_gap: "Knowledge", graduates: "Knowledge",
  forest: "Land", crop: "Land", developed: "Land", name: "Name", state: "Name", metro: "Name",
};
export const SKIP = new Set(["geoid", "name", "state", "population", "land_km2", "forest", "crop", "developed", "cbsa", "cell"]);

export function buildData(app) {
  const { cities = [], states = [], nation = {}, counties, resources, sources = [] } = app.data;
  const w = app.w, grid = w.grid, owner = w.raw.owner, districtOf = w.raw.county || [];
  const stateCells = new Map(), countyCells = new Map();
  const push = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  for (let i = 0; i < grid.size; i++) {
    if (!(owner[i] >= 0)) continue;
    push(stateCells, owner[i], i);
    if (districtOf[i] >= 0) push(countyCells, districtOf[i], i);
  }
  const cellMetro = new Map();
  for (let k = cities.length - 1; k >= 0; k--) for (const cell of cities[k].footprint || []) cellMetro.set(cell, cities[k]);
  for (const c of cities) if (c.cell != null) cellMetro.set(c.cell, c);

  const F = (key, label, format, o = {}) => ({ key, label, format, unit: null, higher_is: "neutral", source: "census2011", description: "", lens: app.lensById?.has(key) ? key : null, group: GROUP[key] || "Homes", ...o });
  // Census measures shared by all three levels (their definitions are the district file's).
  const shared = (counties?.fields || []).filter((f) => !SKIP.has(f.key)).map((f) => F(f.key, f.label, f.format, { unit: f.unit, higher_is: f.higher_is, source: f.source, description: f.description }));
  const yields = (nation.yields || []).map((y) => F(`y_${y.key}`, y.label, "int", { unit: y.unit, group: "Yields", description: y.description }));
  const measures = (o) => ({ ...Object.fromEntries(shared.map((f) => [f.key, o[f.key] ?? null])), ...Object.fromEntries((nation.yields || []).map((y) => [`y_${y.key}`, o.yields?.[y.key] ?? null])) });
  const pop = F("population", "Population", "int", { unit: "people", description: "People counted in 2011.", lens: "density" });
  const area = F("land_km2", "Area", "km2", { unit: "km²", source: "datameet", description: "Area of the mapped outline." });
  const power = F("energy_mw", "Mapped power", "mw", { unit: "MW", source: "gppd", group: "Energy", description: "Capacity of the large power plants on the map, not the whole fleet." });

  const mwByCity = new Map(), typeById = new Map((resources?.types || []).map((t) => [t.id, t])), items = resources?.items || [];
  for (const it of items) if (it.cbsa && typeById.get(it.type)?.unit === "MW") mwByCity.set(it.cbsa, (mwByCity.get(it.cbsa) || 0) + it.value);

  // --- states
  const stateRows = states.map((s, idx) => ({ key: s.abbr, name: s.name, sub: s.ut ? "UT" : "", level: "states", ref: idx,
    v: { name: s.name, population: s.population, ...measures(s), land_km2: s.land_km2, ...Object.fromEntries(LAND_KEYS.map((k) => [`land_${k}`, s.land?.[k] ?? null])), energy_mw: s.energy_mw, wonders: s.wonders } }));
  const landFields = LAND_KEYS.map((k) => F(`land_${k}`, LAND_LABEL[k], "pct", { unit: "share of land", source: "worldcover", group: "Land", description: "Mean over the state's hexes, from 2021 satellite images.", lens: { forest: "forest", crop: "crop", developed: "developed" }[k] || null }));
  const statesL = makeLevel({
    id: "states", label: "States", noun: "state", rows: stateRows,
    fields: [F("name", "State", "text"), pop, ...shared, ...yields, area, ...landFields, power, F("wonders", "World Heritage sites", "int", { source: "unesco", group: "Culture", description: "UNESCO World Heritage properties drawn in the state." })],
    highlight: (rows) => ({ states: new Set(rows.map((r) => r.ref)) }),
    rowAtCell: (cell) => (owner[cell] >= 0 ? stateRows[owner[cell]] || null : null),
    focus: (row) => app.selectState(row.ref, { fly: true }),
    cellsOf: (row) => stateCells.get(row.ref) || [],
  });

  // --- cities (each with its home district or districts)
  const metroRows = cities.map((c) => ({ key: c.id, name: c.name, sub: c.states.join("–"), level: "metros", ref: c,
    v: { name: c.name, states: c.states.join("–"), population: c.population, region_pop: c.region_pop, ...measures(c), energy_mw: mwByCity.get(c.id) ?? 0 } }));
  const metroByCity = new Map(metroRows.map((r) => [r.ref, r]));
  const metros = makeLevel({
    id: "metros", label: "Cities", noun: "city", rows: metroRows,
    fields: [F("name", "City", "text"), F("states", "State", "text", { group: "Name" }), { ...pop, label: "City population", description: "The city's or town's own population." }, F("region_pop", "Region population", "int", { unit: "people", group: "People", description: "People in the city's home district or districts. Every other column covers this region." }), ...shared, ...yields, power],
    highlight: (rows, o = {}) => {
      const cells = new Set();
      for (const r of rows) for (const c of r.ref.footprint || [r.ref.cell]) cells.add(c);
      return { cells, cities: rows.length <= (o.ringMax ?? 30) ? new Set(rows.map((r) => r.key)) : undefined };
    },
    rowAtCell: (cell) => { const c = cellMetro.get(cell); return c ? metroByCity.get(c) : null; },
    focus: (row) => app.selectCity(row.ref, { fly: true }),
    cellsOf: (row) => row.ref.footprint || [row.ref.cell],
  });

  // --- districts
  let districts = null;
  if (counties) {
    const cityName = new Map(cities.map((c) => [c.id, c.name]));
    const worldIdx = new Map((w.raw.counties || []).map((c, k) => [c.geoid, k]));
    const rows = counties.rows.map((r) => {
      const v = Object.fromEntries(counties.columns.map((k, j) => [k, r[j]]));
      v.metro = v.cbsa ? cityName.get(v.cbsa) || null : null;
      return { key: v.geoid, name: v.name, sub: v.state, level: "counties", ref: worldIdx.get(v.geoid), v };
    });
    const byWorld = new Map(rows.map((r) => [r.ref, r]));
    const cellsOf = (r) => countyCells.get(r.ref) || [r.v.cell]; // a district smaller than a hex borrows the nearest one
    districts = makeLevel({
      id: "counties", label: "Districts", noun: "district", rows,
      fields: [F("name", "District", "text"), F("state", "State", "text"), F("metro", "City", "text", { source: "geonames", description: "The city region the district belongs to." }), pop, ...shared, area,
        ...["forest", "crop", "developed"].map((k) => { const f = counties.fields.find((x) => x.key === k); return F(k, f.label, f.format, { unit: f.unit, source: f.source, description: f.description }); })],
      highlight: (rs) => ({ cells: new Set(rs.flatMap(cellsOf)) }),
      rowAtCell: (cell) => byWorld.get(districtOf[cell]) || null,
      focus: (row) => {
        const cs = cellsOf(row), xs = cs.map((c) => grid.cx(c)), ys = cs.map((c) => grid.cy(c)), R = grid.R * 6;
        frameBox(app, { x0: Math.min(...xs) - R, y0: Math.min(...ys) - R, x1: Math.max(...xs) + R, y1: Math.max(...ys) + R }, { pad: 24, maxScale: 2.4 });
      },
      cellsOf,
    });
  }
  const src = new Map(sources.map((s) => [s.id, s]));
  return { app, nation, nat: nation.nation || {}, levels: { states: statesL, metros, counties: districts }, items, typeById, source: (id) => src.get(id) || null };
}

function makeLevel(def) {
  const fieldByKey = new Map(def.fields.map((f) => [f.key, f]));
  return { ...def, byKey: new Map(def.rows.map((r) => [r.key, r])), field: (k) => fieldByKey.get(k) || null, value: (row, k) => row.v[k] ?? null, numericFields: () => def.fields.filter((f) => f.format !== "text") };
}

/** The highlight for a set of rows of one level (gold outline, other land dimmed when asked). */
export function rowsHighlight(level, rows, opts = {}) {
  if (!level || !rows?.length) return null;
  const one = rows.length === 1 ? rows[0] : null;
  return { ...level.highlight(rows, opts), dimOthers: !!opts.dim, color: opts.color, label: opts.label ?? (one ? `${one.name}${one.sub && one.level !== "states" ? `, ${one.sub}` : ""}` : "") };
}
