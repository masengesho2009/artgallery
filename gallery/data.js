/* Read-only, anonymous client for the public gallery. Admin sessions are not used. */
(() => {
  "use strict";
  const bucket = "studio-artworks";
  const pageSize = 100;
  function result(response) {
    if (response.error) throw new Error("Unable to load the gallery.");
    return response.data;
  }
  function safeUrl(value) {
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
  async function list() {
    const client = window.gallerySupabase;
    if (!client) throw new Error("Gallery service unavailable.");
    const items = [];
    for (let start = 0; ;) {
      const rows =
        result(
          await client
            .from("studio_artworks")
            .select("id,title,medium,description,status,image_path,created_at")
            .eq("status", "published")
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .range(start, start + pageSize - 1),
        ) || [];
      if (!rows.length) break;
      const visible = rows.filter((row) => row.status === "published");
      const urls = new Map();
      if (visible.length) {
        const signed =
          result(
            await client.storage.from(bucket).createSignedUrls(
              visible.map((row) => row.image_path),
              600,
            ),
          ) || [];
        for (const item of signed)
          if (!item.error && safeUrl(item.signedUrl))
            urls.set(item.path, item.signedUrl);
      }
      for (const row of visible)
        items.push({
          id: row.id,
          title: row.title,
          medium: row.medium,
          description: row.description,
          status: row.status,
          image: urls.get(row.image_path) || "",
        });
      if (rows.length < pageSize) break;
      start += rows.length;
    }
    return items;
  }
  window.galleryCloud = Object.freeze({ list });
})();
