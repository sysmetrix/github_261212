"use strict";

const DATA_URL = "data/places.json";
const KOREA_VIEW = { center: [36.3, 127.8], zoom: 7 };
// 장소가 아직 없는 지역은 이 위치로 지도를 보여 줍니다.
const FALLBACK_VIEWS = { "제주도": { center: [33.38, 126.55], zoom: 9 } };
const WIDE_QUERY = window.matchMedia("(min-width: 821px)");

const regionsEl = document.getElementById("regions");
const cardsEl = document.getElementById("cards");
const statusEl = document.getElementById("status");
const mapEl = document.getElementById("map");

let places = [];
let currentRegion = null;
let activeIndex = null;
let map = null;
let markerLayer = null;
const markers = new Map();  // 장소 번호 -> 지도 핀
const cardEls = new Map();  // 장소 번호 -> 카드

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle("error", isError);
}

function isHttpUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function hasCoords(place) {
  return Number.isFinite(place.lat) && Number.isFinite(place.lng);
}

/* ---------- 지도 ---------- */

function pinIcon(active) {
  const size = active ? 32 : 24;
  return L.divIcon({
    className: "pin-wrap",
    html: `<span class="pin${active ? " active" : ""}"></span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function makePopup(place) {
  const box = document.createElement("div");
  const title = document.createElement("h4");
  title.className = "popup-title";
  title.textContent = place.name;
  const kind = document.createElement("span");
  kind.className = "popup-kind";
  kind.textContent = place.kind;
  const desc = document.createElement("p");
  desc.className = "popup-desc";
  desc.textContent = place.desc;
  box.append(title, kind, desc);
  return box;
}

function initMap() {
  if (typeof L === "undefined") {
    mapEl.classList.add("map-error");
    mapEl.textContent = "지도를 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요. (카드는 그대로 볼 수 있어요.)";
    return;
  }
  map = L.map(mapEl).setView(KOREA_VIEW.center, KOREA_VIEW.zoom);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
  markerLayer = L.layerGroup().addTo(map);

  places.forEach((place, index) => {
    if (!hasCoords(place)) return;
    const marker = L.marker([place.lat, place.lng], {
      icon: pinIcon(false),
      title: place.name,
      alt: place.name,
      riseOnHover: true,
    });
    marker.bindPopup(makePopup(place));
    marker.on("click", () => selectPlace(index, { fromMap: true }));
    markers.set(index, marker);
  });
}

function showMarkers(indices, region) {
  if (!map) return;
  markerLayer.clearLayers();
  const points = [];
  for (const i of indices) {
    const marker = markers.get(i);
    if (!marker) continue;
    marker.addTo(markerLayer);
    points.push(marker.getLatLng());
  }
  if (points.length === 0) {
    const view = FALLBACK_VIEWS[region] || KOREA_VIEW;
    map.setView(view.center, view.zoom, { animate: false });
  } else if (points.length === 1) {
    map.setView(points[0], 14, { animate: false });
  } else {
    map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 15, animate: false });
  }
}

/* ---------- 카드 ---------- */

function makeCard(place, index) {
  const li = document.createElement("li");
  li.className = "card";

  const head = document.createElement("div");
  head.className = "card-head";
  const name = document.createElement("h3");
  name.textContent = place.name;
  const kind = document.createElement("span");
  kind.className = "kind";
  kind.textContent = place.kind;
  head.append(name, kind);

  const desc = document.createElement("p");
  desc.className = "desc";
  desc.textContent = place.desc;

  const actions = document.createElement("div");
  actions.className = "card-actions";

  if (markers.has(index)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "map-btn";
    btn.textContent = "지도에서 보기";
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      selectPlace(index);
    });
    actions.append(btn);
    li.addEventListener("click", () => selectPlace(index));
  }

  if (isHttpUrl(place.source)) {
    const link = document.createElement("a");
    link.href = place.source;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "출처 보기";
    link.addEventListener("click", (e) => e.stopPropagation());
    actions.append(link);
  }

  li.append(head, desc, actions);
  return li;
}

/* ---------- 선택 상태 ---------- */

function setActive(index) {
  if (activeIndex !== null) {
    if (map && markers.has(activeIndex)) markers.get(activeIndex).setIcon(pinIcon(false));
    const prev = cardEls.get(activeIndex);
    if (prev) prev.classList.remove("active");
  }
  activeIndex = index;
  if (index !== null) {
    if (map && markers.has(index)) markers.get(index).setIcon(pinIcon(true));
    const card = cardEls.get(index);
    if (card) card.classList.add("active");
  }
}

function selectRegion(region) {
  currentRegion = region;
  setActive(null);

  for (const btn of regionsEl.querySelectorAll(".chip")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.region === region));
  }

  const indices = [];
  places.forEach((p, i) => { if (p.region === region) indices.push(i); });

  cardEls.clear();
  const cards = indices.map((i) => {
    const card = makeCard(places[i], i);
    cardEls.set(i, card);
    return card;
  });
  cardsEl.replaceChildren(...cards);
  showMarkers(indices, region);

  setStatus(indices.length === 0
    ? `${region}의 장소는 아직 준비 중이에요.`
    : `${region}에서 갈 만한 곳 ${indices.length}곳`);
}

function selectPlace(index, { fromMap = false } = {}) {
  const place = places[index];
  if (place.region !== currentRegion) selectRegion(place.region);
  setActive(index);

  const marker = markers.get(index);
  if (marker && !fromMap) {
    map.flyTo(marker.getLatLng(), Math.max(map.getZoom(), 14), { duration: 0.6 });
    marker.openPopup();
    mapEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
  } else if (marker) {
    marker.openPopup();
  }
  if (fromMap && WIDE_QUERY.matches) {
    const card = cardEls.get(index);
    if (card) card.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

function renderRegions(regions) {
  const buttons = regions.map((region) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip";
    btn.dataset.region = region;
    btn.setAttribute("aria-pressed", "false");
    btn.textContent = region;
    btn.addEventListener("click", () => selectRegion(region));
    return btn;
  });
  regionsEl.replaceChildren(...buttons);
}

async function init() {
  try {
    // 장소 목록이 새로 올라오면 바로 보이도록, 매번 바뀐 게 있는지 서버에 먼저 확인합니다
    const res = await fetch(DATA_URL, { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data.regions) || !Array.isArray(data.places)) {
      throw new Error("데이터 형식이 올바르지 않아요");
    }
    places = data.places;
    renderRegions(data.regions);
    initMap();
    showMarkers([...markers.keys()], null); // 처음에는 모든 장소를 지도에 보여 줍니다
    setStatus("위에서 지역을 고르거나, 지도의 파란 점을 눌러 보세요.");
  } catch (err) {
    console.error(err);
    setStatus(
      "장소 데이터를 불러오지 못했어요. 파일을 더블클릭해서 열었다면, 간단한 웹 서버(또는 GitHub Pages)로 열어 주세요.",
      true
    );
  }
}

init();
