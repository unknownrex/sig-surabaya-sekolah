/*
  Sekolah Dekat — front end.

  Satu sumber angka: data/kelurahan.geojson (153 kelurahan, 31 kecamatan).
  Dua peta memakai data yang sama: pratinjau di hero dan peta interaktif di #peta.
  Grafik di #temuan, #prioritas, dan #metode dihitung dari berkas yang sama,
  sehingga tidak ada angka yang diketik dua kali.
*/

const nf = new Intl.NumberFormat("id-ID");
const dec = (v, d = 1) => {
  const x = Number(v);
  if (!Number.isFinite(x)) return "–";
  return nf.format(Number(x.toFixed(d)));
};

/* ramp defisit → surplus; kedua ukuran memakai arah baca yang sama */
const RATIO_BINS = [
  { max: 0, label: "0", color: "#a9561b" },
  { max: 10, label: "0–10", color: "#d08a4e" },
  { max: 25, label: "10–25", color: "#e6c9a4" },
  { max: 50, label: "25–50", color: "#aec6dd" },
  { max: Infinity, label: ">50", color: "#16436b" },
];

const COVER_BINS = [
  { max: 0, label: "0%", color: "#a9561b" },
  { max: 10, label: "0–10%", color: "#d08a4e" },
  { max: 25, label: "10–25%", color: "#e6c9a4" },
  { max: 50, label: "25–50%", color: "#aec6dd" },
  { max: Infinity, label: ">50%", color: "#16436b" },
];

const MEASURES = {
  rasio: {
    field: "rasio_smp",
    bins: RATIO_BINS,
    title: "Kursi SMP negeri per 100 anak 13–15",
    text: (v) => `${dec(v)} kursi`,
  },
  cakupan: {
    field: "pct_smp_800",
    bins: COVER_BINS,
    title: "Luas kelurahan dalam 800 m dari SMP negeri",
    text: (v) => `${dec(v)}%`,
  },
};

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas";

/* Basemap digambar ke div, bukan <img>: peta ubin bukan foto, dan pembaca
   halaman lebih terbantu satu peta berlabel daripada enam puluh ubin. */
const BgTile = L.TileLayer.extend({
  createTile(coords, done) {
    const url = this.getTileUrl(coords);
    const tile = document.createElement("div");
    tile.className = "map-tile";
    tile.setAttribute("aria-hidden", "true");
    tile.setAttribute("role", "presentation");
    tile.style.setProperty("--tile", `url("${url}")`);
    if (done) {
      const probe = new Image();
      probe.onload = probe.onerror = () => done(null, tile);
      probe.src = url;
    }
    return tile;
  },
});

/* hanya World_Light_Gray_Base: lapisan Reference membawa label Gresik,
   Sidoarjo, dan Lamongan yang terpotong bingkai dan mengaburkan batas kota */
