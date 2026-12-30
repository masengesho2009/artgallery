"use strict";
const $ = (id) => document.getElementById(id);
const editor = $("editor"),
  form = $("art-form"),
  fields = form.elements;
let db,
  artworks = [],
  editing = null,
  imageData = "",
  view = "overview",
  saving = false,
  cloudReady = false;
const cloud = window.studioCloud;
const safeImage = (value) =>
  typeof value === "string" &&
  /^data:image\/(jpeg|png|webp|gif);base64,/i.test(value);
const validPreview = (value) => safeImage(value) || cloud.isImageUrl(value);
const statusOf = (item) =>
  item.status === "published" ? "published" : "draft";
const message = (value) => {
  $("dashboard-message").textContent = value;
};
function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("studio-masengesho", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("drawings", {
        keyPath: "id",
        autoIncrement: true,
      });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () =>
      reject(new Error("Close other gallery tabs and try again."));
  });
}
function transaction(mode, operation) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("drawings", mode),
      req = operation(tx.objectStore("drawings"));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () =>
      reject(tx.error || new Error("Storage operation cancelled."));
  });
}
async function reload() {
  artworks = await cloud.list();
  render();
}
function button(label, handler, className = "") {
  const el = document.createElement("button");
  el.type = "button";
  el.textContent = label;
  el.className = className;
  el.addEventListener("click", handler);
  return el;
}
function empty(container, filtered) {
  const el = document.createElement("div");
  el.className = "empty";
  const icon = document.createElement("span");
  icon.className = "empty-icon";
  icon.textContent = "▧";
  const title = document.createElement("strong");
  title.textContent = filtered
    ? "No matching artworks"
    : "Your collection starts here";
  const p = document.createElement("p");
  p.textContent = filtered
    ? "Try a different search or filter."
    : "Add a drawing and give it a title, medium and status.";
  el.append(icon, title, p);
  if (!filtered)
    el.append(
      button("＋ Add your first artwork", () => openEditor(), "secondary"),
    );
  container.append(el);
}
function renderList(container, items, filtered = false) {
  container.replaceChildren();
  if (!items.length) {
    empty(container, filtered);
    return;
  }
  for (const item of items) {
    const card = document.createElement("article");
    card.className = "art-card";
    const img = document.createElement("img");
    img.alt = item.title || "Artwork";
    if (validPreview(item.image)) img.src = item.image;
    const info = document.createElement("div");
    info.className = "art-info";
    const h = document.createElement("h3");
    h.textContent = item.title;
    const p = document.createElement("p");
    p.textContent = item.medium;
    const controls = document.createElement("div");
    controls.className = "art-controls";
    const status = document.createElement("span");
    status.className = "badge " + statusOf(item);
    status.textContent = statusOf(item) === "draft" ? "Draft" : "Published";
    controls.append(
      status,
      button("Edit", () => openEditor(item)),
      button("Delete", () => removeArtwork(item), "delete"),
    );
    info.append(h, p, controls);
    card.append(img, info);
    container.append(card);
  }
}
function render() {
  $("total-count").textContent = artworks.length;
  $("published-count").textContent = artworks.filter(
    (a) => statusOf(a) === "published",
  ).length;
  $("draft-count").textContent = artworks.filter(
    (a) => statusOf(a) === "draft",
  ).length;
  renderList($("recent-list"), artworks.slice(0, 3));
  const query = $("search").value.trim().toLowerCase(),
    filter = view === "drafts" ? "draft" : $("filter").value;
  const matches = artworks.filter(
    (a) =>
      (filter === "all" || statusOf(a) === filter) &&
      [a.title, a.medium, a.description].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(query),
      ),
  );
  renderList($("library-list"), matches, Boolean(query || filter !== "all"));
}
function changeView(next) {
  if (view !== next) $("search").value = "";
  view = next;
  $("overview").hidden = view !== "overview";
  $("library").hidden = view === "overview";
  const title =
    view === "overview"
      ? "Overview"
      : view === "drafts"
        ? "Drafts"
        : "Artworks";
  $("breadcrumb").textContent = title;
  $("library-title").textContent = title;
  $("filter").value = view === "drafts" ? "draft" : "all";
  $("filter").disabled = view === "drafts";
  document.querySelectorAll(".nav-item[data-view]").forEach((el) => {
    const active = el.dataset.view === view;
    el.classList.toggle("active", active);
    if (active) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  });
  render();
}
function openEditor(item = null) {
  if (saving) return;
  if (!cloudReady) {
    message("Artwork storage is unavailable.");
    return;
  }
  editing = item;
  imageData = item?.image || "";
  form.reset();
  $("editor-error").textContent = "";
  $("editor-title").textContent = item ? "Edit artwork" : "New artwork";
  fields.title.value = item?.title || "";
  fields.medium.value = item?.medium || "";
  fields.description.value = item?.description || "";
  fields.status.value = item ? statusOf(item) : "draft";
  fields.image.required = !item;
  $("upload-label").textContent = item
    ? "Replace image (optional)"
    : "Choose an artwork image";
  const preview = $("editor-image");
  preview.hidden = !validPreview(imageData);
  if (!preview.hidden) preview.src = imageData;
  else preview.removeAttribute("src");
  editor.showModal();
}
function readFile(file) {
  return new Promise((resolve, reject) => {
    if (
      !file.size ||
      !/^image\/(jpeg|png|webp|gif)$/.test(file.type) ||
      file.size > 10 * 1024 * 1024
    )
      return reject(new Error("Choose a JPEG, PNG, WebP or GIF under 10 MB."));
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read image."));
    reader.readAsDataURL(file);
  });
}
fields.image.addEventListener("change", async () => {
  $("editor-error").textContent = "";
  const file = fields.image.files[0];
  const preview = $("editor-image");
  preview.hidden = !validPreview(imageData);
  if (preview.hidden) preview.removeAttribute("src");
  else preview.src = imageData;
  if (!file) return;
  try {
    const url = await readFile(file);
    if (fields.image.files[0] !== file || !editor.open) return;
    $("editor-image").src = url;
    $("editor-image").hidden = false;
  } catch (e) {
    if (fields.image.files[0] !== file || !editor.open) return;
    $("editor-error").textContent = e.message;
    fields.image.value = "";
  }
});
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (saving) return;
  const save = form.querySelector("[type=submit]");
  saving = true;
  save.disabled = true;
  save.textContent = "Saving…";
  $("editor-error").textContent = "";
  try {
    const title = fields.title.value.trim(),
      medium = fields.medium.value.trim();
    if (!cloudReady) throw new Error("Refresh to reconnect before saving.");
    if (!title || !medium) throw new Error("Enter a title and medium.");
    const file = fields.image.files[0];
    const record = {
      title,
      medium,
      description: fields.description.value.trim(),
      status: fields.status.value,
    };
    if (file && (file.size > 10485760 || !file.size))
      throw new Error("Choose a non-empty image up to 10 MB.");
    if (file) {
      const preview = new Image(),
        url = URL.createObjectURL(file);
      try {
        preview.src = url;
        await preview.decode();
      } catch {
        throw new Error(
          "This file could not be opened as an image. Choose another drawing.",
        );
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    if (
      record.status === "published" &&
      (!editing || statusOf(editing) !== "published" || file) &&
      !confirm(
        "Publish this artwork and its description for anyone to see? Make sure the image contains no private information.",
      )
    )
      return;
    const result = await cloud.save(record, file, editing);
    editor.close();
    if (view === "drafts" && record.status === "published")
      changeView("library");
    $("search").value = "";
    if (view !== "drafts") $("filter").value = "all";
    try {
      await reload();
      message(
        result.warning ||
          (record.status === "published"
            ? "Published to the gallery."
            : "Saved as a private draft."),
      );
    } catch {
      message("Saved successfully. Refresh to see the change.");
    }
  } catch (error) {
    $("editor-error").textContent = error.message;
    message("Artwork could not be saved or refreshed.");
  } finally {
    saving = false;
    save.disabled = false;
    save.textContent = "Save artwork";
  }
});
async function removeArtwork(item) {
  if (!cloudReady || saving) return;
  if (
    !confirm(
      'Delete "' + item.title + '" ' + "from the shared gallery permanently?",
    )
  )
    return;
  try {
    saving = true;
    const result = await cloud.remove(item);
    try {
      await reload();
      message(result.warning || "Artwork deleted.");
    } catch {
      message("Deleted successfully. Refresh to see the change.");
    }
  } catch {
    message("Could not delete artwork. Refresh and try again.");
  } finally {
    saving = false;
  }
}
document
  .querySelectorAll("[data-view]")
  .forEach((el) =>
    el.addEventListener("click", () => changeView(el.dataset.view)),
  );
