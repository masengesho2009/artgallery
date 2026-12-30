const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { randomUUID } = require("node:crypto");
const base = "https://fgpaeugxmahsnyihcobj.supabase.co";
function context(window, extras = {}) {
  return vm.createContext({
    window,
    URL,
    crypto: { randomUUID },
    SUPABASE_URL: base,
    console,
    ...extras,
  });
}
function run(path, ctx) {
  vm.runInContext(fs.readFileSync(path, "utf8"), ctx, { filename: path });
}
test("public config never restores admin credentials", () => {
  let args;
  const window = {
    supabase: {
      createClient(...a) {
        args = a;
        return { anonymous: true };
      },
    },
  };
  run(
    "shared/config.js",
    context(window, {
      document: { currentScript: { dataset: { mode: "public" } } },
    }),
  );
  assert.equal(window.studioSupabase, undefined);
  assert.equal(window.gallerySupabase.anonymous, true);
  assert.equal(args[2].auth.persistSession, false);
  assert.equal(args[2].auth.autoRefreshToken, false);
  assert.equal(args[2].auth.detectSessionInUrl, false);
  assert.ok(
    args[1].startsWith("sb_publishable_") ||
      JSON.parse(Buffer.from(args[1].split(".")[1], "base64url").toString())
        .role === "anon",
  );
});
test("public gallery queries published artwork only and rejects invalid image URLs", async () => {
  let eqArgs, signedPaths;
  const rows = [
    {
      id: "1",
      title: "Published drawing",
      medium: "Pencil",
      description: "",
      status: "published",
      image_path: "artworks/test.png",
    },
    {
      id: "2",
      title: "Draft drawing",
      medium: "Pencil",
      description: "",
      status: "draft",
      image_path: "artworks/private.png",
    },
    {
      id: "3",
      title: "Bad URL",
      medium: "Pencil",
      description: "",
      status: "published",
      image_path: "artworks/bad.png",
    },
  ];
  const query = {
    select() {
      return this;
    },
    eq(...a) {
      eqArgs = a;
      return this;
    },
    order() {
      return this;
    },
    range: async () => ({ data: rows }),
  };
  const client = {
    from() {
      return query;
    },
    storage: {
      from() {
        return {
          createSignedUrls: async (paths) => {
            signedPaths = paths;
            return {
              data: [
                {
                  path: "artworks/test.png",
                  signedUrl:
                    base +
                    "/storage/v1/object/sign/studio-artworks/artworks/test.png?token=demo",
                },
                {
                  path: "artworks/bad.png",
                  signedUrl: "https://example.invalid/not-our-gallery",
                },
              ],
            };
          },
        };
      },
    },
  };
  const window = { gallerySupabase: client };
  run("gallery/data.js", context(window));
  const items = await window.galleryCloud.list();
  assert.deepEqual(eqArgs, ["status", "published"]);
  assert.deepEqual(Array.from(signedPaths), [
    "artworks/test.png",
    "artworks/bad.png",
  ]);
  assert.equal(items.length, 2);
  assert.equal(items[0].title, "Published drawing");
  assert.equal(items[1].image, "");
  assert.deepEqual(Object.keys(window.galleryCloud), ["list"]);
});
test("admin adapter performs image upload, draft save, publish, update and delete", async () => {
  const rows = new Map(),
    images = new Set();
  let selection, op, payload, filter;
  const req = () => ({
    select() {
      return this;
    },
    insert(v) {
      op = "insert";
      payload = v;
      filter = {};
      return this;
    },
    update(v) {
      op = "update";
      payload = v;
      filter = {};
      return this;
    },
    delete() {
      op = "delete";
      filter = {};
      return this;
    },
    eq(k, v) {
      filter[k] = v;
      return this;
    },
    order() {
      return this;
    },
    range: async () => ({ data: [...rows.values()] }),
    single: async () => {
      const id = payload.id || randomUUID();
      rows.set(id, { ...payload, id, created_at: "date", updated_at: "date" });
      return { data: { id } };
    },
    then(resolve, reject) {
      try {
        let out = [];
        const row = rows.get(filter?.id);
        if (row && row.updated_at === filter.updated_at) {
          if (op === "update") {
            rows.set(row.id, { ...row, ...payload });
            out.push({ id: row.id });
          }
          if (op === "delete") {
            rows.delete(row.id);
            out.push({ id: row.id });
          }
        }
        return Promise.resolve({ data: out }).then(resolve, reject);
      } catch (e) {
        return Promise.reject(e).then(resolve, reject);
      }
    },
  });
  const store = {
    upload: async (path, file) => {
      assert.ok(file.size);
      assert.ok(/^artworks\/[0-9a-f-]+\.png$/.test(path));
      images.add(path);
      return { data: { path } };
    },
    remove: async (paths) => {
      paths.forEach((p) => images.delete(p));
      return { data: [] };
    },
    createSignedUrls: async (paths) => ({
      data: paths.map((path) => ({
        path,
        signedUrl:
          base +
          "/storage/v1/object/sign/studio-artworks/" +
          path +
          "?token=mock",
      })),
    }),
  };
  const window = {
    studioSupabase: {
      rpc: async () => ({ data: true }),
      from: () => req(),
      storage: { from: () => store },
    },
  };
  run("admin/data.js", context(window));
  const cloud = window.studioCloud;
  assert.equal(await cloud.isAdmin(), true);
  await cloud.save(
    {
      title: "Test drawing",
      medium: "Graphite",
      description: "Draft",
      status: "draft",
    },
    { type: "image/png", size: 99 },
  );
  assert.equal(images.size, 1);
  assert.equal(rows.size, 1);
  const draft = (await cloud.list())[0];
  assert.equal(draft.status, "draft");
  assert.ok(cloud.isImageUrl(draft.image));
  await cloud.save(
    { ...draft, title: "Edited drawing", status: "published" },
    null,
    draft,
  );
  const pub = (await cloud.list())[0];
  assert.equal(pub.title, "Edited drawing");
  assert.equal(pub.status, "published");
  assert.equal(images.size, 1);
  await cloud.remove(pub);
  assert.equal(rows.size, 0);
  assert.equal(images.size, 0);
  await assert.rejects(
    cloud.save(
      { title: "Invalid", medium: "Graphite", status: "draft" },
      { type: "application/pdf", size: 1 },
    ),
    /Choose a JPEG/,
  );
});

test("invalid visibility and oversized files fail before upload", async () => {
  const window = { studioSupabase: {} };
  run("admin/data.js", context(window));
  const record = { title: "Test", medium: "Pencil", status: "draft" };
  await assert.rejects(
    window.studioCloud.save({ ...record, status: "public" }, null),
    /visibility/,
  );
  await assert.rejects(
    window.studioCloud.save(record, { type: "image/png", size: 10485761 }),
    /10 MB/,
  );
});
test("stale revisions cannot overwrite or remove a newer drawing", async () => {
  const query = {
    update() {
      return this;
    },
    delete() {
      return this;
    },
    eq() {
      return this;
    },
    select() {
      return { data: [] };
    },
  };
  const window = { studioSupabase: { from: () => query } };
  run("admin/data.js", context(window));
  const record = {
    id: "1",
    title: "Study",
    medium: "Pencil",
    status: "draft",
    imagePath: "artworks/old.jpg",
    updatedAt: "old",
  };
  await assert.rejects(
    window.studioCloud.save(record, null, record),
    /another session/,
  );
  await assert.rejects(window.studioCloud.remove(record), /another session/);
});