function addBasemap(map) {
  new BgTile(`${ESRI}/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 16 }).addTo(map);
}

let measure = "rasio";
let kelLayer = null;
let smpLayer = null;
let sdLayer = null;
let iso800Layer = null;
let iso1600Layer = null;
let kecLayer = null;
let mainMap = null;
const layers = { smp: true, sd: false, iso800: false, iso1600: false, kec: true };
const counts = { smp: 0, sd: 0 };

const binColor = (bins, value) => {
  const v = Number(value);
  if (!Number.isFinite(v)) return "#e6c9a4";
  for (const bin of bins) if (v <= bin.max) return bin.color;
  return bins[bins.length - 1].color;
};

const gauge = (v, max, color) => {
  const pct = Math.max(0, Math.min(100, (Number(v) / max) * 100));
  return `<span style="display:inline-block;width:46px;height:3px;border-radius:2px;background:#e3e4df;vertical-align:middle;margin-left:6px"><span style="display:block;width:${pct}%;height:100%;border-radius:2px;background:${color}"></span></span>`;
};

const shortKec = (f) => (Number(f.pct_smp_1600) < 50 ? "far" : Number(f.pct_smp_1600) < 80 ? "mid" : "walk");
const PATTERN = {
  far: { label: "Sekolah jauh", tag: "tag--far" },
  mid: { label: "Di antara", tag: "tag--mid" },
  walk: { label: "Jalan kaki", tag: "tag--walk" },
};

function kelPopup(p) {
  const ratio = Number(p.rasio_smp);
  const cover800 = Number(p.pct_smp_800);
  const cover1600 = Number(p.pct_smp_1600);
  const pat = shortKec(p);
  const flag =
    Number(p.smp_negeri) === 0
      ? `<span class="pop__flag">Tanpa SMP negeri · ${PATTERN[pat].label.toLowerCase()}</span>`
      : cover800 < 10
        ? `<span class="pop__flag">SMP ada, wilayah 800 m &lt; 10%</span>`
        : "";
  return `
    <div class="pop">
      <p class="pop__kec">${p.kec}</p>
      <p class="pop__name">${p.kel}</p>
      <dl>
        <dt>Anak usia 13–15</dt><dd>${nf.format(p.usia_13_15)}</dd>
        <dt>SMP negeri</dt><dd>${nf.format(p.smp_negeri)}</dd>
        <dt>Kapasitas SMP</dt><dd>${nf.format(p.smp_kapasitas)}</dd>
        <dt>Kursi per 100 anak</dt><dd>${dec(ratio)}${gauge(ratio, 100, "#d08a4e")}</dd>
        <dt>Luas dalam 800 m</dt><dd>${dec(cover800)}%${gauge(cover800, 100, "#a9561b")}</dd>
        <dt>Luas dalam 1.600 m</dt><dd>${dec(cover1600)}%${gauge(cover1600, 100, "#16436b")}</dd>
      </dl>
      ${flag}
      <p class="pop__foot">Kursi negeri dibagi anak usia sekolah. Cakupan dihitung dari isochrone jaringan pejalan kaki.</p>
    </div>`;
}

function schoolPopup(p, kind) {
  const colour = kind === "SMP" ? "#16436b" : "#a9561b";
  return `
    <div class="pop">
      <p class="pop__kec">${kind} negeri · ${p.kel_aktual || "Surabaya"}</p>
      <p class="pop__name">${p.nama}</p>
      <dl>
        <dt>NPSN</dt><dd>${p.npsn}</dd>
        <dt>Kapasitas</dt><dd>${nf.format(p.kapasitas || 0)} kursi</dd>
      </dl>
      <p class="pop__foot"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${colour};margin-right:6px"></span>${p.alamat || "Alamat tidak tersedia"}</p>
    </div>`;
}

function kelStyle(feature) {
  const spec = MEASURES[measure];
  return {
    fillColor: binColor(spec.bins, feature.properties[spec.field]),
    fillOpacity: 0.92,
    color: "#ffffff",
    weight: 0.5,
    opacity: 0.55,
  };
}

function bindKel(feature, layer) {
  layer.on({
    mouseover: (e) => {
      e.target.setStyle({ weight: 1.6, color: "#15191c", opacity: 1 });
      e.target.bringToFront();
    },
    mouseout: (e) => e.target.setStyle(kelStyle(feature)),
  });
  layer.bindPopup(kelPopup(feature.properties), { maxWidth: 300 });
  layer.bindTooltip(
    `${feature.properties.kel} · ${MEASURES[measure].text(feature.properties[MEASURES[measure].field])}`,
    { sticky: true, direction: "top", opacity: 0.96 }
  );
}

function pointLayer(fc, kind, radius) {
  const colour = kind === "SMP" ? "#16436b" : "#a9561b";
  return L.geoJSON(fc, {
    pane: "points",
    pointToLayer: (feature, latlng) =>
      L.circleMarker(latlng, {
        radius,
        fillColor: colour,
        fillOpacity: 1,
        color: "#ffffff",
        weight: 1.4,
      }),
    onEachFeature: (feature, layer) => {
      layer.bindPopup(schoolPopup(feature.properties, kind), { maxWidth: 300 });
      layer.bindTooltip(feature.properties.nama, { direction: "top", opacity: 0.96 });
    },
  });
}

/* legenda: daftar datar mengikuti urutan lapisan peta, bukan kotak terpisah */
function drawLegend() {
  const spec = MEASURES[measure];
  const rows = spec.bins.map((bin) => {
    const n = binCounts(spec.bins, spec.field)[bin.label] || 0;
    return `<li class="legend__item"><span class="legend__sw" style="background:${bin.color}"></span><span>${bin.label}</span><span class="legend__count">${n}</span></li>`;
  });
  const extra = [];
  if (layers.iso800) extra.push(`<li class="legend__item"><span class="legend__dash" style="color:#a9561b"></span><span>Jalan kaki 800 m</span></li>`);
  if (layers.iso1600) extra.push(`<li class="legend__item"><span class="legend__dash" style="color:#16436b"></span><span>Jalan kaki 1.600 m</span></li>`);
  if (layers.smp) extra.push(`<li class="legend__item"><span class="legend__dot" style="background:#16436b"></span><span>SMP negeri</span><span class="legend__count">${counts.smp}</span></li>`);
  if (layers.sd) extra.push(`<li class="legend__item"><span class="legend__dot" style="background:#a9561b"></span><span>SD negeri</span><span class="legend__count">${counts.sd}</span></li>`);
  if (layers.kec) extra.push(`<li class="legend__item"><span class="legend__dash" style="color:#8a8f96"></span><span>Batas kecamatan</span><span class="legend__count">31</span></li>`);
  document.getElementById("legend").innerHTML = `
    <div class="legend__head"><b>Legenda</b><span>${spec.title}</span></div>
    <ul class="legend__list">${rows.join("")}${extra.join("")}</ul>`;
}

/* hitungan per kelas, dari data yang sedang dipakai */
let kelFeatures = [];
function binCounts(bins, field) {
  const out = {};
  for (const bin of bins) out[bin.label] = 0;
  for (const f of kelFeatures) {
    const v = Number(f.properties[field]);
    for (const bin of bins) {
      if (v <= bin.max) {
        out[bin.label] += 1;
        break;
      }
    }
  }
  return out;
}

async function load(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}

function initMain(geo) {
  const map = L.map("map", {
    zoomControl: false,
    zoomSnap: 0,
    minZoom: 10,
    maxZoom: 16,
    attributionControl: false,
  }).setView([-7.2575, 112.7521], 12);
  L.control.zoom({ position: "topright" }).addTo(map);

  for (const [name, z] of Object.entries({ mask: 402, kota: 403, iso: 410, kec: 415, points: 430 })) {
    map.createPane(name);
    map.getPane(name).style.zIndex = z;
  }

  addBasemap(map);

  /* luar kota ditutup kertas pekat: kontras ada di dalam batas kota */
  L.geoJSON(geo.mask, {
    pane: "mask",
    style: { fillColor: "#eef0ea", fillOpacity: 0.96, stroke: false, fillRule: "evenodd" },
    interactive: false,
  }).addTo(map);

  kelLayer = L.geoJSON(geo.kelurahan, { style: kelStyle, onEachFeature: bindKel }).addTo(map);
  L.geoJSON(geo.kota, {
    pane: "kota",
    style: { color: "#15191c", weight: 1.4, fill: false, opacity: 0.85 },
    interactive: false,
  }).addTo(map);

  iso1600Layer = L.geoJSON(geo.iso_smp_1600, {
    pane: "iso",
    style: { color: "#16436b", weight: 1.1, dashArray: "3 5", fillColor: "#16436b", fillOpacity: 0.05 },
    interactive: false,
  });
  iso800Layer = L.geoJSON(geo.iso_smp_800, {
    pane: "iso",
    style: { color: "#a9561b", weight: 1.3, dashArray: "6 4", fillColor: "#a9561b", fillOpacity: 0.09 },
    interactive: false,
  });
  kecLayer = L.geoJSON(geo.kecamatan, {
    pane: "kec",
    style: { color: "#6a7079", weight: 0.9, opacity: 0.55, fill: false },
    interactive: false,
  }).addTo(map);

  smpLayer = pointLayer(geo.sekolahSMP, "SMP", 4.4).addTo(map);
  sdLayer = pointLayer(geo.sekolahSD, "SD", 3.1);

  counts.smp = geo.sekolahSMP.features.length;
  counts.sd = geo.sekolahSD.features.length;
  drawLegend();

  map.fitBounds(kelLayer.getBounds(), { padding: [14, 14] });

  const measureButtons = [...document.querySelectorAll(".seg__btn[data-measure]")];
  const setMeasure = (value) => {
    measure = value;
    measureButtons.forEach((btn) => {
      btn.setAttribute("aria-checked", String(btn.dataset.measure === value));
      btn.tabIndex = btn.dataset.measure === value ? 0 : -1;
    });
    kelLayer.setStyle(kelStyle);
    kelLayer.eachLayer((layer) => {
      const p = layer.feature.properties;
      layer.setTooltipContent(`${p.kel} · ${MEASURES[measure].text(p[MEASURES[measure].field])}`);
    });
    drawLegend();
  };
  measureButtons.forEach((btn) => {
    btn.addEventListener("click", () => setMeasure(btn.dataset.measure));
    btn.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const next = measureButtons[(measureButtons.indexOf(btn) + step + measureButtons.length) % measureButtons.length];
      next.focus();
      setMeasure(next.dataset.measure);
    });
  });

  const toggles = {
    smp: () => smpLayer,
    sd: () => sdLayer,
    iso800: () => iso800Layer,
    iso1600: () => iso1600Layer,
    kec: () => kecLayer,
  };
  document.querySelectorAll(".chip[data-layer]").forEach((chip) => {
    chip.addEventListener("click", () => {
      const key = chip.dataset.layer;
      const on = chip.getAttribute("aria-pressed") !== "true";
      chip.setAttribute("aria-pressed", String(on));
      layers[key] = on;
      const layer = toggles[key]();
      if (on) layer.addTo(map);
      else map.removeLayer(layer);
      drawLegend();
    });
  });

  /* ---------------------------------------------------------------- layar penuh
     The whole panel goes full screen, not just the canvas, so the measure
     buttons and the layer chips stay reachable while the map is enlarged. */
  const fsButton = document.querySelector("[data-fullscreen]");
  if (fsButton) {
    const panel = document.querySelector("#peta");
    const fsLabel = fsButton.querySelector(".chip__text");
    const request = panel.requestFullscreen || panel.webkitRequestFullscreen;
    const leave = document.exitFullscreen || document.webkitExitFullscreen;

    const paint = (on) => {
      fsButton.setAttribute("aria-pressed", String(on));
      fsLabel.textContent = on ? "Keluar" : "Layar penuh";
      fsButton.setAttribute("aria-label", on ? "Keluar dari layar penuh" : "Tampilkan peta dalam layar penuh");
    };
    const settle = () => window.setTimeout(() => map.invalidateSize(), 200);

    /* iOS Safari has no element fullscreen: a fixed overlay does the same job */
    const fallback = (on) => {
      panel.classList.toggle("is-full", on);
      document.documentElement.classList.toggle("map-locked", on);
      paint(on);
      settle();
      if (!on) fsButton.focus();
    };

    fsButton.addEventListener("click", () => {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        if (leave) leave.call(document);
        return;
      }
      if (panel.classList.contains("is-full")) {
        fallback(false);
        return;
      }
      if (!request) {
        fallback(true);
        return;
      }
      try {
        const started = request.call(panel);
        if (started && typeof started.catch === "function") started.catch(() => fallback(true));
      } catch {
        fallback(true);
      }
    });

    const sync = () => {
      const on = document.fullscreenElement === panel || document.webkitFullscreenElement === panel;
      paint(on);
      settle();
      if (!on) fsButton.focus();
    };
    ["fullscreenchange", "webkitfullscreenchange"].forEach((name) =>
      document.addEventListener(name, sync)
    );
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && panel.classList.contains("is-full")) fallback(false);
    });
  }

  return map;
}

function initHero(geo) {
  const map = L.map("hero-map", {
    zoomControl: false,
    zoomSnap: 0,
    attributionControl: false,
    dragging: false,
    scrollWheelZoom: false,
    doubleClickZoom: false,
    boxZoom: false,
    keyboard: false,
    tap: false,
  });
  map.createPane("mask");
  map.getPane("mask").style.zIndex = 402;
  map.createPane("kota");
  map.getPane("kota").style.zIndex = 403;

  addBasemap(map);
  L.geoJSON(geo.mask, {
    pane: "mask",
    style: { fillColor: "#eef0ea", fillOpacity: 0.96, stroke: false, fillRule: "evenodd" },
    interactive: false,
  }).addTo(map);

  const k = L.geoJSON(geo.kelurahan, {
    style: (feature) => ({
      fillColor: binColor(RATIO_BINS, feature.properties.rasio_smp),
      fillOpacity: 0.94,
      color: "#ffffff",
      weight: 0.45,
      opacity: 0.5,
    }),
    interactive: false,
  }).addTo(map);

  L.geoJSON(geo.kota, {
    pane: "kota",
    style: { color: "#15191c", weight: 1.3, fill: false, opacity: 0.85 },
    interactive: false,
  }).addTo(map);

  L.geoJSON(geo.sekolahSMP, {
    pointToLayer: (feature, latlng) =>
      L.circleMarker(latlng, { radius: 1.9, fillColor: "#123552", fillOpacity: 1, color: "#ffffff", weight: 0.7 }),
    interactive: false,
  }).addTo(map);

  const fit = () => map.fitBounds(k.getBounds(), { padding: [16, 16], maxZoom: 12 });
  fit();
  map.whenReady(() => setTimeout(() => { map.invalidateSize(); fit(); }, 260));
  addEventListener("resize", () => { map.invalidateSize(); fit(); }, { passive: true });
  return map;
}

/* ---------------------------------------------------------------- peta SVG --
   Dua peta statis di halaman menggambar geometri yang sama dengan peta
   interaktif: satu proyeksi, satu warna per kelas.
*/
function geomParts(geom, out) {
  if (!geom) return out;
  if (geom.type === "GeometryCollection") { geom.geometries.forEach((g) => geomParts(g, out)); return out; }
  if (geom.type === "Polygon") geom.coordinates.forEach((r) => out.rings.push(r));
  else if (geom.type === "MultiPolygon") geom.coordinates.forEach((p) => p.forEach((r) => out.rings.push(r)));
  else if (geom.type === "LineString") out.lines.push(geom.coordinates);
  else if (geom.type === "MultiLineString") geom.coordinates.forEach((l) => out.lines.push(l));
  return out;
}

function cityFrame(features, W, H, pad) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const f of features) {
    const { rings } = geomParts(f.geometry, { rings: [], lines: [] });
    for (const ring of rings) for (const [x, y] of ring) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  const s = Math.min((W - pad * 2) / (x1 - x0), (H - pad * 2) / (y1 - y0));
  const ox = (W - (x1 - x0) * s) / 2;
  const oy = (H - (y1 - y0) * s) / 2;
  return { p: ([x, y]) => [ox + (x - x0) * s, oy + (y1 - y) * s] };
}

function pathOf(parts, p, close) {
  let d = "";
  for (const line of parts) {
    line.forEach((c, i) => {
      const [x, y] = p(c);
      d += (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
    });
    if (close) d += "Z";
  }
  return d;
}

function drawAreaMaps(geo) {
  const W = 1000, H = 630;
  const frame = cityFrame(kelFeatures, W, H, 8);
  const base = kelFeatures
    .map((f) => pathOf(geomParts(f.geometry, { rings: [], lines: [] }).rings, frame.p, true))
    .join("");
  const kota = pathOf(geomParts(geo.kota.features[0].geometry, { rings: [], lines: [] }).rings, frame.p, true);
  const smp = geo.sekolahSMP.features.map((f) => {
    const [x, y] = frame.p(f.geometry.coordinates);
    return { x, y };
  });

  const prio = document.getElementById("prio-map");
  if (prio) {
    const cls = { far: "", mid: "", walk: "" };
    for (const f of kelFeatures.filter((x) => Number(x.properties.smp_negeri) === 0)) {
      cls[shortKec(f.properties)] += pathOf(geomParts(f.geometry, { rings: [], lines: [] }).rings, frame.p, true);
    }
    const dots = smp.map(({ x, y }) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2"/>`).join("");
    prio.innerHTML = `
      <path d="${base}" fill="#e3e4df" stroke="#f6f7f2" stroke-width="1"/>
      <path d="${cls.far}" fill="#a9561b" fill-opacity="0.9" stroke="#f6f7f2" stroke-width="0.9"/>
      <path d="${cls.mid}" fill="#d08a4e" fill-opacity="0.94" stroke="#f6f7f2" stroke-width="0.9"/>
      <path d="${cls.walk}" fill="#16436b" fill-opacity="0.9" stroke="#f6f7f2" stroke-width="0.9"/>
      <path d="${kota}" fill="none" stroke="#15191c" stroke-width="1.6" stroke-linejoin="round" opacity="0.8"/>
      <g fill="#15191c" stroke="#ffffff" stroke-width="0.7">${dots}</g>`;
  }

  const walk = document.getElementById("walk-map");
  if (walk) {
    const iso1600 = geomParts(geo.iso_smp_1600.features[0].geometry, { rings: [], lines: [] });
    const iso800 = geomParts(geo.iso_smp_800.features[0].geometry, { rings: [], lines: [] });
    const dots = smp.map(({ x, y }) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.1"/>`).join("");
    walk.innerHTML = `
      <path d="${base}" fill="#e8e9e3" stroke="#d6d7d1" stroke-width="1"/>
      <path d="${pathOf(iso1600.rings, frame.p, true)}" fill="#aec6dd" fill-opacity="0.42" fill-rule="evenodd"/>
      <path d="${pathOf(iso1600.lines, frame.p, false)}" fill="none" stroke="#16436b" stroke-width="1.1" stroke-dasharray="3 4" opacity="0.7"/>
      <path d="${pathOf(iso800.rings, frame.p, true)}" fill="#d08a4e" fill-opacity="0.62" fill-rule="evenodd"/>
      <path d="${pathOf(iso800.lines, frame.p, false)}" fill="none" stroke="#a9561b" stroke-width="1.4" stroke-dasharray="6 4"/>
      <path d="${kota}" fill="none" stroke="#15191c" stroke-width="1.5" stroke-linejoin="round" opacity="0.75"/>
      <g fill="#15191c" stroke="#ffffff" stroke-width="0.8">${dots}</g>`;
  }
}