document
  .querySelectorAll(".add-art")
  .forEach((el) => el.addEventListener("click", () => openEditor()));
document.querySelectorAll(".close").forEach((el) =>
  el.addEventListener("click", () => {
    if (!saving) editor.close();
  }),
);
editor.addEventListener("cancel", (e) => {
  if (saving) e.preventDefault();
});
$("search").addEventListener("input", render);
$("filter").addEventListener("change", render);
$("sign-out").addEventListener("click", async () => {
  const el = $("sign-out");
  el.disabled = true;
  try {
    const { error } = await window.studioSupabase.auth.signOut({
      scope: "local",
    });
    if (error) throw error;
    location.replace("./");
  } catch {
    message("Sign out failed. Try again.");
    el.disabled = false;
  }
});
function setCloudLabels() {
  $("workspace-mode").textContent = "Cloud workspace";
  $("total-caption").textContent = "In your shared library";
  $("published-label").textContent = "Published";
  $("published-caption").textContent = "Visible to gallery visitors";
  $("filter").querySelector("[value=published]").textContent = "Published";
  fields.status.querySelector("[value=published]").textContent =
    "Publish to public gallery";
  $("workspace-notice").textContent =
    "Drafts are private. Publish only drawings you want visitors to see; remove any personal or location information from your photos before publishing. Previously issued image links may remain valid for up to 10 minutes.";
}
$("import-local").addEventListener("click", async () => {
  if (!cloudReady || !db || saving) return;
  if (
    !confirm(
      "Copy local artwork to the shared workspace as private drafts? Nothing will be published or removed from this browser.",
    )
  )
    return;
  const control = $("import-local");
  control.disabled = true;
  saving = true;
  let copied = 0,
    skipped = 0,
    failed = 0;
  try {
    const local = await transaction("readonly", (store) => store.getAll());
    for (const record of local) {
      try {
        if (!safeImage(record.image)) throw new Error("Unsupported image");
        if (!record.cloudImportId) {
          record.cloudImportId = crypto.randomUUID();
          await transaction("readwrite", (store) => store.put(record));
        }
        const blob = await (await fetch(record.image)).blob();
        const result = await cloud.importDraft(
          {
            id: record.cloudImportId,
            title: record.title,
            medium: record.medium,
            description: record.description || "",
            status: "draft",
          },
          blob,
        );
        if (result.skipped) skipped++;
        else copied++;
      } catch {
        failed++;
      }
    }
    await reload();
    message(
      "Import: " +
        copied +
        " copied as drafts, " +
        skipped +
        " already imported, " +
        failed +
        " failed. Original local records were kept.",
    );
  } catch {
    message("Import could not finish. Your local artwork has been kept.");
  } finally {
    control.disabled = false;
    saving = false;
  }
});
async function refreshLibrary() {
  if (saving || editor.open) return;
  const control = $("reload");
  saving = true;
  control.disabled = true;
  message("Loading library…");
  try {
    await reload();
    cloudReady = true;
    message("");
  } catch {
    cloudReady = false;
    message(
      "Unable to load drawings. Check your connection and select Refresh library.",
    );
  } finally {
    saving = false;
    control.disabled = false;
  }
}
$("reload").addEventListener("click", refreshLibrary);
editor.addEventListener("close", () => {
  fields.image.value = "";
  $("editor-image").removeAttribute("src");
  imageData = "";
});
function sessionError(text) {
  $("session-screen").textContent = text;
  const link = document.createElement("a");
  link.href = "./";
  link.textContent = "Return to sign in";
  $("session-screen").append(link);
}
async function init() {
  try {
    const { data, error } = await window.studioSupabase.auth.getSession();
    if (error || !data?.session) {
      location.replace("./");
      return;
    }
    const verified = await window.studioSupabase.auth.getUser();
    if (
      verified.error ||
      !verified.data?.user ||
      verified.data.user.id !== data.session.user.id
    ) {
      sessionError("Unable to verify your account. Sign in again.");
      return;
    }
    {
      if (!cloud?.enabled) throw new Error("Cloud library unavailable");
      if (!(await cloud.isAdmin())) {
        await window.studioSupabase.auth.signOut({ scope: "local" });
        sessionError("This account is not authorized to manage the gallery.");
        return;
      }
      setCloudLabels();
    }
    $("account-email").textContent = data.session.user.email || "Signed in";
    $("session-screen").hidden = true;
    $("studio-app").hidden = false;
    window.studioSupabase.auth.onAuthStateChange((event, session) => {
      if (
        event === "SIGNED_OUT" ||
        !session ||
        session.user.id !== data.session.user.id
      ) {
        cloudReady = false;
        $("studio-app").hidden = true;
        editor.close();
        location.replace("./");
      }
    });
    window.addEventListener("pageshow", (e) => {
      if (e.persisted) location.reload();
    });
    {
      await refreshLibrary();
      try {
        db = await openDB();
        $("import-local").hidden = !(await transaction("readonly", (store) =>
          store.count(),
        ));
      } catch {
        message("Local artwork import is not available in this browser.");
      }
    }
  } catch {
    sessionError(
      "Unable to verify your gallery access. Refresh the page or return to the login page.",
    );
  }
}
init();
