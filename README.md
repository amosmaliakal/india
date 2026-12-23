# India as a strategy game

The real India drawn like a 4X strategy map: hex terrain, cities with yields, lenses, resources, wonders and advisor
dashboards. It is a map you explore; it has no turns or goals yet.

Adapted from [usaciv](https://karpathy.ai/usaciv/) by Andrej Karpathy (MIT, see `LICENSE`). Not affiliated with that
project or with the Government of India.

## Run it

Plain HTML, CSS and ES modules; no build step for the page.

    python3 -m http.server -d web 8000

## Rebuild the data

`web/data/*.json` is built from public files that are downloaded into one folder (`raw/`, not committed):

    pip install -r pipeline/requirements.txt
    pipeline/fetch.sh raw                    # every download except land cover
    python pipeline/landcover.py raw         # land cover -> raw/cover.npy
    python pipeline/build.py raw             # everything -> web/data/

`raw/` holds:

| Path in `raw/` | What | Source | Licence |
|---|---|---|---|
| `census2011.csv` | Census 2011 district table (`india-districts-census-2011.csv`) | github.com/nishusharma1608/India-Census-2011-Analysis | Government data; compiler states no licence |
| `dm/Districts/Census_2011/2011_Dist.*`, `dm/States/Admin2.*` | District and state outlines | github.com/datameet/maps | CC BY 2.5 IN, CC BY 4.0 |
| `elev/{x}_{y}.png` | Terrarium elevation tiles, zoom 6, x 40-53, y 23-32 | registry.opendata.aws/terrain-tiles | Open data, attribution |
| (read by landcover.py) | ESA WorldCover 2021 v200 | esa-worldcover.org | CC BY 4.0 |
| `ne_10m_admin_0_countries_ind.geojson`, `ne_10m_lakes.geojson`, `ne_10m_rivers_lake_centerlines.geojson`, `ne_10m_roads.geojson`, `ne_10m_railroads.geojson` | Neighbours, water, transport | naturalearthdata.com | Public domain |
| `gppd.csv` | Global Power Plant Database v1.3.0 | github.com/wri/global-power-plant-database | CC BY 4.0 |
| `airports.csv` | OurAirports | ourairports.com/data | Public domain |

GeoNames town positions (CC BY 4.0) come from the `geonamescache` package.

## Limits

- **People data is from 2011**, the last full census. Toilets, gas, power and phones have spread widely since.
- **No GDP.** India publishes none by district. "Gold" is the number of homes with a TV, computer, phone and vehicle.
- **Graduates are an estimate.** The source file's education counts do not add up, so only its shares are used.
- A city's population is its own; every other city number covers its home district(s).
- Entered by hand (`pipeline/curated.py`): the 52 big urban agglomerations' populations, ten corrected towns, UNESCO
  site positions, famous products and mines, and the 12 major ports. They were not checked against a fetched source.
- The power plant list was last released in 2021.
- Religion, military sites, trade flows and disasters are not mapped.
- Boundaries follow the Government of India's official map.
