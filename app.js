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
const indoorEl = document.getElementById("indoor-only");
const indoorToggleEl = document.getElementById("indoor-toggle");

let places = [];
let currentRegion = null;
let activeIndex = null;
let indoorOnly = false;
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

// 사진이 없거나 열리지 않을 때 대신 보여 주는 임시 그림
const PLACEHOLDER = "images/placeholder.svg";

function makePhoto(place) {
  const fig = document.createElement("figure");
  fig.className = "photo";

  const img = document.createElement("img");
  img.loading = "lazy";
  img.decoding = "async";
  const credit = document.createElement("figcaption");

  const showPlaceholder = () => {
    img.src = PLACEHOLDER;
    img.alt = ""; // 장식용 그림이라 화면 낭독기에서는 건너뜁니다
    credit.remove();
    fig.classList.add("placeholder");
  };

  if (isHttpUrl(place.image)) {
    img.src = place.image;
    img.alt = `${place.name} 사진`;
    img.referrerPolicy = "no-referrer";
    img.addEventListener("error", showPlaceholder, { once: true });
    if (place.imageCredit) {
      if (isHttpUrl(place.imageLink)) {
        const a = document.createElement("a");
        a.href = place.imageLink;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = `사진: ${place.imageCredit}`;
        a.addEventListener("click", (e) => e.stopPropagation());
        credit.append(a);
      } else {
        credit.textContent = `사진: ${place.imageCredit}`;
      }
    }
  } else {
    showPlaceholder();
  }

  fig.append(img);
  if (credit.childNodes.length) fig.append(credit);
  return fig;
}

function makeCard(place, index) {
  const li = document.createElement("li");
  li.className = "card";

  const photo = makePhoto(place);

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

  li.append(photo, head, desc, actions);
  return li;
}

/* ---------- 선택 상태 ---------- */

// 지금 화면에 보여 줄 장소 번호들. region이 null이면 전체, '실내만 보기'가 켜져 있으면 indoor가 true인 곳만.
function visibleIndices(region) {
  const list = [];
  places.forEach((p, i) => {
    if (region !== null && p.region !== region) return;
    if (indoorOnly && p.indoor !== true) return;
    list.push(i);
  });
  return list;
}

function regionStatus(region, count) {
  if (!places.some((p) => p.region === region)) {
    return `${region}의 장소는 아직 준비 중이에요.`;
  }
  if (indoorOnly) {
    return count === 0
      ? `${region}에는 비 오는 날 갈 만한 실내 장소가 아직 없어요.`
      : `${region}에서 비 와도 갈 만한 실내 ${count}곳`;
  }
  return `${region}에서 갈 만한 곳 ${count}곳`;
}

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

function markRegionButtons(region) {
  for (const btn of regionsEl.querySelectorAll(".chip")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.region === region));
  }
}

// 지역을 고르지 않은 처음 상태: 카드는 비우고 지도에는 (필터에 맞는) 모든 장소를 보여 줍니다.
function showOverview() {
  currentRegion = null;
  setActive(null);
  markRegionButtons(null);
  cardEls.clear();
  cardsEl.replaceChildren();
  showMarkers(visibleIndices(null), null);
  setStatus(indoorOnly
    ? "실내 장소만 지도에 표시했어요. 지역을 고르면 카드가 나와요."
    : "위에서 지역을 고르거나, 지도의 파란 점을 눌러 보세요.");
}

function selectRegion(region) {
  currentRegion = region;
  setActive(null);
  markRegionButtons(region);

  const indices = visibleIndices(region);
  cardEls.clear();
  const cards = indices.map((i) => {
    const card = makeCard(places[i], i);
    cardEls.set(i, card);
    return card;
  });
  cardsEl.replaceChildren(...cards);
  showMarkers(indices, region);
  setStatus(regionStatus(region, indices.length));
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

function applyIndoorFilter() {
  indoorOnly = indoorEl.checked;
  indoorToggleEl.classList.toggle("on", indoorOnly);
  if (currentRegion !== null) selectRegion(currentRegion);
  else showOverview();
}

indoorEl.addEventListener("change", applyIndoorFilter);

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
    applyIndoorFilter(); // 브라우저가 스위치 상태를 기억하고 있을 수 있어서, 현재 상태에 맞춰 처음 화면을 그립니다
  } catch (err) {
    console.error(err);
    setStatus(
      "장소 데이터를 불러오지 못했어요. 파일을 더블클릭해서 열었다면, 간단한 웹 서버(또는 GitHub Pages)로 열어 주세요.",
      true
    );
  }
}

init();