/* ---------------------------------------------------------------- grafik -- */

function median(values) {
  const a = [...values].map(Number).filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return 0;
  const n = a.length;
  return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
}

function renderStrip(features) {
  const countsByBin = RATIO_BINS.map((bin) => features.filter((f) => Number(f.properties.rasio_smp) <= bin.max).length);
  const before = (i) => (i === 0 ? 0 : countsByBin[i - 1]);
  const n = RATIO_BINS.map((_, i) => countsByBin[i] - before(i));
  const total = features.length;
  const bars = RATIO_BINS.map((bin, i) => ({ bin, n: n[i] })).filter((b) => b.n > 0);
  const el = document.getElementById("strip");
  el.innerHTML = `<div class="strip__grid" style="grid-template-columns:${bars.map((b) => `minmax(58px, ${b.n}fr)`).join(" ")}">${bars.map(({ bin, n: c }) => {
    const dots = Array.from({ length: c }, () => `<i class="strip__dot" style="background:${bin.color}"></i>`).join("");
    return `<div class="strip__col"><span class="strip__dots">${dots}</span></div>`;
  }).join("")}</div><ul class="strip__key">${RATIO_BINS.map((bin, i) => `<li><i style="background:${bin.color}"></i>${bin.label} kursi ${n[i]}</li>`).join("")}</ul>`;
  el.setAttribute("aria-label", `Unit chart ${total} kelurahan menurut rasio daya tampung SMP: ${RATIO_BINS.map((b, i) => `${n[i]} kelurahan pada kelas ${b.label}`).join(", ")}.`);
}

