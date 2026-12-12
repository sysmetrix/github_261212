"use strict";

const DATA_URL = "data/places.json";

const regionsEl = document.getElementById("regions");
const cardsEl = document.getElementById("cards");
const statusEl = document.getElementById("status");

let places = [];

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

function makeCard(place) {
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

  li.append(head, desc);

  if (isHttpUrl(place.source)) {
    const link = document.createElement("a");
    link.href = place.source;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "출처 보기";
    li.append(link);
  }
  return li;
}

function showRegion(region) {
  const list = places.filter((p) => p.region === region);
  cardsEl.replaceChildren(...list.map(makeCard));

  if (list.length === 0) {
    setStatus(`${region}의 장소는 아직 준비 중이에요.`);
  } else {
    setStatus(`${region}에서 갈 만한 곳 ${list.length}곳`);
  }
}

function selectRegion(region) {
  for (const btn of regionsEl.querySelectorAll(".chip")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.region === region));
  }
  showRegion(region);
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
    const res = await fetch(DATA_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data.regions) || !Array.isArray(data.places)) {
      throw new Error("데이터 형식이 올바르지 않아요");
    }
    places = data.places;
    renderRegions(data.regions);
    setStatus("위에서 지역을 고르면 갈 만한 곳이 나와요.");
  } catch (err) {
    console.error(err);
    setStatus(
      "장소 데이터를 불러오지 못했어요. 파일을 더블클릭해서 열었다면, 간단한 웹 서버(또는 GitHub Pages)로 열어 주세요.",
      true
    );
  }
}

init();
