// City View "Districts": what the city region specialises in (districts.json), as strategy-game districts.
//   cityDistricts(ddata, id) → [district]   strongest first, with what the dock and the map plaques need
//   badgeOf(ddata, id) → {label, text, color, icon, district} | null | undefined   the city-type badge
//   districtsHtml(m, ddata), badgeHtml(m, ddata) → HTML
import { esc, pct } from "../../format.js";
import { icon } from "../../ui/icon.js";

const SHORT = { granary: "Granary", industrial_zone: "Industry", campus: "Campus", commercial_hub: "Commerce", artisan_quarter: "Artisans", harbor: "Harbour", aerodrome: "Aerodrome", heritage: "Heritage" };

const catCache = new WeakMap();
function catalog(ddata) {
  let m = catCache.get(ddata);
  if (!m) catCache.set(ddata, (m = new Map((ddata?.catalog || []).map((c) => [c.id, c]))));
  return m;
}

export function cityDistricts(ddata, id) {
  const cat = catalog(ddata);
  return (ddata?.cities?.[id]?.districts || []).map((d) => {
    const c = cat.get(d.id) || {};
    return { ...d, name: c.name || d.id, short: SHORT[d.id] || c.name || d.id, color: c.color || "#5a6a7a", icon: c.icon, emoji: "◆", cat: c, mapLq: d.lq ?? null };
  });
}

export function badgeOf(ddata, id) {
  if (!ddata) return ddata; // undefined (loading) or null (missing)
  const row = ddata.cities?.[id];
  if (!row) return null;
  if (!row.badge) return { label: "Balanced", text: "Nothing stands far above the national share", color: "#6a7484", icon: null, district: null };
  const c = catalog(ddata).get(row.badge.district) || {};
  return { ...row.badge, text: c.description || "", color: c.color || "#6a7484", icon: c.icon };
}

export function badgeHtml(m, ddata) {
  const b = badgeOf(ddata, m.city.id);
  if (!b) return "";
  return `<span class="cv-type${b.district ? "" : " plain"}" style="--tc:${esc(b.color)}" title="City type: ${esc(b.text || b.label)}">
    <span class="cv-type-ic">${icon(b.icon, "◆", { size: 13 })}</span>${esc(b.label)}</span>`;
}

function card(d) {
  const c = d.cat;
  const facts = d.share != null
    ? `<div class="cv-dc-f"><div><span>Here</span><b>${pct(d.share)}</b><small>${esc(c.phrase || "")}</small></div><div><span>India</span><b>${pct(d.nat)}</b><small>national share</small></div></div>`
    : d.site ? `<p class="cv-dc-sub"><b>${esc(d.site)}</b></p>` : "";
  return `<div class="cv-dc" style="--dc:${esc(d.color)}">
    <div class="cv-dc-h"><span class="cv-dc-hex">${icon(d.icon, d.emoji, { size: 18 })}</span>
      <div class="cv-dc-t"><b>${esc(d.name)}</b><small>${esc(c.description || "")}</small></div>
      ${d.lq != null ? `<span class="cv-lq hi" title="The share here is ${d.lq.toFixed(2)} times the national share">×${d.lq.toFixed(1)}</span>` : ""}</div>${facts}</div>`;
}

export function districtsHtml(m, ddata) {
  if (ddata === undefined) return `<p class="muted cv-note">Loading districts…</p>`;
  if (!ddata) return `<p class="muted cv-note">District data is not available.</p>`;
  const list = cityDistricts(ddata, m.city.id);
  return `${list.length ? `<div class="cv-dcs">${list.map(card).join("")}</div>`
    : `<p class="cv-lead">Nothing here stands far above the national share, so no district is built.</p>`}
    <div class="cv-schematic"><p><b>◆ On the map</b> each district stands on a hex near the city. The positions are only a drawing: they show what the region specialises in, not where it happens.</p></div>
    <details class="cv-more cv-rule"><summary>How districts are chosen</summary><p>${esc(ddata.rule?.text || "")}</p></details>`;
}
