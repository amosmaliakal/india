// Hover tooltips for the map-art layers (HTML strings; every data value is escaped).
import { esc } from "../../format.js";

const muted = (s) => `<span class="muted">${s}</span>`;
const stateName = (m, abbr) => m.w.raw.states.find((s) => s.abbr === abbr)?.name || abbr || "";
const HUB = { L: "Large airport", M: "Medium airport", S: "Small airport" };

export const tips = {
  port: (p, m) => `<b>${esc(p.name)}</b> ${muted(esc(stateName(m, p.state)))}<br>One of India's 12 major ports`,
  airport: (a, m) => `<b>${esc(a.id)} · ${esc(a.name)}</b> ${muted(esc(stateName(m, a.state)))}<br>${esc(HUB[a.hub] || "Airport")} with scheduled flights`,
  wonder: (x, m) => `<b>${esc(x.name)}</b> ${muted(esc(stateName(m, x.state)))}<br>UNESCO World Heritage since ${esc(x.metrics?.designated)}${x.kind === "natural" ? " · natural site" : ""}`,
};
