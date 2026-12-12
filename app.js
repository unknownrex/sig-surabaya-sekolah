/*
  Peta Sekolah Surabaya - Leaflet front end.

  Layers are drawn from four GeoJSON files in ./data. Two maps share the same
  data: a quiet preview in the hero and the interactive map in #peta. The
  choropleth has two measures (seats per 100 children, share of the kelurahan
  inside the 800 m isochrone); the remaining layers are plain toggles.
*/

const nf = new Intl.NumberFormat("id-ID");

/* A deficit-to-surplus ramp: rust marks a kelurahan whose public SMP cannot seat
   its own children, sand the middle, deep blue a surplus. Both measures share the
   ramp so switching them changes the breaks, never the reading direction. */
const RATIO_BINS = [
  { max: 0, label: "0 · tanpa kursi", color: "#a9561b" },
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
    text: (v) => `${nf.format(Math.round(v * 10) / 10)} kursi`,
  },
  cakupan: {
    field: "pct_smp_800",
    bins: COVER_BINS,
    title: "Luas kelurahan dalam radius 800 m",
    text: (v) => `${nf.format(Math.round(v * 10) / 10)}%`,
  },
};

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas";

/* The basemap draws into divs, not <img> tags: a tiled map is not a photograph,
   and a reader of the page is better served by one labelled map than by 60 tiles. */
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

