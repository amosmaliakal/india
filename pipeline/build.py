"""indiaciv data build: raw public files → web/data/*.json.   python pipeline/build.py RAW_DIR
Needs numpy, pillow, shapely, rasterio, pyshp, geonamescache. See README.md for where RAW_DIR's files come from."""
import csv, json, math, sys, unicodedata
from collections import Counter, defaultdict
from pathlib import Path
import numpy as np, shapefile, geonamescache
from PIL import Image
from rasterio.features import rasterize
from rasterio.transform import from_origin
from shapely.geometry import shape, Point, box
from shapely.ops import transform as shp_transform
sys.path.insert(0, str(Path(__file__).parent))
from curated import *

RAW, OUT = Path(sys.argv[1]), Path(__file__).parent.parent / "web" / "data"
OUT.mkdir(exist_ok=True)
R, MARGIN, MARGIN_X, S3 = 20.0, 170.0, 1550.0, math.sqrt(3)  # wide sides so a landscape screen has no hard map edge
def write(name, o):
    (OUT / name).write_text(json.dumps(o, ensure_ascii=False, separators=(",", ":"), allow_nan=False)); print(f"  {name:22} {(OUT/name).stat().st_size/1e3:7.0f} kB")
def rnd(v, d=4): return None if v is None or not math.isfinite(v) else round(float(v), d)
def deaccent(s): return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c)).replace("’", "'")

# --- projection: spherical Albers, standard parallels 12° and 32°, centred on 82.5° E ------------------------------------
RE = 6371.0088
p1, p2, p0, L0 = map(math.radians, (12, 32, 22, 82.5))
n_ = (math.sin(p1) + math.sin(p2)) / 2; C_ = math.cos(p1) ** 2 + 2 * n_ * math.sin(p1); rho0 = RE * math.sqrt(C_ - 2 * n_ * math.sin(p0)) / n_
def albers(lon, lat):
    rho = RE * np.sqrt(C_ - 2 * n_ * np.sin(np.radians(lat))) / n_; th = n_ * (np.radians(lon) - L0)
    return rho * np.sin(th), rho0 - rho * np.cos(th)
def inverse(x, y):
    dy = rho0 - y; rho = np.hypot(x, dy); th = np.arctan2(x, dy)
    return np.degrees(L0 + th / n_), np.degrees(np.arcsin(np.clip((C_ - (rho * n_ / RE) ** 2) / (2 * n_), -1, 1)))

print("boundaries")
sf = shapefile.Reader(str(RAW / "dm/States/Admin2"))
st_geo = sorted(((STATES[r.record[0]], shape(r.shape.__geo_interface__).buffer(0)) for r in sf.shapeRecords()), key=lambda t: t[0][1])
xs, ys = [], []
for _, g in st_geo:
    for poly in getattr(g, "geoms", [g]):
        x, y = albers(*np.array(poly.exterior.coords)[:, :2].T); xs += [x.min(), x.max()]; ys += [y.min(), y.max()]
MX, MY = min(xs), max(ys)
W, H = max(xs) - MX + 2 * MARGIN_X, MY - min(ys) + 2 * MARGIN
def proj(lon, lat): x, y = albers(np.asarray(lon, float), np.asarray(lat, float)); return x - MX + MARGIN_X, MY - y + MARGIN
def unproj(x, y): return inverse(np.asarray(x) + MX - MARGIN_X, MY + MARGIN - np.asarray(y))
def pgeom(g):
    import warnings
    with warnings.catch_warnings(): warnings.simplefilter('ignore'); return shp_transform(lambda x, y, z=None: proj(x, y), g).buffer(0)

