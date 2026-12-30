/* Cloud artwork adapter. Uses the gallery’s row-level security policies. */
(() => {
  "use strict";
  const enabled = true;
  const bucket = "studio-artworks",
    table = "studio_artworks";
  const fields =
    "id,title,medium,description,status,image_path,created_at,updated_at";
  const formats = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
  };
  const client = () => window.studioSupabase;
  const store = () => client().storage.from(bucket);
  function required(result) {
    if (result.error)
      throw new Error(result.error.message || "Cloud request failed.");
    return result.data;
  }
  function isImageUrl(value) {
    if (typeof value !== "string") return false;
    try {
      const url = new URL(value);
      return (
        url.protocol === "https:" &&
        url.origin === new URL(SUPABASE_URL).origin &&
        url.pathname.startsWith("/storage/v1/object/sign/" + bucket + "/")
      );
    } catch {
      return false;
    }
  }
  async function isAdmin() {
    return required(await client().rpc("studio_is_admin")) === true;
  }
  async function list() {
    const rows = [],
      urls = new Map();
    for (let start = 0; ;) {
      let query = client()
        .from(table)
        .select(fields)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false });

      const page = required(await query.range(start, start + 99)) || [];
      if (!page.length) break;
      const visible = page;
      rows.push(...visible);
      if (visible.length) {
        const signed =
          required(
            await store().createSignedUrls(
              visible.map((row) => row.image_path),
              600,
            ),
          ) || [];
        for (const item of signed)
          if (!item.error && isImageUrl(item.signedUrl))
            urls.set(item.path, item.signedUrl);
      }
      if (page.length < 100) break;
      start += page.length;
    }
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      medium: row.medium,
      description: row.description,
      status: row.status,
      imagePath: row.image_path,
      image: urls.get(row.image_path) || "",
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }
  async function save(record, file, previous = null) {
    if (
      !record.title?.trim() ||
      !record.medium?.trim() ||
      record.title.length > 120 ||
      record.medium.length > 120 ||
      (record.description || "").length > 2000 ||
      !["draft", "published"].includes(record.status)
    )
      throw new Error("Check the title, medium, description and visibility.");
    let path = previous?.imagePath;
    if (file) {
      const ext = formats[file.type];
      if (!ext || file.size > 10 * 1024 * 1024 || !file.size)
        throw new Error("Choose a JPEG, PNG, WebP or GIF under 10 MB.");
      path = "artworks/" + crypto.randomUUID() + "." + ext;
      required(
        await store().upload(path, file, {
          contentType: file.type,
          upsert: false,
          cacheControl: "60",
        }),
      );
    }
    if (!path) throw new Error("Choose an artwork image.");
    const payload = {
      title: record.title,
      medium: record.medium,
      description: record.description,
      status: record.status,
      image_path: path,
    };
    // Do not delete a just-uploaded file on an ambiguous network failure: the
    // server may have committed the row. Unreferenced files stay private.
    if (previous) {
      payload.updated_at = new Date().toISOString();
      const updated = required(
        await client()
          .from(table)
          .update(payload)
          .eq("id", previous.id)
          .eq("updated_at", previous.updatedAt)
          .select("id"),
      );
      if (!updated?.length)
        throw new Error(
          "This artwork changed in another session. Refresh and try again.",
        );
    } else {
      if (record.id) payload.id = record.id;
      required(
        await client().from(table).insert(payload).select("id").single(),
      );
    }
    if (file && previous?.imagePath && previous.imagePath !== path) {
      try {
        required(await store().remove([previous.imagePath]));
      } catch {
        return {
          warning: "Saved, but the old private image could not be cleaned up.",
        };
      }
    }
    return {};
  }
  async function remove(item) {
    const deleted = required(
      await client()
        .from(table)
        .delete()
        .eq("id", item.id)
        .eq("updated_at", item.updatedAt)
        .select("id"),
    );
    if (!deleted?.length)
      throw new Error(
        "This artwork changed in another session. Refresh and try again.",
      );
    try {
      required(await store().remove([item.imagePath]));
    } catch {
      return {
        warning:
          "Artwork removed, but the private image could not be cleaned up.",
      };
    }
    return {};
  }
  // Imports use a stable, locally persisted ID. Never overwrite a matching
  // cloud record and never publish photos automatically.
  async function importDraft(record, file) {
    const existing = required(
      await client().from(table).select("id").eq("id", record.id).maybeSingle(),
    );
    if (existing) return { skipped: true };
    await save({ ...record, status: "draft" }, file);
    return { skipped: false };
  }
  window.studioCloud = {
    enabled,
    isAdmin,
    list,
    save,
    remove,
    importDraft,
    isImageUrl,
  };
})();