function renderDumbbell(features) {
  const kecs = [...new Set(features.map((f) => f.properties.kec))];
  const rows = kecs
    .map((kec) => {
      const group = features.filter((f) => f.properties.kec === kec);
      return {
        kec,
        m800: median(group.map((f) => f.properties.pct_smp_800)),
        m1600: median(group.map((f) => f.properties.pct_smp_1600)),
      };
    })
    .sort((a, b) => a.m800 - b.m800);

  const el = document.getElementById("dumbbell");
  const row = (r) => {
    const a = Math.max(0, Math.min(100, r.m800));
    const b = Math.max(0, Math.min(100, r.m1600));
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    return `<div class="db__row">
      <span class="db__name">${r.kec}</span>
      <span class="db__track" aria-hidden="true">
        <span class="db__line" style="left:${lo}%;width:${Math.max(hi - lo, 0.6)}%"></span>
        <span class="db__dot" style="left:${a}%;background:#a9561b" title="800 m"></span>
        <span class="db__dot" style="left:${b}%;background:#16436b;top:2px" title="1.600 m"></span>
      </span>
      <span class="db__val">${dec(r.m800)}</span>
      <span class="db__val">${dec(r.m1600)}</span>
    </div>`;
  };
  el.innerHTML = rows.map(row).join("");

  // the table alternative stays in the document for screen readers
  const sr = document.createElement("div");
  sr.className = "sr-only";
  sr.innerHTML = `<table><caption>Median cakupan jalan kaki per kecamatan.</caption><thead><tr><th>Kecamatan</th><th>800 m</th><th>1.600 m</th></tr></thead><tbody>${rows
    .map((r) => `<tr><td>${r.kec}</td><td>${dec(r.m800)}%</td><td>${dec(r.m1600)}%</td></tr>`)
    .join("")}</tbody></table>`;
  el.parentElement.appendChild(sr);
}

