"""Sample ESA WorldCover 2021 (10 m) onto a ~640 m grid over India → raw/cover.npy

Each output pixel is one point picked from the 80 m overview. The coarser overviews are built from the most common
class, which inflates whatever dominates (and loses scattered villages), so they are not read directly."""
import os, sys, math, concurrent.futures as cf
import numpy as np, rasterio
RAW = sys.argv[1]
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif", GDAL_HTTP_MAX_RETRY="4", GDAL_HTTP_RETRY_DELAY="1", AWS_NO_SIGN_REQUEST="YES")
URL = "/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{}{:02d}{}{:03d}_Map.tif"
N = 562  # pixels per 3° tile
def tile(lat, lon):
    try:
        with rasterio.open(URL.format("N", lat, "E", lon), overview_level=2) as d:  # 0-based: 1/8 resolution
            a = d.read(1)  # the whole 4,500 px layer; asking GDAL for a smaller shape would use the coarser ones
            k = ((np.arange(N) + 0.5) * a.shape[0] / N).astype(int)
            return lat, lon, a[np.ix_(k, k)]
    except rasterio.errors.RasterioIOError as e:
        return lat, lon, str(e)[:120]
lats, lons = range(6, 39, 3), range(66, 99, 3)
out = np.zeros((N * len(lats), N * len(lons)), np.uint8)  # row 0 = south edge tile block, stored north-up per tile
miss = []
with cf.ThreadPoolExecutor(8) as ex:
    for lat, lon, a in ex.map(lambda p: tile(*p), [(a, o) for a in lats for o in lons]):
        if isinstance(a, str): miss.append((lat, lon, a)); continue
        r = (len(lats) - 1 - (lat - 6) // 3) * N; c = (lon - 66) // 3 * N
        out[r:r + N, c:c + N] = a
np.save(f"{RAW}/cover.npy", out)
print(out.shape, "missing", len(miss), miss[:12], dict(zip(*[x.tolist() for x in np.unique(out, return_counts=True)])))