cols, rows = math.ceil(W / (S3 * R)) + 1, math.ceil(H / (1.5 * R)) + 1
N = cols * rows
ci = np.arange(N); CX = S3 * R * (ci % cols + 0.5 * ((ci // cols) & 1)); CY = 1.5 * R * (ci // cols)
def cell_at(x, y):
    q, r = (S3 / 3 * x - y / 3) / R, (2 / 3 * y) / R
    a, c = q, r; b = -a - c; ra, rb, rc = (math.floor(v + 0.5) for v in (a, b, c)); da, db, dc = abs(ra - a), abs(rb - b), abs(rc - c)
    if da > db and da > dc: ra = -rb - rc
    elif db <= dc: rc = -ra - rb
    row, col = rc, ra + (rc - (rc & 1)) // 2
    return row * cols + col if 0 <= col < cols and 0 <= row < rows else -1
NB = (((1, 0), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1)), ((1, 0), (1, 1), (0, 1), (-1, 0), (0, -1), (1, -1)))
def nbrs(i):
    c, r = i % cols, i // cols
    return [(r + dr) * cols + c + dc for dc, dr in NB[r & 1] if 0 <= c + dc < cols and 0 <= r + dr < rows]
print(f"  grid {cols}x{rows} = {N} hexes of {R:g} km")

# --- districts of Census 2011 ------------------------------------------------------------------------------------------------
cen = {int(r["District code"]): r for r in csv.DictReader(open(RAW / "census2011.csv", encoding="utf-8-sig"))}
g_ = lambda r, k: int(float(r[k]))
FIX = {"NCT OF DELHI": "", "Bangalore": "Bengaluru Urban", "Bangalore Rural": "Bengaluru Rural", "Allahabad": "Prayagraj (Allahabad)", "Mysore": "Mysuru", "Gurgaon": "Gurugram", "Leh(Ladakh)": "Leh", "PONDICHERRY": "Puducherry", "Pondicherry": "Puducherry",
       "Barddhaman": "Bardhaman", "Haora": "Howrah", "Hugli": "Hooghly", "Darjiling": "Darjeeling", "Maldah": "Malda", "Koch Bihar": "Cooch Behar", "Puruliya": "Purulia", "Shimoga": "Shivamogga", "Belgaum": "Belagavi", "Gulbarga": "Kalaburagi", "Bellary": "Ballari", "Bijapur": "Bijapur", "Tumkur": "Tumakuru", "Aurangabad": "Aurangabad", "Baleshwar": "Balasore"}
D, geo = [], {}
for sr in shapefile.Reader(str(RAW / "dm/Districts/Census_2011/2011_Dist")).shapeRecords():
    code = int(sr.record["censuscode"] or 0); geo[code] = shape(sr.shape.__geo_interface__).buffer(0)
assert set(cen) == set(geo) - {0}, (set(cen) ^ set(geo))
RAWK = {"population": "Population", "male": "Male", "female": "Female", "literate": "Literate", "lit_m": "Male_Literate", "lit_f": "Female_Literate", "workers": "Workers", "w_f": "Female_Workers",
        "cultivators": "Cultivator_Workers", "labourers": "Agricultural_Workers", "artisans": "Household_Workers", "other": "Other_Workers", "u30": "Age_Group_0_29", "a30": "Age_Group_30_49", "a50": "Age_Group_50",
        "hh_rural": "Rural_Households", "hh_urban": "Urban_Households", "electric": "Housholds_with_Electric_Lighting", "lpg": "LPG_or_PNG_Households", "toilet": "Having_latrine_facility_within_the_premises_Total_Households",
        "tap": "Main_source_of_drinking_water_Tapwater_Households", "internet": "Households_with_Internet", "phone": "Households_with_Telephone_Mobile_Phone", "tv": "Households_with_Television", "bike2": "Households_with_Scooter_Motorcycle_Moped",
        "car": "Households_with_Car_Jeep_Van", "cycle": "Households_with_Bicycle", "assets": "Households_with_TV_Computer_Laptop_Telephone_mobile_phone_and_Scooter_Car"}
HHS = ["Household_size_1_person_Households", "Household_size_2_persons_Households", "Household_size_3_to_5_persons_Households", "Household_size_6_8_persons_Households", "Household_size_9_persons_and_above_Households"]
for code in sorted(cen):
    r = cen[code]; nm = r["District name"].strip(); st = CENSUS_STATE[r["State name"].strip()]
    if st == "AP" and nm in TELANGANA: st = "TG"
    if st == "JK" and nm in LADAKH: st = "LA"
    b = {k: g_(r, c) for k, c in RAWK.items()}; b["hh"] = sum(g_(r, k) for k in HHS)
    # the file's education counts are scaled wrongly per district (0.74–1.49× the literate count): use shares, rescaled to literates
    le = g_(r, "Literate_Education"); k = b["literate"] / le
    lv = {"primary": g_(r, "Below_Primary_Education") + g_(r, "Primary_Education") + g_(r, "Other_Education"), "school": g_(r, "Middle_Education") + g_(r, "Secondary_Education"), "higher": g_(r, "Higher_Education"), "graduate": g_(r, "Graduate_Education")}
    b.update({f"e_{a}": v * k for a, v in lv.items()})
    pg = pgeom(geo[code]); b["km2"] = pg.area
    D.append({"code": code, "geoid": f"{code:03d}", "raw_name": nm, "name": " ".join((FIX.get(nm, nm.title() if nm.isupper() else nm) or nm).split()).replace(" AND ", " and "), "state": st, "b": b, "pg": pg, "g": geo[code]})
tg = {d["raw_name"] for d in D if d["state"] == "TG"}; assert tg == TELANGANA, tg ^ TELANGANA
assert sum(d["state"] == "LA" for d in D) == 2
bycode = {d["code"]: k for k, d in enumerate(D)}
assert sum(d["b"]["population"] for d in D) == 1210854977

def metrics(b):
    q = lambda a, c: b[a] / b[c] if b.get(c) else None
    m = {"density": q("population", "km2"), "urban": b["hh_urban"] / (b["hh_urban"] + b["hh_rural"]) if b["hh_urban"] + b["hh_rural"] else None, "sex_ratio": 1000 * b["female"] / b["male"], "under30": q("u30", "population"), "over50": q("a50", "population"),
         "work_rate": q("workers", "population"), "women_work": q("w_f", "female"), "farm": (b["cultivators"] + b["labourers"]) / b["workers"], "artisan": q("artisans", "workers"), "nonfarm": q("other", "workers"),
         "literacy": q("literate", "population"), "lit_gap": b["lit_m"] / b["male"] - b["lit_f"] / b["female"], "graduates": q("e_graduate", "population")}
    m.update({k: q(k2, "hh") for k, k2 in dict(electricity="electric", toilet="toilet", tapwater="tap", lpg="lpg", internet="internet", phone="phone", tv="tv", two_wheeler="bike2", car="car", bicycle="cycle", assets="assets").items()})
    return m
def add(bs):
    t = defaultdict(float)
    for b in bs:
        for k, v in b.items(): t[k] += v
    return dict(t)
def yields(b): return {"food": round(b["cultivators"] + b["labourers"]), "production": round(b["other"]), "gold": round(b["assets"]), "science": round(b["e_graduate"]), "culture": round(b["artisans"])}
JOBK = {"other": "other", "labourers": "labourers", "cultivators": "cultivators", "artisans": "artisans"}
def economy(b):
    m = metrics(b)
    return {"employed": round(b["workers"]), "yields": yields(b), "jobs": {k: round(b[v]) for k, v in JOBK.items()}, "households": round(b["hh"]), **{k: rnd(v, 2 if k in ("density", "sex_ratio") else 4) for k, v in m.items()}}

print("hexes")
RES = 2.0; rw, rh = math.ceil(W / RES), math.ceil(H / RES); tf = from_origin(0, 0, RES, -RES)
def ras(shapes, fill=-1): return rasterize(shapes, (rh, rw), fill=fill, transform=tf, dtype="int32")
codes = [c for (c, _), _ in st_geo]; sidx = {c: k for k, c in enumerate(codes)}
Rst = ras([(pgeom(g), k) for k, (_, g) in enumerate(st_geo)])
Rd = ras([(d["pg"], k) for k, d in enumerate(D)] + [(pgeom(geo[0]), len(D))])
vw = box(40, -8, 125, 50)
def feats(f): return json.load(open(RAW / f"{f}.geojson"))["features"]
fo = [shape(f["geometry"]).buffer(0).intersection(vw) for f in feats("ne_10m_admin_0_countries_ind") if (f["properties"].get("ADM0_A3") or f["properties"].get("adm0_a3")) != "IND"]
Rfo = ras([(pgeom(g), 1) for g in fo if not g.is_empty], 0)
lk = [shape(f["geometry"]).buffer(0) for f in feats("ne_10m_lakes")]
lk = [g for g in lk if g.intersects(vw) and g.area > 0.02]; Rlk = ras([(pgeom(g), 1) for g in lk] or [(box(0, 0, 1, 1), 0)], 0)
off = [(0, 0)] + [(0.6 * R * math.cos(math.radians(60 * k - 30)), 0.6 * R * math.sin(math.radians(60 * k - 30))) for k in range(6)]
def samp(A, x, y, fill):
    c, r = np.floor(np.asarray(x) / RES).astype(int), np.floor(np.asarray(y) / RES).astype(int); ok = (c >= 0) & (r >= 0) & (c < rw) & (r < rh)
    out = np.full(np.shape(c), fill); out[ok] = A[r[ok], c[ok]]; return out
SX = np.stack([CX + a for a, _ in off], 1); SY = np.stack([CY + b for _, b in off], 1)
Ss, Sf, Sl, Sd = samp(Rst, SX, SY, -1), samp(Rfo, SX, SY, 0), samp(Rlk, SX, SY, 0), samp(Rd, SX, SY, -1)

tiles = {}
for p in (RAW / "elev").glob("*.png"):
    a = np.asarray(Image.open(p).convert("RGB"), dtype=np.float32); x, y = map(int, p.stem.split("_")); tiles[x, y] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
tx0, tx1, ty0, ty1 = min(t[0] for t in tiles), max(t[0] for t in tiles), min(t[1] for t in tiles), max(t[1] for t in tiles)
E = np.block([[tiles[x, y] for x in range(tx0, tx1 + 1)] for y in range(ty0, ty1 + 1)])
def lattice(step):
    v = np.arange(-R, R + step, step) + step / 2; a, b = np.meshgrid(v, v); a, b = a.ravel(), b.ravel(); k = (abs(a) <= S3 / 2 * R) & (abs(b) <= R - abs(a) / S3); return a[k], b[k]
la, lb = lattice(2.5); lon, lat = unproj(CX[:, None] + la, CY[:, None] + lb)
px = ((lon + 180) / 360 * 64 - tx0) * 256; py = ((1 - np.arcsinh(np.tan(np.radians(np.clip(lat, -80, 80)))) / math.pi) / 2 * 64 - ty0) * 256
ok = (px >= 0) & (py >= 0) & (px < E.shape[1]) & (py < E.shape[0]); EL = np.where(ok, E[np.clip(py, 0, E.shape[0] - 1).astype(int), np.clip(px, 0, E.shape[1] - 1).astype(int)], np.nan)
print(f"  elevation: {len(la)} samples per hex, {np.isnan(EL).all(1).sum()} hexes outside the tiles")

owner, water = np.full(N, -1), np.ones(N, int)
for i in range(N):
    ind, fr = (Ss[i] >= 0), (Ss[i] < 0) & (Sf[i] > 0); lake = (Sl[i] > 0).sum()
    if lake >= 4 and not ind.sum() >= 6 - lake + 4: water[i] = 3; continue
    if ind.sum() + fr.sum() >= 4:
        water[i] = 0
        owner[i] = Counter(Ss[i][ind].tolist()).most_common(1)[0][0] if ind.sum() >= fr.sum() and ind.any() else -2
# every state and union territory gets at least one hex, however small (Chandigarh, Puducherry, Lakshadweep, ...)
forced = []
for k, ((c, nm), g) in enumerate(st_geo):
    if not (owner == k).any():
        big = max(getattr(g, "geoms", [g]), key=lambda p: p.area); q = big.representative_point() if c != "PY" else Point(79.83, 11.93); i = cell_at(*map(float, proj(q.x, q.y)))
        owner[i], water[i] = k, 0; forced.append(c)
nic = [k for k, d in enumerate(D) if d["state"] == "AN"]  # the three island districts: a hex for each main island
for k in nic:
    q = max(getattr(D[k]["pg"], "geoms", [D[k]["pg"]]), key=lambda p: p.area).representative_point(); i = cell_at(q.x, q.y)
    if owner[i] < 0: owner[i], water[i] = sidx["AN"], 0; forced.append(D[k]["name"])
print("  hexes given to places smaller than half a hex:", forced)

# districts per hex (prefer one in the hex's own state)
NOD = len(D)  # the "no census data" area
county = np.full(N, -1); csamp = [[] for _ in range(N)]
for i in np.where(owner >= 0)[0]:
    s = [int(v) for v in Sd[i] if v >= 0]
    if not s: q = Point(CX[i], CY[i]); s = [min((k for k, d in enumerate(D) if d["state"] == codes[owner[i]]), key=lambda k: D[k]["pg"].distance(q))]
    csamp[i] = s; same = [v for v in s if v < NOD and D[v]["state"] == codes[owner[i]]] or s
    county[i] = Counter(same).most_common(1)[0][0]
print("  hexes without census data:", int((county == NOD).sum()))

elev, emax, relief = np.zeros(N, int), np.zeros(N, int), np.zeros(N, int)
for i in range(N):
    v = EL[i][~np.isnan(EL[i])]
    if water[i] == 0:
        v = v[v > -60]
        if not len(v): continue
        m, sd = max(0, v.mean()), v.std(); elev[i], emax[i] = round(m), max(0, round(float(np.percentile(v, 98))))
        relief[i] = 3 if m >= 3300 or (m >= 2700 and sd >= 200) else 2 if sd >= 270 or (m >= 2300 and sd >= 120) else 1 if sd >= 80 else 0
        lo = np.sort(v)[:max(3, int(len(v) * .6))]
        if relief[i] in (1, 2) and lo[-1] < 400 and lo[-1] - lo[0] < 60: relief[i] -= 1
    else:
        d = v[v < 0]; elev[i] = 0 if water[i] == 3 else round(d.mean()) if len(d) else (-10 if len(v) else -3500)
for i in range(N):
    if water[i] == 1 and (elev[i] > -200 or any(water[j] == 0 for j in nbrs(i))): water[i] = 2

cov = np.load(RAW / "cover.npy"); la, lb = lattice(1.6); lon, lat = unproj(CX[:, None] + la, CY[:, None] + lb)
c = ((lon - 66) / 3 * 562).astype(int); r = ((39 - lat) / 3 * 562).astype(int); ok = (c >= 0) & (r >= 0) & (c < cov.shape[1]) & (r < cov.shape[0]); WC = np.where(ok, cov[np.clip(r, 0, cov.shape[0] - 1), np.clip(c, 0, cov.shape[1] - 1)], 0)
cover = np.zeros(N, int); PK = {"forest": (10,), "crop": (40,), "grass": (30, 100), "shrub": (20,), "wetland": (90, 95), "developed": (50,), "barren": (60,), "ice": (70,)}
pct = {k: np.zeros(N, int) for k in [*PK, "pasture"]}
for i in np.where(water == 0)[0]:
    cn = Counter(WC[i].tolist()); land = sum(v for k, v in cn.items() if k not in (0, 80))
    if not land: continue
    sh = {k: 100 * sum(cn[x] for x in v) / land for k, v in PK.items()}
    for k, v in sh.items(): pct[k][i] = round(v)
    top = max((k for k in sh if k != "developed"), key=lambda k: sh[k]); la_ = unproj(CX[i], CY[i])[1]
    if sh["developed"] >= 20: cover[i] = 9
    elif top == "forest": cover[i] = 2 if elev[i] >= 1500 else 3 if sh["forest"] >= 80 else 1
    else: cover[i] = {"crop": 7, "grass": 5, "shrub": 4, "wetland": 8, "barren": 10, "ice": 11}[top]
    if cover[i] in (5, 10) and elev[i] < 1200 and sh["barren"] + sh["grass"] + sh["shrub"] >= 50 and la_ > 22: cover[i] = 4  # Thar and Kutch: desert art
for i in np.where(owner < 0)[0]:
    for k in pct: pct[k][i] = 0

rivers = []
for f in feats("ne_10m_rivers_lake_centerlines"):
    p = f["properties"]; geom = shape(f["geometry"]) if f["geometry"] else None
    if geom is None or not geom.intersects(vw) or (p.get("scalerank") or 9) > 9: continue
    for ln in getattr(geom, "geoms", [geom]):
        x, y = proj(*np.array(ln.coords)[:, :2].T); pts = [(x[0], y[0])]
        for q in zip(x[1:-1], y[1:-1]):
            if math.dist(q, pts[-1]) >= 4: pts.append(q)
        pts.append((x[-1], y[-1])); run = []
        for q in pts + [None]:
            if q and 0 <= q[0] <= W and 0 <= q[1] <= H: run.append(q)
            else:
                if len(run) > 1: rivers.append({"name": p.get("name_en") or p.get("name"), "rank": p["scalerank"], "pts": [round(float(v), 1) for z in run for v in z]})
                run = []
T = {"water": [{"id": 0, "name": "Land", "rule": "At least 4 of the hex's 7 sample points fall on land. A state, union territory or island district smaller than that still gets one hex."}, {"id": 1, "name": "Ocean", "color": "#1b4266", "rule": "Sea deeper than 200 m and not next to land."}, {"id": 2, "name": "Coast", "color": "#2d6d97", "rule": "Sea next to land, or shallower than 200 m."}, {"id": 3, "name": "Lake", "color": "#3a80b0", "rule": "At least 4 of 7 sample points in a Natural Earth lake."}],
     "relief": [{"id": 0, "name": "Flat", "rule": "Elevation spread (standard deviation) in the hex under 80 m."}, {"id": 1, "name": "Hills", "rule": "Spread of 80 m or more."}, {"id": 2, "name": "Mountains", "rule": "Spread of 270 m or more, or mean height above 2,300 m with rugged ground."}, {"id": 3, "name": "Peaks", "rule": "Mean height of 3,300 m or more, or 2,700 m with rugged ground."}],
     "cover": [{"id": 0, "key": "none", "name": "None", "rule": "Water, or no satellite data."}] + [{"id": a, "key": b, "name": c_, "color": d, "rule": e} for a, b, c_, d, e in [
        (1, "forest_deciduous", "Forest", "#4f7a35", "Tree cover is the largest class, below 1,500 m, under 80% of the hex."), (2, "forest_evergreen", "Mountain forest", "#2f5a3a", "Tree cover is the largest class, at 1,500 m or higher. The satellite map does not separate tree types; altitude picks the drawing."), (3, "forest_mixed", "Dense forest", "#43703f", "Tree cover is 80% or more of the hex, below 1,500 m."),
        (4, "scrub", "Scrub & desert", "#c9b07a", "Shrubland is the largest class, or dry open ground in the north-west lowlands (Thar, Kutch)."), (5, "grassland", "Grassland", "#a9b35a", "Grassland is the largest class."), (6, "pasture", "Pasture", "#8fb04e", "Not used: the satellite map has no pasture class."), (7, "cropland", "Cropland", "#c2b84e", "Cropland is the largest class."),
        (8, "wetland", "Wetland & mangrove", "#4f8a6e", "Wetland plus mangrove is the largest class."), (9, "urban", "Urban", "#8a8378", "Built-up land is at least 20% of the hex."), (10, "barren", "Barren", "#bfae95", "Bare or sparsely vegetated ground is the largest class."), (11, "ice", "Ice & snow", "#e8eef2", "Permanent snow and ice is the largest class.")]],
     "notes": {"water": "Outlines: DataMeet for India, Natural Earth (India point of view) for its neighbours.", "relief": "From Terrain Tiles elevation, about 170 samples per hex.", "cover": "From ESA WorldCover 2021, sampled on a 1.6 km lattice in each hex. Shares are of the hex's land."}}
L = lambda a: [int(v) for v in a]
world = {"version": 2, "grid": {"radius": R, "cols": cols, "rows": rows}, "width": round(W, 1), "height": round(H, 1), "margin": MARGIN, "owner": L(owner), "county": L(county), "elev": L(elev), "elev_max": L(emax), "water": L(water), "relief": L(relief), "cover": L(cover),
         "pct": {k: L(v) for k, v in pct.items() if k not in ("barren", "ice")}, "tables": T, "states": [{"fips": c, "abbr": c, "name": nm} for (c, nm), _ in st_geo], "counties": [{"geoid": d["geoid"], "name": d["name"]} for d in D] + [{"geoid": "000", "name": "No census data"}], "rivers": rivers}
write("world.json", world)

print("cities")
gn = [c for c in geonamescache.GeonamesCache(min_city_population=15000).get_cities().values() if c["countrycode"] == "IN"]
def find(lat, lon, near=False):
    p = Point(*map(float, proj(lon, lat)))
    for k, d in enumerate(D):
        if d["pg"].contains(p): return k
    k = min(range(len(D)), key=lambda k: D[k]["pg"].distance(p)); return k if near or D[k]["pg"].distance(p) < 8 else None
used, cities = set(), []
for nm, pop, la_, lo_, mem in UA:
    home = find(la_, lo_, True); mem = ["Srinagar"] if nm == "Srinagar" else mem  # the outlines there are coarse
    if nm == "Srinagar": home = bycode[10]
    ks = [k for k, d in enumerate(D) if d["state"] == "DL"] if mem == "ALL:DL" else [k for k, d in enumerate(D) if d["raw_name"] in mem and d["state"] in ({"Mumbai": ["MH"], "Kolkata": ["WB"], "Chennai": ["TN"], "Hyderabad": ["TG"], "Srinagar": ["JK"]}.get(nm, []))] or [home]
    assert home in ks, (nm, D[home]["name"]); assert not used & set(ks), (nm, [D[k]["name"] for k in ks]); used |= set(ks)
    cities.append({"name": nm, "population": pop, "lat": la_, "lon": lo_, "ks": ks, "ua": True})
best = {}
for c_ in gn:
    k = find(c_["latitude"], c_["longitude"])
    if k is not None and k not in used and c_["population"] > best.get(k, {"population": 0})["population"]: best[k] = c_
capped = []
for k, c_ in best.items():
    nm, pop, la_, lo_ = TOWN_FIX.get((deaccent(c_["name"]), D[k]["state"]), (None,) * 4); base = deaccent(c_["name"]); b = D[k]["b"]
    urban = round(b["population"] * b["hh_urban"] / (b["hh_urban"] + b["hh_rural"])); p = pop or c_["population"]
    if p > urban > 0 and pop is None: capped.append((base, p, urban)); p = urban  # a town cannot hold more people than its district's towns together
    cities.append({"name": nm or TOWN_RENAME.get(base, base), "population": p, "lat": la_ or c_["latitude"], "lon": lo_ or c_["longitude"], "ks": [k], "ua": False})
print("  capped at the district's urban population:", capped)
cities.sort(key=lambda c: -c["population"])
dcell = defaultdict(list)
for i in np.where(owner >= 0)[0]:
    if county[i] < NOD: dcell[int(county[i])].append(int(i))
taken, out, dcity, skipped = set(), [], {}, []
for c_ in cities:
    x, y = map(float, proj(c_["lon"], c_["lat"])); i = cell_at(x, y)
    want = {sidx[D[k]["state"]] for k in c_["ks"]}
    if i < 0 or i in taken or owner[i] not in want:
        cand = sorted((j for j in {i, *nbrs(i), *(z for j in nbrs(i) for z in nbrs(j))} if owner[j] in want and j not in taken), key=lambda j: math.hypot(CX[j] - x, CY[j] - y))
        if not cand: skipped.append(c_["name"]); continue
        i = cand[0]
    taken.add(i); b = add(D[k]["b"] for k in c_["ks"]); sts = list(dict.fromkeys(D[k]["state"] for k in sorted(c_["ks"], key=lambda k: -D[k]["b"]["population"])))
    names = [D[k]["name"].removesuffix(" District") for k in c_["ks"]]; cid = D[c_["ks"][0]]["geoid"]
    for k in c_["ks"]: dcity[k] = cid
    foot = sorted({i, *(j for k in c_["ks"] for j in dcell[k])})
    full = f"{names[0]} district" if len(names) == 1 else "All 9 districts of Delhi" if sts == ["DL"] else ", ".join(names[:-1]) + f" & {names[-1]} districts"
    out.append({"id": cid, "name": c_["name"], "full": f"{full}, {dict((a, b_) for a, b_ in STATES.values())[sts[0]]}", "states": sts, "metro": True, "ua": c_["ua"], "capital": c_["name"] == "Delhi", "x": round(x, 1), "y": round(y, 1), "cell": int(i), "population": c_["population"], "region_pop": round(b["population"]), **economy(b),
                "counties": [D[k]["geoid"] for k in c_["ks"]], "footprint": foot, "_b": b, "_ks": c_["ks"]})
print(f"  {len(out)} cities; districts with no city of 15,000+ in GeoNames: {len(D) - len(dcity) }; no free hex: {skipped}")
RK = ["population", "region_pop", "literacy", "graduates", "assets", "density"]
def rank(rows_, key, get):
    v = sorted((r for r in rows_ if get(r) is not None), key=lambda r: -get(r))
    for j, r in enumerate(v): r.setdefault("ranks", {})[key] = j + 1
for k in RK: rank(out, k, lambda r, k=k: r[k])
for k in ("food", "production", "gold", "science", "culture"): rank(out, k, lambda r, k=k: r["yields"][k])
for c_ in out: c_["peers"] = [p["id"] for p in sorted((p for p in out if p is not c_), key=lambda p: abs(math.log(p["population"] / c_["population"])))[:5]]

print("wonders, resources, roads")
cbyd = lambda i: dcity.get(int(county[i])) if i >= 0 and county[i] >= 0 else None
SG = [pgeom(g) for _, g in st_geo]
def place(la_, lo_):
    x, y = map(float, proj(lo_, la_)); i = cell_at(x, y)
    if i < 0 or owner[i] < 0:
        ring = {i, *nbrs(i)}; ring |= {z for j in ring for z in nbrs(j)}; c2 = [j for j in ring if owner[j] >= 0]
        if not c2: return None
        i = min(c2, key=lambda j: math.hypot(CX[j] - x, CY[j] - y))
    q = Point(x, y); st = next((c for (c, _), g in zip([z[0] for z in st_geo], SG) if g.contains(q)), codes[owner[i]]); k = find(la_, lo_)
    return {"x": round(x, 1), "y": round(y, 1), "cell": int(i), "state": st, "cbsa": dcity.get(k) or cbyd(i), "county": D[k]["geoid"] if k is not None else None}
won = []
assert len(WONDERS) == 44, len(WONDERS)
order = {n: k for k, n in enumerate(TOP_WONDERS)}; assert set(order) <= {w[0] for w in WONDERS}
for nm, kind, la_, lo_, yr, mo in sorted(WONDERS, key=lambda w: (order.get(w[0], 99), w[4])):
    won.append({"id": "unesco-" + "".join(ch if ch.isalnum() else "-" for ch in nm.lower()), "name": nm, "short": nm.split(",")[0], "kind": kind, "motif": mo, "rule": "unesco", "rank": len(won) + 1, "curated": True, "metrics": {"designated": yr}, **place(la_, lo_)})
    if kind == "natural": won[-1]["cells"] = [won[-1]["cell"]]
write("wonders.json", {"version": 1, "vintage": "UNESCO list as of 2025", "sources": ["unesco"], "rules": [{"id": "unesco", "text": "All 44 UNESCO World Heritage properties in India as of 2025. Sites made of many parts (the Western Ghats, the hill forts, the Chola temples) are drawn at one of them."}], "national": {"count": len(won)}, "wonders": won})

P = [("nuclear", "Nuclear plant", "energy", "☢️", "r-nuclear", "#e8d44d", "Nuclear", 0), ("hydro", "Hydro dam", "energy", "💧", "r-hydro", "#4aa3d8", "Hydro", 300), ("coal_plant", "Coal power plant", "energy", "🏭", "r-coal_plant", "#8a8580", "Coal", 1000), ("gas_plant", "Gas power plant", "energy", "🔥", "r-gas_plant", "#e08a3a", "Gas", 300), ("wind", "Wind farm", "energy", "🌬️", "r-wind", "#bfe0e8", "Wind", 50), ("solar", "Solar park", "energy", "☀️", "r-solar", "#f0b83a", "Solar", 50)]
types = [{"id": a, "name": b, "category": c_, "emoji": d, "icon": e, "color": f, "unit": "MW", "source": "gppd", "description": f"Every {g.lower()} plant" + (f" of {h:,} MW or more" if h else "") + " in the Global Power Plant Database (released 2021, so recent plants, above all solar parks, are missing)."} for a, b, c_, d, e, f, g, h in P]
Q = [("tea", "Tea", "agri", "🍃", "r-tea", "#5f9a4a"), ("coffee", "Coffee", "agri", "☕", "r-coffee", "#8a5a34"), ("spices", "Spices", "agri", "🌶️", "r-spices", "#d0502e"), ("silk", "Silk", "agri", "🧵", "r-silk", "#c05a94"), ("fruit", "Fruit", "agri", "🥭", "r-fruit", "#eaa52e"), ("salt", "Salt", "mineral", "🧂", "r-salt", "#dfe6ea"),
     ("diamond", "Diamonds", "mineral", "💎", "r-diamond", "#8fd0ea"), ("gold", "Gold", "mineral", "🪙", "r-gold", "#e8b93a"), ("iron", "Iron ore", "mineral", "⛏️", "r-iron", "#a4573a"), ("coal", "Coal", "mineral", "⚫", "r-coal_mine", "#5a5654"), ("bauxite", "Bauxite", "mineral", "🪨", "r-iron", "#c4794a"), ("copper", "Copper", "mineral", "🟠", "r-copper", "#c9743a"), ("lead_zinc", "Lead & zinc", "mineral", "🔩", "r-lead_zinc", "#8f9aa8"), ("uranium", "Uranium", "mineral", "☢️", "r-uranium", "#9ac04a"), ("oil", "Oil", "mineral", "🛢️", "r-oil", "#4a4a52")]
types += [{"id": a, "name": b, "category": c_, "emoji": d, "icon": e, "color": f, "unit": None, "source": "curated", "description": "A hand-picked selection of India's best-known " + {"agri": "producing areas, drawn at the heart of each region.", "mineral": "sites, not a full inventory."}[c_]} for a, b, c_, d, e, f in Q]
items, byf = [], {p[6]: p for p in P}
PARKS = {"BhSP": "Bhadla", "PaSP": "Pavagada", "KumSP": "Kurnool", "NPKSP": "NP Kunta", "RUMS": "Rewa", "ChSP": "Charanka"}
def plant(n):  # the file mixes "TIRORA TPP", "Vindh_Chal STPS" and "Pragati CCCP -III": tidy the case but keep the abbreviations
    if "}" in n:  # a block of a big solar park, "BhSP2} Tata": name the park, then the developer
        code, dev = n.split("}", 1)
        park = next(v for k, v in PARKS.items() if code.lower().startswith(k.lower()))
        return f"{park} solar park, {dev.strip()}"
    keep = {"II", "III", "IV", "CCGT", "CCPP", "CCCP", "TPP", "TPS", "STPP", "STPS", "UMPP", "GT", "GTPS", "NTPC", "HEP", "PH", "APS", "NPP", "NCTPP"}
    out = []
    for w in n.replace("_", " ").replace(" -", " ").split():
        core = w.strip("()-,.").upper()
        out.append(w.upper() if core in keep else w.title() if w.isupper() or w.islower() else w)
    return " ".join(out)
for r in csv.DictReader(open(RAW / "gppd.csv", encoding="utf-8")):
    if r["country"] != "IND" or r["primary_fuel"] not in byf or float(r["capacity_mw"]) < byf[r["primary_fuel"]][7] or not r["latitude"]: continue
    pl = place(float(r["latitude"]), float(r["longitude"]))
    if pl: items.append({"type": byf[r["primary_fuel"]][0], "name": plant(r["name"]), **pl, "value": round(float(r["capacity_mw"])), "detail": f"Since {int(float(r['commissioning_year']))}" if r["commissioning_year"] else ""})
for t, nm, la_, lo_, det in PRODUCTS: items.append({"type": t, "name": nm, **place(la_, lo_), "value": None, "detail": det})
def summ(its):
    o = {}
    for t in types:
        v = [i["value"] for i in its if i["type"] == t["id"]]
        if v: o[t["id"]] = {"count": len(v), "value": sum(v) if v[0] is not None else None, "unit": t["unit"]}
    return o
write("resources.json", {"types": types, "items": items, "summary": {"note": "Totals of the mapped sites only.", "national": summ(items), "states": {s: summ([i for i in items if i["state"] == s]) for s in codes}}})

def links(fs, cls):
    o = {}
    for f in fs:
        k = cls(f["properties"])
        if k is None or not f["geometry"]: continue
        for ln in getattr(shape(f["geometry"]), "geoms", [shape(f["geometry"])]):
            a = np.array(ln.coords)[:, :2]
            if a[:, 0].max() < 67 or a[:, 0].min() > 98 or a[:, 1].max() < 6 or a[:, 1].min() > 38: continue
            x, y = proj(*a.T); seq = []
            for q in range(len(x) - 1):
                m = max(1, math.ceil(math.hypot(x[q + 1] - x[q], y[q + 1] - y[q]) / 3))
                for t in range(m): seq.append(cell_at(x[q] + (x[q + 1] - x[q]) * t / m, y[q] + (y[q + 1] - y[q]) * t / m))
            seq.append(cell_at(x[-1], y[-1])); run = [z for j, z in enumerate(seq) if j == 0 or z != seq[j - 1]]
            j = 1
            while j < len(run) - 1:  # drop a cell the line only clips at a corner
                if run[j - 1] in nbrs(run[j + 1]) and seq.count(run[j]) <= 3: run.pop(j)
                else: j += 1
            for p, q in zip(run, run[1:]):
                if p < 0 or q < 0 or q not in nbrs(p) or min(owner[p], owner[q]) == -2 or max(owner[p], owner[q]) < 0: continue
                e = (min(p, q), max(p, q)); o[e] = min(o.get(e, (9, None)), k, key=lambda z: z[0])
    return [[int(a), int(b), *v] for (a, b), v in sorted(o.items())]
def rc(p):
    if p.get("type") in ("Ferry Route", "Ferry, seasonal", "Track", "Unknown"): return None
    return (0 if p.get("type") in ("Major Highway", "Beltway") or (p.get("scalerank") or 9) <= 4 else 1, None) if (p.get("scalerank") or 9) <= 8 else None
roads = links(feats("ne_10m_roads"), rc); rail = [r[:3] for r in links(feats("ne_10m_railroads"), lambda p: (0 if (p.get("scalerank") or 9) <= 6 else 1, None))]
ports = [{"id": f"P{k+1}", "name": nm, "type": "coastal", "rank": k + 1, "tons": None, **place(a, b)} for k, (nm, a, b) in enumerate(PORTS)]
air = []
for r in csv.DictReader(open(RAW / "airports.csv", encoding="utf-8")):
    if r["iso_country"] == "IN" and r["iata_code"] and r["scheduled_service"] == "yes" and r["type"] in ("large_airport", "medium_airport", "small_airport"):
        pl = place(float(r["latitude_deg"]), float(r["longitude_deg"]))
        if pl: air.append({"id": r["iata_code"], "name": " ".join(r["name"].split()), "city": r["municipality"], "hub": {"l": "L", "m": "M", "s": "S"}[r["type"][0]], "enplanements": None, "cargo_lbs": None, **pl})
air.sort(key=lambda a: ("LMS".index(a["hub"]), a["id"]))
write("infrastructure.json", {"version": 1, "vintage": {"roads": "Natural Earth 1:10m", "rail": "Natural Earth 1:10m", "ports": "12 major ports", "airports": "OurAirports"}, "sources": ["natural_earth", "ourairports", "curated"], "rules": {"roads": "Natural Earth 1:10m roads, as map art.", "rail": "Natural Earth 1:10m railways, as map art.", "ports": "The 12 major ports run by the central government; large state and private ports such as Mundra are not included.", "airports": "Airports with scheduled flights in OurAirports, sized by its large / medium / small class."},
      "road_classes": [{"id": "major", "name": "Major highway"}, {"id": "other", "name": "Highway"}], "rail_tiers": [{"id": "main", "name": "Main line"}, {"id": "secondary", "name": "Secondary line"}], "hubs": {"L": "Large airport", "M": "Medium airport", "S": "Small airport"}, "roads": roads, "rail": rail, "ports": ports, "airports": air})
print(f"  {len(items)} resources, {len(roads)} road links, {len(rail)} rail links, {len(air)} airports; ports in {[p['state'] for p in ports]}")

print("nation, states, districts, lenses")
NB_ = add(d["b"] for d in D); nat = {"population": round(NB_["population"]), "region_pop": round(NB_["population"]), **economy(NB_)}
YD = [("food", "Food", "#8fcf4f", "Farm workers: people who mainly cultivate their own or leased land, or work for wages on someone else's.", ["cultivators", "labourers"]), ("production", "Production", "#e08a4a", "People in all work other than farming and household industry: factories, construction, trade, transport, offices and services.", ["other"]),
      ("gold", "Gold", "#f0c94a", "Well-equipped homes: households that have a television, a computer, a phone and a scooter or car. A Census measure of prosperity, used here because India publishes no GDP by district.", None), ("science", "Science", "#62b0f0", "Graduates, estimated: the file's share of literate people with a degree, applied to the Census count of literate people.", None), ("culture", "Culture", "#c98be8", "Artisans: people in household industry, such as weaving, pottery, carving and other work done at home by the family.", ["artisans"])]
IND = {"cultivators": "Cultivators (own or leased land)", "labourers": "Farm labourers", "artisans": "Household industry (artisans)", "other": "All other work"}
write("nation.json", {"vintage": "Census 2011", "year": 2011, "nation": nat, "yields": [{"key": k, "icon": f"y-{k}", "emoji": "•", "label": l, "color": c_, "unit": "households" if k == "gold" else "graduates" if k == "science" else "workers", "description": d, **({"industries": i} if i else {})} for k, l, c_, d, i in YD], "industries": IND})
S = []
won_n, el_ = Counter(w["state"] for w in won), {}
for k, ((c_, nm), g) in enumerate(st_geo):
    ds = [d for d in D if d["state"] == c_]; b = add(d["b"] for d in ds); cs = [i for i in np.where(owner == k)[0] if cover[i] > 0]
    mw = summ([i for i in items if i["state"] == c_ and i["value"]])
    S.append({"fips": c_, "abbr": c_, "name": nm, "ut": c_ in UTS, "population": round(b["population"]), "region_pop": round(b["population"]), **economy(b), "districts": len(ds), "wonders": won_n[c_], "land_km2": round(b["km2"]), "land": {p: rnd(np.mean([pct[p][i] for i in cs]) / 100, 3) for p in ("forest", "crop", "grass", "shrub", "wetland", "developed", "barren", "ice")} if cs else None, "energy_mw": sum(v["value"] for v in mw.values())})
assert sum(s["population"] for s in S) == nat["population"]
for k in RK: rank(S, k, lambda r, k=k: r[k])
for k in ("food", "production", "gold", "science", "culture"): rank(S, k, lambda r, k=k: r["yields"][k])
write("states.json", S)

RP = {"amber": ["#2a1a0a", "#6b3d10", "#b8701c", "#eeb040", "#fbe9a8"], "green": ["#13240f", "#28561f", "#549437", "#a4cc5e", "#edf4b4"], "blue": ["#0d1b36", "#1c4478", "#3380b8", "#7cc0dc", "#e2f4ee"], "plum": ["#230f2e", "#5a2468", "#a0478e", "#de8aa4", "#fbe0cc"], "ink": ["#1b1035", "#4a2069", "#94346e", "#dd5f4b", "#f8ac52", "#fcf3b2"], "teal": ["#08262a", "#11565a", "#2a9384", "#80cfa6", "#eaf7c8"]}
C11, HHN = "census2011", "Share of households, Census 2011."
MET = [  # key, label, group, icon, emoji, format, unit, ramp, higher_is, description, note
 ("density", "Density", "people", "l-people", "•", "int", "people / km²", "ink", "neutral", "People per square kilometre in 2011: the district's Census population over its area.", None),
 ("urban", "Urban homes", "people", "l-developed", "•", "pct", None, "ink", "neutral", "Share of the district's houses in towns and cities.", None),
 ("sex_ratio", "Sex ratio", "people", "g-people", "•", "int", "women per 1,000 men", "plum", "neutral", "Women and girls per 1,000 men and boys. The national figure was 943.", "Places that send or receive many migrant workers are pushed up or down by that alone."),
 ("under30", "Under 30", "people", "l-age", "•", "pct", None, "amber", "neutral", "Share of people younger than 30.", None),
 ("farm", "Farm work", "work", "l-farmland", "•", "pct", None, "green", "neutral", "Share of all workers who are cultivators or farm labourers.", None),
 ("women_work", "Women at work", "work", "l-commute", "•", "pct", None, "plum", "neutral", "Share of women and girls of all ages who worked at some time in the year.", "The Census undercounts unpaid family work, which women do more of."),
 ("artisan", "Artisans", "work", "y-culture", "•", "pct", None, "plum", "neutral", "Share of all workers in household industry: weaving, pottery, carving, food processing and other work done at home.", None),
 ("literacy", "Literacy", "knowledge", "l-bachelors", "•", "pct", None, "blue", "good", "Share of all people who can read and write, children included.", "The official literacy rate (74% in 2011) leaves out children under 7, so it is higher than the figure here."),
 ("lit_gap", "Literacy gap", "knowledge", "y-science", "•", "pct", "men minus women", "amber", "bad", "How far literacy among men is above literacy among women, in percentage points.", None),
 ("graduates", "Graduates", "knowledge", "d-campus", "•", "pct", None, "blue", "good", "Estimated share of all people with a degree.", "An estimate: the source file's education counts are inconsistent, so its shares are applied to the literate population."),
 ("electricity", "Electric light", "homes", "i-utilities", "•", "pct", None, "amber", "good", "Share of homes lit by electricity in 2011.", "Nearly every home has been connected since; this is the 2011 picture."),
 ("toilet", "Toilet at home", "homes", "l-home", "•", "pct", None, "teal", "good", "Share of homes with a toilet on the premises in 2011.", "This is before the Swachh Bharat building programme that began in 2014."),
 ("tapwater", "Tap water", "homes", "r-hydro", "•", "pct", None, "blue", "good", "Share of homes whose main drinking water is from a tap.", None),
 ("lpg", "Gas cooking", "homes", "r-gas", "•", "pct", None, "amber", "good", "Share of homes cooking with LPG or piped gas in 2011.", "This is before the Ujjwala gas connection programme that began in 2016."),
 ("assets", "Well-equipped homes", "prosperity", "l-income", "•", "pct", None, "green", "good", "Share of homes with a television, a computer, a phone and a scooter or car: the Census's own bundle of assets.", None),
 ("two_wheeler", "Scooters & bikes", "prosperity", "i-transportation", "•", "pct", None, "teal", "neutral", "Share of homes with a scooter, motorcycle or moped.", None),
 ("car", "Cars", "prosperity", "t-road", "•", "pct", None, "green", "neutral", "Share of homes with a car, jeep or van.", None),
 ("phone", "Phones", "prosperity", "i-information", "•", "pct", None, "blue", "good", "Share of homes with any telephone, mobile or landline.", None),
 ("internet", "Internet", "prosperity", "l-broadband", "•", "pct", None, "blue", "good", "Share of homes with a computer connected to the internet in 2011.", "Phone internet was not counted, and barely existed then."),
]
LAND = [("forest", "Tree cover", "l-forest", "green"), ("crop", "Cropland", "l-farmland", "amber"), ("developed", "Built-up land", "l-developed", "ink")]
lens = []
for key, label, grp, ic, em, fmt, unit, ramp, hi, desc, note in MET:
    dv = [metrics(d["b"])[key] for d in D] + [None]; dens = [d["b"]["population"] / d["b"]["km2"] for d in D] + [0]; vals = []
    for i in range(N):
        if owner[i] < 0: vals.append(None); continue
        s = [k for k in csamp[i] if k < NOD and dv[k] is not None]
        if not s: vals.append(None); continue
        w = [1 if key == "density" else dens[k] for k in s]; vals.append(rnd(sum(dv[k] * a for k, a in zip(s, w)) / sum(w), 1 if fmt == "int" else 4))
    v = np.array([x for x in vals if x is not None]); lo, hi_ = np.percentile(v, [2, 98])
    lens.append({"id": key, "group": grp, "name": label, "icon": ic, "emoji": em, "unit": unit, "format": fmt, "scale": "log" if key == "density" else "linear", "domain": [rnd(max(lo, 5) if key == "density" else lo), rnd(hi_)], "ramp": RP[ramp], "higher_is": hi, "source": C11, "description": desc, "values": vals, **({"note": note} if note else {})})
for key, label, ic, ramp in LAND:
    vals = [rnd(pct[key][i] / 100, 2) if owner[i] >= 0 and cover[i] else None for i in range(N)]
    lens.append({"id": key, "group": "land", "name": label, "icon": ic, "emoji": "•", "unit": "share of land", "format": "pct", "scale": "linear", "domain": [0, rnd(np.percentile([v for v in vals if v is not None], 98), 2)], "ramp": RP[ramp], "higher_is": "neutral", "source": "worldcover", "description": f"Share of each hex's land under {dict(forest='trees', crop='crops', developed='buildings and roads')[key]} in 2021, from satellite images.", "values": vals})
write("lenses.json", {"vintage": "Census 2011", "groups": [{"id": a, "name": b} for a, b in [("people", "People"), ("work", "Work"), ("knowledge", "Knowledge"), ("homes", "Homes"), ("prosperity", "Prosperity"), ("land", "Land")]], "lenses": lens})

F = [("geoid", "Census code", "text", None, "neutral", C11, "Census 2011 district code."), ("name", "District", "text", None, "neutral", C11, "Census 2011 district; many have been split or renamed since."), ("state", "State", "text", None, "neutral", C11, "State or union territory today."), ("population", "Population", "int", "people", "neutral", C11, "People counted in 2011."), ("land_km2", "Area", "km2", "km²", "neutral", "datameet", "Area of the mapped district outline.")]
F += [(k, l, f, u, h, C11, d + (f" {nt}" if nt else "")) for k, l, _, _, _, f, u, _, h, d, nt in MET] + [("work_rate", "At work", "pct", None, "neutral", C11, "Share of all people who worked at some time in the year."), ("tv", "Television", "pct", None, "neutral", C11, "Share of homes with a television."), ("bicycle", "Bicycles", "pct", None, "neutral", C11, "Share of homes with a bicycle.")]
F += [(k, l, "pct", "share of land", "neutral", "worldcover", "Mean over the district's hexes.") for k, l, _, _ in LAND] + [("cbsa", "City", "text", None, "neutral", "geonames", "City region."), ("cell", "Hex", "int", None, "neutral", "datameet", "A hex of the district.")]
rowsD = []
for k, d in enumerate(D):
    m = metrics(d["b"]); cs = dcell.get(k) or []; q = d["pg"].representative_point()
    ce = min(cs or np.where(owner == sidx[d["state"]])[0].tolist(), key=lambda i: math.hypot(CX[i] - q.x, CY[i] - q.y))
    v = {"geoid": d["geoid"], "name": d["name"], "state": d["state"], "population": d["b"]["population"], "land_km2": round(d["b"]["km2"]), **{a: rnd(b, 1 if a in ("density", "sex_ratio") else 4) for a, b in m.items()}, **{p: rnd(np.mean([pct[p][i] for i in cs]) / 100, 3) if cs else None for p, *_ in LAND}, "cbsa": dcity.get(k), "cell": int(ce)}
    rowsD.append([v[f[0]] for f in F])
write("counties.json", {"vintage": "Census 2011", "fields": [dict(zip(("key", "label", "format", "unit", "higher_is", "source", "description"), f)) for f in F], "columns": [f[0] for f in F], "rows": rowsD})

# --- city view: citizens and districts -------------------------------------------------------------------------------------------
GR = {"workforce": [("clerk", "Industry, trade & services", "other"), ("farmer", "Cultivators", "cultivators"), ("service", "Farm labourers", "labourers"), ("maker", "Artisans (household industry)", "artisans")], "age": [("young", "Under 30", "u30"), ("midlife", "30 to 49", "a30"), ("elder", "50 and over", "a50")],
      "education": [("high_school", "Primary or less", "e_primary"), ("some_college", "Middle or secondary school", "e_school"), ("bachelors", "Higher secondary or diploma", "e_higher"), ("graduate", "Graduate", "e_graduate")]}
FN = {"workforce": 20, "age": 10, "education": 10}
def lrr(cn, n):
    t = sum(cn.values()); raw = {k: v / t * n for k, v in cn.items()}; o = {k: math.floor(v) for k, v in raw.items()}
    for k in sorted(raw, key=lambda k: -(raw[k] - o[k]))[: n - sum(o.values())]: o[k] += 1
    return o
def row(b, nat_=None):
    o, sp = {}, []
    for r_, gs in GR.items():
        cn = {k: round(b[s]) for k, _, s in gs}; t = sum(cn.values()); o[r_] = {"total": t, "counts": cn, "shares": {k: round(v / t, 3) for k, v in cn.items()}, "figures": lrr(cn, FN[r_])}
        if nat_:
            for k in cn:
                a, z = cn[k] / t, nat_[r_]["counts"][k] / nat_[r_]["total"]
                if max(a, z) >= .01 and (a / z >= 1.5 or a / z <= .67): sp.append({"row": r_, "key": k, "share": round(a, 3), "national": round(z, 3), "ratio": round(a / z, 2)})
    o["specialists"] = sorted([s for s in sp if s["ratio"] > 1], key=lambda s: -s["ratio"])[:4] + sorted([s for s in sp if s["ratio"] < 1], key=lambda s: s["ratio"])[:2]; return o
nr = row(NB_)
write("citizens.json", {"version": 1, "vintage": "Census 2011", "year": 2011, "sources": [C11], "figures": FN, "groups": {r_: [{"key": k, "label": l} for k, l, _ in gs] for r_, gs in GR.items()}, "rule": {"specialist_high": 1.5}, "national": nr, "cities": {c_["id"]: row(c_["_b"], nr) for c_ in out}})
CAT = [("granary", "Granary", "l-farmland", "#5f8a30", "farm", 1.25, "Farm town", "Farm workers make up an unusually large share of all workers.", "of workers farm"), ("industrial_zone", "Industry & trade", "d-industrial_zone", "#a0602a", "nonfarm", 1.4, "Working city", "Factories, building, trade, transport and services employ an unusually large share of workers.", "of workers are in industry, trade and services"),
       ("campus", "Campus", "d-campus", "#4a7bd0", "graduates", 1.5, "Knowledge city", "Graduates are an unusually large share of the people (an estimate).", "of people are graduates"), ("commercial_hub", "Commercial hub", "d-commercial_hub", "#b8922a", "assets", 1.6, "Wealthy city", "Homes with a TV, computer, phone and vehicle are unusually common.", "of homes are well equipped"),
       ("artisan_quarter", "Artisan quarter", "y-culture", "#9a4a90", "artisan", 1.6, "Craft town", "Household industry such as weaving, pottery and carving employs an unusually large share of workers.", "of workers are artisans")]
cities_d = {}
hb, ab, wb = {p["cbsa"]: p["name"] for p in ports}, {a["cbsa"]: a["name"] for a in air if a["hub"] == "L"}, defaultdict(list)
for w in won: wb[w["cbsa"]].append(w["name"])
for c_ in out:
    ds = [{"id": i, "lq": round(c_[k] / nat[k], 2), "share": c_[k], "nat": nat[k]} for i, _, _, _, k, th, *_ in CAT if c_[k] / nat[k] >= th and c_[k] >= .02]; ds.sort(key=lambda d: -d["lq"])
    if c_["id"] in hb: ds.append({"id": "harbor", "site": hb[c_["id"]]})
    if c_["id"] in ab: ds.append({"id": "aerodrome", "site": ab[c_["id"]]})
    if c_["id"] in wb: ds.append({"id": "heritage", "site": ", ".join(wb[c_["id"]])})
    t = ds[0]["id"] if ds else None; lab = {a[0]: a[6] for a in CAT} | {"harbor": "Port city", "aerodrome": "Air hub", "heritage": "Heritage town"}
    if c_["id"] in hb and c_["capital"] is False and t in (None, "industrial_zone", "granary"): t = "harbor"
    if c_["id"] in wb and t in (None, "granary"): t = "heritage"
    cities_d[c_["id"]] = {"districts": ds, "badge": {"id": t, "district": t, "label": "Capital city" if c_["capital"] else lab[t]} if t else None}
write("districts.json", {"version": 1, "vintage": "Census 2011", "year": 2011, "sources": [C11, "curated", "ourairports", "unesco"], "rule": {"text": "A district appears when the city region's share is well above India's: 1.25× for farm work, 1.4× for industry and trade, 1.5× for graduates, 1.6× for well-equipped homes and artisans. A harbour needs one of the 12 major ports, an aerodrome a large airport, and a heritage site a UNESCO World Heritage property."},
      "catalog": [{"id": a, "name": b, "icon": c_, "color": d, "description": e, "phrase": f} for a, b, c_, d, _, _, _, e, f in CAT] + [{"id": "harbor", "name": "Harbour", "icon": "d-harbor", "color": "#2f7d9a", "description": "One of India's 12 major ports."}, {"id": "aerodrome", "name": "Aerodrome", "icon": "d-aerodrome", "color": "#6a7f9a", "description": "A large airport."}, {"id": "heritage", "name": "Heritage site", "icon": "w-landmark", "color": "#b07a2a", "description": "UNESCO World Heritage in the city region."}], "cities": cities_d})
for c_ in out: del c_["_b"], c_["_ks"]
write("cities.json", out)
SRC = [(C11, "Census of India 2011, district tables", "Office of the Registrar General & Census Commissioner; table compiled on GitHub by nishusharma1608", "https://github.com/nishusharma1608/India-Census-2011-Analysis", "Government of India open data; no licence stated by the compiler", "118 columns for 640 districts. Totals were checked against the published Census: population, workers and households agree. The education columns do not, and are only used as shares.", "2011", "india-districts-census-2011.csv"),
 ("datameet", "State and district outlines", "DataMeet India community", "https://github.com/datameet/maps", "CC BY 4.0 (states), CC BY 2.5 India (districts)", "Today's 36 states and union territories, and the 640 districts of 2011. Boundaries follow the Government of India's official map.", "2011 districts", "Districts/Census_2011, States/Admin2"),
 ("geonames", "Places of 15,000 people or more", "GeoNames, via the geonamescache package", "https://www.geonames.org", "CC BY 4.0", "Position and population of the smaller cities. Its populations are mostly, but not always, Census 2011; where one is larger than its district's whole urban population, that is shown instead. The 52 urban agglomerations of a million or more, and ten corrected towns, carry Census 2011 figures entered by hand.", "", "geonamescache"),
 ("elevation", "Terrain Tiles", "Mapzen / Tilezen on AWS Open Data (SRTM, GMTED2010, ETOPO1)", "https://registry.opendata.aws/terrain-tiles/", "Open data; see the attribution page", "Elevation, hills, mountains and sea depth.", "", "terrarium zoom 6"),
 ("worldcover", "WorldCover 2021", "European Space Agency", "https://esa-worldcover.org", "CC BY 4.0. © ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium", "Land cover from satellite images.", "2021", "v200 overviews"),
 ("natural_earth", "Natural Earth 1:10m", "Natural Earth", "https://www.naturalearthdata.com", "Public domain", "Neighbouring countries (India point of view), rivers, lakes, roads and railways.", "", "ne_10m_*"),
 ("gppd", "Global Power Plant Database", "World Resources Institute", "https://github.com/wri/global-power-plant-database", "CC BY 4.0", "Power plants and their capacity. The last release is from 2021, so newer plants are missing.", "v1.3.0, 2021", "global_power_plant_database.csv"),
 ("ourairports", "OurAirports", "OurAirports", "https://ourairports.com/data/", "Public domain", "Airports with scheduled flights.", "", "airports.csv"),
 ("unesco", "World Heritage List", "UNESCO", "https://whc.unesco.org/en/statesparties/in", "List of names and years; positions entered by hand", "The 44 World Heritage properties in India.", "2025", "pipeline/curated.py"),
 ("curated", "Hand-picked sites", "This project", "https://github.com/datameet/maps", "MIT", "Famous products and mines, and the 12 major ports. A selection made by hand, not a dataset; positions are approximate.", "", "pipeline/curated.py")]
write("sources.json", [{"id": a, "title": b, "publisher": c_, "homepage": d, "license": e, "description": f, "vintage": g, "used_for": [], "files": []} for a, b, c_, d, e, f, g, _ in SRC])
print("top cities:", [(c_["name"], c_["population"]) for c_ in out[:12]]); print("next:", [(c_["name"], c_["population"], c_["states"][0]) for c_ in out if not c_["ua"]][:40])
print("badges:", Counter((v["badge"] or {}).get("label") for v in cities_d.values()), {c_["name"]: (cities_d[c_["id"]]["badge"] or {}).get("label") for c_ in out[:20]})
print("nation:", nat); print("owner hexes:", {codes[k]: int((owner == k).sum()) for k in range(36)}); print("relief", Counter(L(relief)), "cover", Counter(cover[owner >= 0].tolist()))