function renderScatter(features) {
  const noSmp = features.filter((f) => Number(f.properties.smp_negeri) === 0);
  const W = 520;
  const H = 320;
  const ml = 36;
  const mr = 14;
  const mt = 12;
  const mb = 30;
  const x = (v) => ml + (Number(v) / 100) * (W - ml - mr);
  const y = (v) => mt + (1 - Number(v) / 100) * (H - mt - mb);

  const grid = [0, 25, 50, 75, 100]
    .map(
      (t) => `
      <line x1="${x(t)}" y1="${mt}" x2="${x(t)}" y2="${H - mb}" stroke="#e3e4df" stroke-width="1"/>
      <text x="${x(t)}" y="${H - mb + 13}" text-anchor="middle" font-size="9.5" fill="#5a646b">${t}</text>
      <line x1="${ml}" y1="${y(t)}" x2="${W - mr}" y2="${y(t)}" stroke="#e3e4df" stroke-width="1"/>
      <text x="${ml - 6}" y="${y(t) + 3}" text-anchor="end" font-size="9.5" fill="#5a646b">${t}</text>`
    )
    .join("");

  const guide = `
    <line x1="${x(10)}" y1="${mt}" x2="${x(10)}" y2="${H - mb}" stroke="#a9561b" stroke-width="1" stroke-dasharray="3 4" opacity="0.55"/>
    <line x1="${ml}" y1="${y(80)}" x2="${W - mr}" y2="${y(80)}" stroke="#16436b" stroke-width="1" stroke-dasharray="3 4" opacity="0.45"/>`;

  const dots = noSmp
    .map((f) => {
      const p = f.properties;
      const pat = shortKec(p);
      const fill = pat === "far" ? "#a9561b" : pat === "mid" ? "#d08a4e" : "#16436b";
      return `<circle cx="${x(p.pct_smp_800).toFixed(1)}" cy="${y(p.pct_smp_1600).toFixed(1)}" r="3.5" fill="${fill}" fill-opacity="0.88" stroke="#fff" stroke-width="0.7"><title>${p.kel} (${p.kec}): 800 m ${dec(p.pct_smp_800)}%, 1.600 m ${dec(p.pct_smp_1600)}%</title></circle>`;
    })
    .join("");

  const label = (name, a, b, dx, dy, anchor) =>
    `<text x="${x(a) + dx}" y="${y(b) + dy}" font-size="9.5" font-weight="500" fill="#15191c" text-anchor="${anchor}">${name}</text>`;

  document.getElementById("scatter").innerHTML = `
    ${grid}${guide}
    <g>${dots}</g>
    ${label("Wonokusumo", 3.2, 96.8, 7, 2, "start")}
    ${label("Putat Jaya", 0.2, 42.1, 8, 3, "start")}
    ${label("Morokrembangan", 1.0, 22.0, 8, 3, "start")}
    <text x="${(ml + W - mr) / 2}" y="${H - 4}" text-anchor="middle" font-size="9.5" fill="#5a646b">Cakupan 800 m (%)</text>
    <text x="11" y="${(mt + H - mb) / 2}" text-anchor="middle" font-size="9.5" fill="#5a646b" transform="rotate(-90 11 ${(mt + H - mb) / 2})">Cakupan 1.600 m (%)</text>`;

  const sr = document.createElement("div");
  sr.className = "sr-only";
  sr.innerHTML = `<table><caption>98 kelurahan tanpa SMP negeri, cakupan 800 m dan 1.600 m.</caption><thead><tr><th>Kelurahan</th><th>Kecamatan</th><th>800 m</th><th>1.600 m</th></tr></thead><tbody>${noSmp
    .map((f) => `<tr><td>${f.properties.kel}</td><td>${f.properties.kec}</td><td>${dec(f.properties.pct_smp_800)}%</td><td>${dec(f.properties.pct_smp_1600)}%</td></tr>`)
    .join("")}</tbody></table>`;
  document.getElementById("scatter").parentElement.appendChild(sr);
}

