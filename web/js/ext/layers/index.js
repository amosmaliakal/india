// Map-art extension: highways, railways, ports, airports and wonders, each a static layer drawn into the cached map,
// with a switch in the "Map" menu. Data: infrastructure.json and wonders.json, loaded right after the first frame.
import { createModel } from "./model.js";
import { makeLayers } from "./layers.js";
import { tips } from "./tips.js";

const TOGGLES = [
  { id: "roads", label: "Roads", icon: "t-road", def: true, title: "Highways (Natural Earth, as map art)" },
  { id: "rail", label: "Railways", icon: "t-rail", def: true, title: "Main and secondary rail lines (Natural Earth, as map art)" },
  { id: "hubs", label: "Ports & airports", icon: "d-harbor", def: true, title: "The 12 major ports, and airports with scheduled flights" },
  { id: "wonders", label: "Wonders", icon: "w-landmark", def: true, title: "UNESCO World Heritage sites" },
];

export function install(app) {
  const model = createModel(app.w);
  const on = Object.fromEntries(TOGGLES.map((t) => [t.id, t.def]));
  const layers = makeLayers(model, on, { tips, app });
  for (const l of layers) app.registerStaticLayer(l);

  for (const t of TOGGLES) {
    app.ui.addMapToggle({
      id: t.id, label: t.label, icon: t.icon, title: t.title, default: t.def,
      get: () => on[t.id],
      set: (v) => {
        on[t.id] = !!v;
        app.requestDraw();
      },
    });
  }

  const apply = (name, data) => {
    model.setData(name, data);
    app.requestDraw();
  };
  for (const name of ["infrastructure", "wonders"]) {
    if (app.data[name] !== undefined) apply(name, app.data[name]);
    else app.loadData(name).then((d) => apply(name, d), (err) => console.warn(`map layers: ${name} failed to load`, err));
  }

  // For debugging and the gallery: the model and switches.
  app.mapArt = { model, on, layers };
}
