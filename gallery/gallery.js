"use strict";
const $ = (q) => document.querySelector(q);
// Selected works are bundled, so visitors can view them even if the cloud is offline.
const selectedWorks = [
  ["jan-4", "Between the Fingers"],
  ["jan-2", "Looking Up"],
  ["jan-7", "Time in Hand"],
  ["jan-3", "Floral Crown"],
  ["jan-5", "A Single Drop"],
  [1, "Eye Study"],
  [2, "Portrait by the Water"],
  [4, "A Young Boy"],
  [6, "Sunglasses"],
  [8, "Graduation Portrait"],
  [9, "Guitar Silhouette"],
].map(([number, title]) => ({
  title, medium: "Pencil",
  image: "assets/selected/" + number + ".webp",
  thumbnail: "assets/selected/" + number + "-small.webp",
}));
let works = selectedWorks,
  filtered = [],
  current = 0,
  group = [],
  busy = false,
  failed = false;
const dialog = $("dialog"),
  search = $("input");
function picture(item, preview = false) {
  const [primary, backup] = preview
    ? [item.thumbnail, item.image]
    : [item.image, item.thumbnail];
  const img = new Image();
  img.alt = item.title;
  img.decoding = "async";
  const unavailable = () => img.replaceWith("Image unavailable");
  img.onerror = () => {
    if (!primary || !backup || primary === backup) return unavailable();
    img.onerror = unavailable;
    img.src = backup;
  };
  img.src = primary || backup || "data:,";
  return img;
}
function frame(item) {
  const box = document.createElement("span");
  box.className = "frame";
  const thumbnail = picture(item, true);
  thumbnail.loading = "lazy";
  box.append(thumbnail);
  return box;
}
function openWork(list, index) {
  group = list;
  current = (index + list.length) % list.length;
  const item = list[current];
  $("#large").replaceChildren(picture(item));
  $("#art-title").textContent = item.title;
  $("#medium").textContent = item.medium;
  $("#description").textContent = item.description || "";
  $("dialog .controls").hidden = list.length < 2;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
$("#close").onclick = () => dialog.close();
$("#prev").onclick = () => openWork(group, current - 1);
$("#next").onclick = () => openWork(group, current + 1);
dialog.onkeydown = (e) => {
  if (e.key === "ArrowRight") openWork(group, current + 1);
  if (e.key === "ArrowLeft") openWork(group, current - 1);
};
dialog.onclick = (e) => {
  if (e.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  if (
    e.clientX < r.left ||
    e.clientX > r.right ||
    e.clientY < r.top ||
    e.clientY > r.bottom
  )
    dialog.close();
};
function render() {
  const q = search.value.trim().toLowerCase();
  filtered = works.filter((w) =>
    [w.title, w.medium, w.description].join(" ").toLowerCase().includes(q),
  );
  const status = $("#status");
  search.hidden = !works.length;
  status.textContent =
    works.length || failed ? "" : "Pencil drawings coming soon.";
  if (works.length && !filtered.length) {
    status.textContent = "No matches. ";
    const reset = document.createElement("button");
    reset.textContent = "Clear search";
    reset.onclick = () => {
      search.value = "";
      render();
      search.focus();
    };
    status.append(reset);
  }
  if (failed) {
    const retry = document.createElement("button");
    retry.textContent = "Retry";
    retry.onclick = refresh;
    status.append(" Could not check for additional drawings. ", retry);
  }
  $("#grid").replaceChildren(
    ...filtered.map((w, i) => {
      const card = document.createElement("button");
      card.className = "card";
      const title = document.createElement("span");
      title.textContent = w.title;
      const medium = document.createElement("small");
      medium.textContent = w.medium;
      card.append(frame(w), title, medium);
      card.onclick = () => openWork(filtered, i);
      return card;
    }),
  );
}
search.oninput = render;
// Keep focus and avoid downloading unchanged images on every refresh.
let signature = "",
  renewAt = 0;
function update(rows) {
  const key = JSON.stringify(
    rows.map(({ image, ...rest }) => [rest, image?.split("?")[0]]),
  );
  if (!failed && key === signature && Date.now() < renewAt) return;
  signature = key;
  renewAt = Date.now() + 480000;
  failed = false;
  works = [...rows, ...selectedWorks];
  render();
}
async function refresh() {
  if (document.hidden || busy || dialog.open) return;
  busy = true;
  try {
    const rows = await window.galleryCloud.list();

    if (!dialog.open) update(rows.filter((w) => w.status === "published"));
  } catch {
    if (!failed) {
      failed = true;
      render();
    }
  } finally {
    busy = false;
  }
}
render();
window.addEventListener("DOMContentLoaded", refresh);
window.addEventListener("pageshow", (e) => {
  if (e.persisted) refresh();
});
document.addEventListener("visibilitychange", refresh);
window.addEventListener("online", refresh);
dialog.addEventListener("close", refresh);
setInterval(refresh, 60000);