function renderHist(features) {
  const bins = [0, 10, 25, 50, Infinity];
  const labels = ["0%", "0–10", "10–25", "25–50", ">50"];
  const colors = ["#a9561b", "#d08a4e", "#e6c9a4", "#aec6dd", "#16436b"];
  const counts2 = [0, 0, 0, 0, 0];
  for (const f of features) {
    const v = Number(f.properties.pct_smp_800);
    for (let i = 0; i < bins.length; i++) {
      if (v <= bins[i]) { counts2[i] += 1; break; }
    }
  }
  const max = Math.max(...counts2);
  const W = 420;
  const H = 172;
  const base = 138;
  const top = 24;
  const bw = 58;
  const gap = 14;
  const x0 = 26;
  const bars = counts2
    .map((v, i) => {
      const h = (v / max) * (base - top);
      const x = x0 + i * (bw + gap);
      return `
        <rect x="${x}" y="${base - h}" width="${bw}" height="${h}" rx="1.5" fill="${colors[i]}"/>
        <text x="${x + bw / 2}" y="${base - h - 7}" text-anchor="middle" font-size="11" fill="#15191c">${v}</text>
        <text x="${x + bw / 2}" y="${base + 16}" text-anchor="middle" font-size="9.5" fill="#5a646b">${labels[i]}</text>`;
    })
    .join("");
  document.getElementById("hist").innerHTML = `
    <line x1="${x0 - 6}" y1="${base}" x2="${W - 12}" y2="${base}" stroke="#c3c5bf" stroke-width="1"/>
    ${bars}`;
}

