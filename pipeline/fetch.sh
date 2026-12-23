#!/usr/bin/env bash
# Download the public inputs of build.py into one folder:  pipeline/fetch.sh raw
# Land cover is separate (pipeline/landcover.py). These are "latest" files, so upstream updates can change the output.
set -euo pipefail
RAW=${1:?usage: fetch.sh RAW}
mkdir -p "$RAW/elev"
cd "$RAW"
get() { curl -sSfL --retry 3 -o "$2" "$1" && echo "got $2"; }

NE=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
for f in ne_10m_admin_0_countries_ind ne_10m_lakes ne_10m_rivers_lake_centerlines ne_10m_roads ne_10m_railroads; do
  get "$NE/$f.geojson" "$f.geojson"
done
get https://raw.githubusercontent.com/nishusharma1608/India-Census-2011-Analysis/master/india-districts-census-2011.csv census2011.csv
get https://raw.githubusercontent.com/wri/global-power-plant-database/master/output_database/global_power_plant_database.csv gppd.csv
get https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/airports.csv airports.csv

[ -d dm ] || git clone -q --depth 1 --filter=blob:none --no-checkout https://github.com/datameet/maps.git dm
git -C dm sparse-checkout set --no-cone 'Districts/Census_2011/*' 'States/*' 'LICENSE' 'README.md'
git -C dm checkout -q

# Terrain: terrarium tiles, zoom 6, x 40-53, y 23-32
for x in $(seq 40 53); do for y in $(seq 23 32); do echo "$x $y"; done; done |
  xargs -P 12 -L1 sh -c 'curl -sSf --retry 3 -o elev/$0_$1.png https://s3.amazonaws.com/elevation-tiles-prod/terrarium/6/$0/$1.png'
echo "done: $(ls elev | wc -l) elevation tiles"
