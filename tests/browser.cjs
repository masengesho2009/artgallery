// Exercise the compiled site with the real SDK, but no live credentials or writes.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createServer } = require("node:http");
const headers = require("../vercel.json").headers[0].headers;
const server = createServer((req, res) => {
  const file = "dist" + req.url.replace(/\/$/, "/index.html");
  if (file.includes("..") || !fs.existsSync(file)) {
    res.writeHead(404);
    return res.end();
  }
  for (const { key, value } of headers) res.setHeader(key, value);
  res.setHeader(
    "Content-Type",
    {
      js: "text/javascript",
      html: "text/html",
      css: "text/css",
      webp: "image/webp",
    }[file.split(".").pop()] || "application/octet-stream",
  );
  res.end(fs.readFileSync(file));
});
server.listen(0, "127.0.0.1", async () => {
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROME_PATH || undefined,
      args: ["--no-sandbox"],
    });
    const page = await browser.newPage();
    page.setDefaultTimeout(4500);
    const base = "http://127.0.0.1:" + server.address().port;
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    let online = false,
      admin = false,
      rows = [];
    const user = {
      id: "11111111-1111-4111-b111-111111111111",
      email: "test@example.org",
    };
    const session = {
      user,
      token_type: "bearer",
      access_token: "mock",
      refresh_token: "mock",
      expires_in: 3600,
    };
    await page.route("https://**/*", async (route) => {
      const req = route.request(),
        u = new URL(req.url()),
        path = u.pathname;
      const reply = (json) =>
        route.fulfill({
          json,
          headers: { "Access-Control-Allow-Origin": "*" },
        });
      if (!u.hostname.endsWith(".supabase.co")) {
        errors.push(u.hostname);
        return route.abort();
      }
      if (path.endsWith("/token")) return reply(session);
      if (path.endsWith("/user")) return reply(user);
      if (path.endsWith("/logout")) return reply({});
      if (path.endsWith("/studio_is_admin")) {
        if (admin === "offline")
          return route.fulfill({ status: 503, json: { message: "Unavailable" },
            headers: { "Access-Control-Allow-Origin": "*" } });
        return reply(admin);
      }
      if (path.endsWith("/studio_artworks")) {
        if (!online)
          return route.fulfill({
            status: 400,
            json: { message: "Unavailable" },
          });
        if (req.method() === "GET") return reply(rows);
        if (req.method() === "POST") {
          rows = [{ id: "1", ...req.postDataJSON() }];
          return reply({ id: "1" });
        }
        if (req.method() === "PATCH") {
          Object.assign(rows[0], req.postDataJSON());
          return reply([{ id: "1" }]);
        }
        if (req.method() === "DELETE") {
          rows = [];
          return reply([{ id: "1" }]);
        }
      }
      if (path.endsWith("/sign/studio-artworks"))
        return reply(
          req
            .postDataJSON()
            .paths.map((path) => ({
              path,
              signedURL: "/object/sign/studio-artworks/" + path + "?token=test",
            })),
        );
      if (path.includes("/object/sign/"))
        return route.fulfill({
          path: "assets/studio-login-art.webp",
          contentType: "image/webp",
        });
      if (path.includes("/object/")) return reply({});
      errors.push(path);
      return route.abort();
    });
    const check = async () => {
      for (const width of [320, 390, 768, 1366]) {
        await page.setViewportSize({ width, height: 800 });
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          page.url() + " overflow " + width,
        );
      }
    };
    const wait = (selector) => page.locator(selector).first().waitFor();
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    await page.route("**/shared/supabase.js", async (route) => {
      await gate;
      await route.continue();
    }, { times: 1 });
    await page.route("**/assets/selected/jan-4-small.webp", (r) => r.abort());
    await page.goto(base, { waitUntil: "commit" });
    try {
      await wait(".card:nth-child(11)");
    } finally {
      release();
    }
    await wait("#status button");
    await page.locator(".card").first().scrollIntoViewIfNeeded();
    await page.locator('.card img[src="assets/selected/jan-4.webp"]').evaluate((img) => img.decode());
    online = true;
    await page.click("#status button");
    await page.locator("#status button").waitFor({ state: "hidden" });
    assert.equal(await page.locator(".card").count(), 11);
    await page.locator(".card").first().click();
    for (let i = 0; i < 11; i++) {
      if (i === 2) {
        for (const selector of ['.frame img[src$="/jan-7-small.webp"]', "#large img"]) {
          const upright = await page.locator(selector).evaluate((img) => {
            const m = new DOMMatrix(getComputedStyle(img).transform);
            return img.alt === "Time in Hand" && m.a < 0 && m.d < 0;
          });
          assert.ok(upright, selector);
        }
      }
      await page.locator("#large img").evaluate((img) => img.decode());
      await page.click("#next");
    }
    await page.keyboard.press("Escape");
    await check();
    await page.goto(base + "/admin-login.html");
    await page.waitForURL(base + "/admin/");
    await wait("#email");
    await page.goto(base + "/admin/dashboard.html");
    await wait("#email");
    await check();
    await page.fill("#email", user.email);
    await page.fill("#password", "dummy");
    await page.click(".show-password");
    assert.equal(await page.getAttribute("#password", "type"), "text");
    await page.click(".sign-in-button");
    await wait("text=not authorized");
    admin = "offline";
    await page.click(".sign-in-button");
    await wait("text=We could not verify");
    admin = true;
    await page.click(".sign-in-button");
    await wait("#recent-list .empty");
    await check();
    await page.click("#overview .add-art");
    await page.fill("[name=title]", "Drawing");
    await page.fill("[name=medium]", "Pencil");
    await page.fill("textarea", "A study of light");
    await page.setInputFiles("[type=file]", "assets/studio-login-art.webp");
    await page.click("#editor [type=submit]");
    await wait("#recent-list .art-card");
    assert.equal(rows[0].status, "draft");
    await check();
    page.on("dialog", (d) => d.accept());
    await page.click('#recent-list button:text("Edit")');
    await page.selectOption("[name=status]", "published");
    await page.click("#editor [type=submit]");
    await wait("#recent-list .published");
    await page.goto(base);
    await wait(".card:nth-child(12)");
    await check();
    await page.fill("[type=search]", "nothing");
    await page.click("text=Clear search");
    await page.click(".card");
    await wait("#large img");
    await page.locator("#large img").evaluate((img) => img.decode());
    assert.equal(await page.innerText("#description"), "A study of light");
    await page.keyboard.press("Escape");
    await page.goto(base + "/admin/dashboard.html");
    await wait("#recent-list .published");
    await page.click("#recent-list .delete");
    await wait("#recent-list .empty");
    assert.equal(rows.length, 0);
    await page.click("#sign-out");
    await wait("#email");
    await page.route("**/shared/supabase.js", (r) => r.abort());
    await page.reload();
    await wait("text=Sign-in could not load");
    assert.ok(await page.isDisabled(".sign-in-button"));
    assert.deepEqual(errors, []);
    console.log(
      "PASS: gallery recovery, responsive layouts, authorization, draft, publish, search, details, delete, sign-out and unavailable SDK.",
    );
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser?.close();
    server.close();
  }
});