function renderPrioTable(features) {
  const rows = features
    .filter((f) => Number(f.properties.smp_negeri) === 0)
    .sort((a, b) => b.properties.usia_13_15 - a.properties.usia_13_15)
    .slice(0, 10);
  document.getElementById("prio-body").innerHTML = rows
    .map(({ properties: p }) => {
      const pat = PATTERN[shortKec(p)];
      return `<tr>
        <td class="tbl__name">${p.kel}</td>
        <td class="tbl__kec col-kec">${p.kec}</td>
        <td class="r n">${nf.format(p.usia_13_15)}</td>
        <td class="r n">${dec(p.pct_smp_800)}%</td>
        <td class="r n">${dec(p.pct_smp_1600)}%</td>
        <td class="col-tag"><span class="tag ${pat.tag}"><i></i>${pat.label}</span></td>
      </tr>`;
    })
    .join("");
}

/* ------------------------------------------------------------------- nav -- */
function initNav() {
  const links = [...document.querySelectorAll(".nav__links .nav__link")];
  const sections = links.map((a) => document.querySelector(a.getAttribute("href"))).filter(Boolean);
  if (sections.length) {
    let queued = false;
    const mark = () => {
      queued = false;
      const line = window.scrollY + Math.round(window.innerHeight * 0.35);
      let current = null;
      for (const s of sections) if (s.offsetTop <= line) current = s;
      for (const a of links) {
        if (current && a.hash === `#${current.id}`) a.setAttribute("aria-current", "location");
        else a.removeAttribute("aria-current");
      }
    };
    const queue = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(mark);
    };
    addEventListener("scroll", queue, { passive: true });
    addEventListener("resize", queue);
    mark();
  }

  const nav = document.getElementById("nav");
  const toggle = document.getElementById("nav-toggle");
  if (!nav || !toggle) return;
  const setOpen = (open) => {
    nav.dataset.open = String(open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Tutup menu" : "Menu");
    document.body.style.overflow = open ? "hidden" : "";
  };
  toggle.addEventListener("click", () => setOpen(nav.dataset.open !== "true"));
  nav.querySelectorAll(".nav__panel a").forEach((a) => a.addEventListener("click", () => setOpen(false)));
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && nav.dataset.open === "true") {
      setOpen(false);
      toggle.focus();
    }
  });
  addEventListener("resize", () => {
    if (innerWidth > 768 && nav.dataset.open === "true") setOpen(false);
  }, { passive: true });
}