function addBasemap(map, pane) {
  new BgTile(`${ESRI}/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 16 }).addTo(map);
  if (pane && !map.getPane(pane)) {
    map.createPane(pane);
    map.getPane(pane).style.zIndex = 425;
  }
  new BgTile(`${ESRI}/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}`, {
    maxZoom: 16,
    pane: pane || "tilePane",
  }).addTo(map);
}

let measure = "rasio";
let kelLayer = null;
let smpLayer = null;
let sdLayer = null;
let iso800Layer = null;
let iso1600Layer = null;
let kecLayer = null;
let mainMap = null;
const layers = {};

const binColor = (bins, value) => {
  const v = Number(value);
  if (!Number.isFinite(v)) return "#241a1a";
  for (const bin of bins) if (v <= bin.max) return bin.color;
  return bins[bins.length - 1].color;
};

const gauge = (v, max, color) => {
  const pct = Math.max(0, Math.min(100, (Number(v) / max) * 100));
  return `<span style="display:inline-block;width:64px;height:4px;border-radius:2px;background:rgb(255 255 255 / .12);vertical-align:middle;margin-left:6px"><span style="display:block;width:${pct}%;height:100%;border-radius:2px;background:${color}"></span></span>`;
};

function kelPopup(p) {
  const ratio = Number(p.rasio_smp);
  const cover800 = Number(p.pct_smp_800);
  const cover1600 = Number(p.pct_smp_1600);
  return `
    <div class="pop">
      <p class="pop__kec">${p.kec}</p>
      <p class="pop__name">${p.kel}</p>
      <dl>
        <dt>Anak usia 13–15</dt><dd>${nf.format(p.usia_13_15)}</dd>
        <dt>SMP negeri</dt><dd>${nf.format(p.smp_negeri)}</dd>
        <dt>Kapasitas SMP</dt><dd>${nf.format(p.smp_kapasitas)}</dd>
        <dt>Rasio daya tampung</dt><dd>${nf.format(Math.round(ratio * 10) / 10)} / 100${gauge(ratio, 100, "#f2a95e")}</dd>
        <dt>Luas dalam 800 m</dt><dd>${nf.format(Math.round(cover800 * 10) / 10)}%${gauge(cover800, 100, "#9fd3e2")}</dd>
        <dt>Luas dalam 1.600 m</dt><dd>${nf.format(Math.round(cover1600 * 10) / 10)}%</dd>
        <dt>SD negeri</dt><dd>${nf.format(p.sd_negeri)}</dd>
      </dl>
      <p class="pop__foot">Rasio = kursi negeri ÷ anak usia sekolah × 100. Cakupan dihitung dari isochrone jaringan pejalan kaki.</p>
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
      <p class="pop__foot" style="color:#8891a1"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${colour};margin-right:6px"></span>${p.alamat || "Alamat tidak tersedia"}</p>
    </div>`;
}

function kelStyle(feature) {
  const spec = MEASURES[measure];
  return {
    fillColor: binColor(spec.bins, feature.properties[spec.field]),
    fillOpacity: 0.9,
    color: "#2b3648",
    weight: 0.7,
  };
}

function bindKel(feature, layer) {
  layer.on({
    mouseover: (e) => {
      e.target.setStyle({ weight: 2, color: "#0f1b2b" });
      e.target.bringToFront();
    },
    mouseout: (e) => {
      e.target.setStyle(kelStyle(feature));
    },
  });
  layer.bindPopup(kelPopup(feature.properties), { maxWidth: 300 });
  layer.bindTooltip(
    `${feature.properties.kel} · ${MEASURES[measure].text(feature.properties[MEASURES[measure].field])}`,
    { sticky: true, direction: "top", opacity: 0.95 }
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
        weight: 1.3,
      }),
    onEachFeature: (feature, layer) => {
      layer.bindPopup(schoolPopup(feature.properties, kind), { maxWidth: 300 });
      layer.bindTooltip(feature.properties.nama, { direction: "top", opacity: 0.95 });
    },
  });
}

function drawLegend(counts) {
  const spec = MEASURES[measure];
  const head = `<span class="map-legend__head"><span>Legenda</span><span>${spec.title}</span></span>`;
  const parts = [head];
  for (const bin of spec.bins) {
    parts.push(
      `<span class="map-legend__item"><span class="map-legend__sw" style="background:${bin.color}"></span>${bin.label}</span>`
    );
  }
  if (layers.iso800) parts.push(`<span class="map-legend__item"><span class="map-legend__dash" style="border-color:#2c6f9e"></span>Isochrone 800 m</span>`);
  if (layers.iso1600) parts.push(`<span class="map-legend__item"><span class="map-legend__dash" style="border-color:#6f9dc6"></span>Isochrone 1.600 m</span>`);
  if (layers.smp) parts.push(`<span class="map-legend__item"><span class="map-legend__dot" style="background:#16436b"></span>SMP negeri (${counts.smp})</span>`);
  if (layers.sd) parts.push(`<span class="map-legend__item"><span class="map-legend__dot" style="background:#a9561b"></span>SD negeri (${counts.sd})</span>`);
  document.getElementById("legend").innerHTML = parts.join("");
}

async function load(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}

function initMain(geo) {
  const map = L.map("map", {
    zoomControl: false,
    minZoom: 10,
    maxZoom: 16,
    scrollWheelZoom: true,
    attributionControl: false,
  }).setView([-7.2575, 112.7521], 12);
  L.control.zoom({ position: "topright" }).addTo(map);

  map.createPane("mask");
  map.getPane("mask").style.zIndex = 402;
  map.createPane("kota");
  map.getPane("kota").style.zIndex = 403;
  map.createPane("iso");
  map.getPane("iso").style.zIndex = 410;
  map.createPane("kec");
  map.getPane("kec").style.zIndex = 415;
  map.createPane("labels");
  map.getPane("labels").style.zIndex = 425;
  map.createPane("points");
  map.getPane("points").style.zIndex = 430;

  addBasemap(map, "labels");

  /* the surroundings fade under a near-white veil, so the city footprint and its
     fills carry the contrast; the city edge is then re-drawn as a hard line */
  L.geoJSON(geo.mask, {
    pane: "mask",
    style: { fillColor: "#f2f5f9", fillOpacity: 0.78, stroke: false, fillRule: "evenodd" },
    interactive: false,
  }).addTo(map);

  kelLayer = L.geoJSON(geo.kelurahan, { style: kelStyle, onEachFeature: bindKel }).addTo(map);
  L.geoJSON(geo.kota, {
    pane: "kota",
    style: { color: "#202b3d", weight: 1.7, fill: false },
    interactive: false,
  }).addTo(map);
  iso1600Layer = L.geoJSON(geo.iso_smp_1600, {
    pane: "iso",
    style: { color: "#6f9dc6", weight: 1.2, dashArray: "3 5", fillColor: "#6f9dc6", fillOpacity: 0.06 },
    interactive: false,
  });
  iso800Layer = L.geoJSON(geo.iso_smp_800, {
    pane: "iso",
    style: { color: "#2c6f9e", weight: 1.4, dashArray: "6 4", fillColor: "#3c6f9e", fillOpacity: 0.1 },
    interactive: false,
  });
  kecLayer = L.geoJSON(geo.kecamatan, {
    pane: "kec",
    style: { color: "#4a5768", weight: 1.1, opacity: 0.6, fill: false, dashArray: "1 0" },
    interactive: false,
  }).addTo(map);
  smpLayer = pointLayer(geo.sekolahSMP, "SMP", 4.5).addTo(map);
  sdLayer = pointLayer(geo.sekolahSD, "SD", 3.2);

  layers.smp = true;
  layers.sd = false;
  layers.iso800 = false;
  layers.iso1600 = false;

  const counts = { smp: geo.sekolahSMP.features.length, sd: geo.sekolahSD.features.length };
  drawLegend(counts);

  map.fitBounds(kelLayer.getBounds(), { padding: [8, 8] });

  document.querySelectorAll('input[name="ukuran"]').forEach((input) => {
    input.addEventListener("change", () => {
      if (!input.checked) return;
      measure = input.value;
      kelLayer.setStyle(kelStyle);
      kelLayer.eachLayer((layer) => {
        const p = layer.feature.properties;
        layer.setTooltipContent(`${p.kel} · ${MEASURES[measure].text(p[MEASURES[measure].field])}`);
      });
      drawLegend(counts);
    });
  });

  const toggles = {
    "lyr-smp": { get: () => smpLayer, set: (on) => (layers.smp = on) },
    "lyr-sd": { get: () => sdLayer, set: (on) => (layers.sd = on) },
    "lyr-iso800": { get: () => iso800Layer, set: (on) => (layers.iso800 = on) },
    "lyr-iso1600": { get: () => iso1600Layer, set: (on) => (layers.iso1600 = on) },
    "lyr-kec": { get: () => kecLayer, set: () => {} },
  };
  for (const [id, spec] of Object.entries(toggles)) {
    const box = document.getElementById(id);
    box.addEventListener("change", () => {
      const layer = spec.get();
      if (box.checked) layer.addTo(map);
      else map.removeLayer(layer);
      spec.set(box.checked);
      drawLegend(counts);
    });
  }

  return map;
}

function initHero(geo) {
  const map = L.map("hero-map", {
    zoomControl: false,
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
  map.createPane("labels");
  map.getPane("labels").style.zIndex = 425;
  addBasemap(map, "labels");
  L.geoJSON(geo.mask, {
    pane: "mask",
    style: { fillColor: "#f2f5f9", fillOpacity: 0.78, stroke: false, fillRule: "evenodd" },
    interactive: false,
  }).addTo(map);
  const k = L.geoJSON(geo.kelurahan, {
    style: (feature) => ({
      fillColor: binColor(RATIO_BINS, feature.properties.rasio_smp),
      fillOpacity: 0.92,
      color: "#2b3648",
      weight: 0.6,
    }),
    interactive: false,
  }).addTo(map);
  L.geoJSON(geo.kota, {
    pane: "kota",
    style: { color: "#202b3d", weight: 1.5, fill: false },
    interactive: false,
  }).addTo(map);
  L.geoJSON(geo.sekolahSMP, {
    pointToLayer: (feature, latlng) =>
      L.circleMarker(latlng, { radius: 1.9, fillColor: "#123552", fillOpacity: 1, color: "#ffffff", weight: 0.7 }),
    interactive: false,
  }).addTo(map);
  map.fitBounds(k.getBounds(), { padding: [10, 10] });
  setTimeout(() => {
    map.invalidateSize();
    map.fitBounds(k.getBounds(), { padding: [10, 10] });
  }, 400);
  return map;
}

/* the bar marks the section on screen: the page has three long sections and a fixed bar */
function initNavState() {
  const links = [...document.querySelectorAll(".nav__link")];
  const sections = links
    .map((a) => document.querySelector(a.getAttribute("href")))
    .filter(Boolean);
  if (!sections.length) return;
  let queued = false;
  const mark = () => {
    queued = false;
    const line = window.scrollY + Math.round(window.innerHeight * 0.35);
    let current = sections[0];
    for (const s of sections) if (s.offsetTop <= line) current = s;
    for (const a of links) {
      if (a.hash === `#${current.id}`) a.setAttribute("aria-current", "page");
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

(async function start() {
  const legend = document.getElementById("legend");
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
      sekolahSMP: {
        type: "FeatureCollection",
        features: sekolah.features.filter((f) => f.properties.jenjang === "SMP"),
      },
      sekolahSD: {
        type: "FeatureCollection",
        features: sekolah.features.filter((f) => f.properties.jenjang === "SD"),
      },
      iso_smp_800: iso800,
      iso_smp_1600: iso1600,
    };

    mainMap = initMain(geo);
    initHero(geo);

    const pensPoint = pens.features[0];
    if (pensPoint) {
      L.circleMarker([pensPoint.geometry.coordinates[1], pensPoint.geometry.coordinates[0]], {
        pane: "points",
        radius: 6,
        fillColor: "#0a0d14",
        fillOpacity: 1,
        color: "#ffffff",
        weight: 2.5,
      })
        .bindPopup(`<div class="pop"><p class="pop__kec">Pusat studi kasus</p><p class="pop__name">PENS</p><p class="pop__foot">Politeknik Elektronika Negeri Surabaya, Jl. Raya ITS. Digitasi jaringan pejalan kaki radius 1.500 m.</p></div>`, { maxWidth: 280 })
        .addTo(mainMap);
    }

    setTimeout(() => mainMap.invalidateSize(), 200);
    initNavState();
  } catch (error) {
    legend.innerHTML = `<span class="map-legend__head"><span>Legenda</span></span><span>Data tidak dapat dimuat: ${error.message}</span>`;
    console.error(error);
  }
})();