/* ------------------------------------------------------------------ boot -- */
(async function start() {
  try {
    const [kelurahan, kecamatan, sekolah, iso800, iso1600, pens, mask, kota] = await Promise.all([
      load("data/kelurahan.geojson"),
      load("data/kecamatan.geojson"),
      load("data/sekolah.geojson"),
      load("data/iso_smp_800.geojson"),
      load("data/iso_smp_1600.geojson"),
      load("data/pens.geojson"),
      load("data/mask.geojson"),
      load("data/kota.geojson"),
    ]);

    const geo = {
      kelurahan,
      kecamatan,
      mask,
      kota,
      sekolahSMP: { type: "FeatureCollection", features: sekolah.features.filter((f) => f.properties.jenjang === "SMP") },
      sekolahSD: { type: "FeatureCollection", features: sekolah.features.filter((f) => f.properties.jenjang === "SD") },
      iso_smp_800: iso800,
      iso_smp_1600: iso1600,
    };

    kelFeatures = kelurahan.features;
    mainMap = initMain(geo);
    initHero(geo);

    /* grafik: dari berkas yang sama dengan peta */
    renderStrip(kelFeatures);
    renderDumbbell(kelFeatures);
    renderScatter(kelFeatures);
    renderHist(kelFeatures);
    renderPrioTable(kelFeatures);
    drawAreaMaps(geo);

    const pensPoint = pens.features[0];
    if (pensPoint) {
      L.circleMarker([pensPoint.geometry.coordinates[1], pensPoint.geometry.coordinates[0]], {
        pane: "points",
        radius: 6,
        fillColor: "#15191c",
        fillOpacity: 1,
        color: "#ffffff",
        weight: 2.4,
      })
        .bindPopup(`<div class="pop"><p class="pop__kec">Pusat studi kasus</p><p class="pop__name">PENS</p><p class="pop__foot">Politeknik Elektronika Negeri Surabaya, Jl. Raya ITS. Digitasi jaringan pejalan kaki radius 1.500 m.</p></div>`, { maxWidth: 280 })
        .addTo(mainMap);
    }

    setTimeout(() => mainMap.invalidateSize(), 180);
    initNav();
  } catch (error) {
    console.error(error);
    const legend = document.getElementById("legend");
    if (legend) legend.innerHTML = `<div class="legend__head"><b>Legenda</b></div><p style="font-size:12px">Data tidak dapat dimuat. Buka halaman ini lewat server lokal, bukan dari berkas langsung.</p>`;
  }
})();
