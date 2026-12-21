/* Log it and forget it (v144).

   The owner: "I'm trying to have the app simple as possible, because when you walk into a cafe … you got a drink and
   you just want to enjoy your drink. It'd be nice to just log it and then forget about it, and then later on do more
   detailed stuff if you're interested … when they get the drink, it'd be nice to just take a picture of the receipt
   and call it." Two drinks from a receipt took seven steps on four screens.

   The cup's sheet opens on your usual as one button, logged in a tap. Scan a receipt takes the photo and is done: the
   photo is kept on the phone as a receipt to finish, read quietly, and Finish logs every drink it found in one tap. */
const { serve, launch, checker, ready } = require("./harness");
const { eq, done } = checker();

(async () => {
  const srv = await serve();
  const b = await launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const pg = await ctx.newPage();
  await pg.route("**://**", r => (r.request().url().startsWith(srv.origin) ? r.continue() : r.abort()));
  const errs = [];
  pg.on("pageerror", e => errs.push(String(e)));
  await pg.goto(srv.origin + "/index.html", { waitUntil: "load" });
  await ready(pg);

  /* a cafe with a usual, one with nothing logged, and a reader that stands in: it says what it read and where each line is */
  const seed = () => pg.evaluate(() => {
    const fw = d => ({ id: "fw" + d, date: "2026-10-0" + d, p: "5", size: "8 oz", sweet: "0%", ice: "Warm", milk: "Oat" });
    cafes = [
      { id: "kh", name: "Kissaten HiFi", area: "San Francisco, CA", lat: 37.78, lng: -122.41, rating: 5,
        drinks: [{ n: "Flat White", orders: [fw(1), fw(2), fw(3)] }, { n: "Hojicha latte", orders: [{ id: "hl1", date: "2026-09-01", p: "7.25", size: "12 oz" }] }] },
      { id: "nd", name: "New Door Cafe", area: "Soma", lat: 37.77, lng: -122.40, rating: 4, drinks: [] },
    ];
    privDetail = {};
    isAdmin = true;
    applyMode();
    window.__reads = 0;
    const text = "KISSATEN HIFI\nFLAT WHITE 5.50\nYUZU FIZZ 6.00\nTAX 1.00\nTOTAL 12.50";
    scanRead = () => { window.__reads++; return Promise.resolve({ text: text, doubt: [], rows: text.split("\n").map((t, k) => ({ t: t, y0: 0.2 + k * 0.1, y1: 0.25 + k * 0.1 })) }); };
    return localToday();
  });
  const today = await seed();
  const receipt = await pg.evaluate(() => {
    const c = document.createElement("canvas"); c.width = 1200; c.height = 1600;
    const g = c.getContext("2d"); g.fillStyle = "#2e261f"; g.fillRect(0, 0, 1200, 1600);
    g.fillStyle = "#f3f0e9"; g.fillRect(250, 200, 700, 1200);
    g.fillStyle = "#222"; g.font = "bold 40px 'Courier New', monospace";
    ["KISSATEN HIFI", "", "FLAT WHITE   5.50", "YUZU FIZZ    6.00", "", "TAX          1.00", "TOTAL       12.50"].forEach((t, i) => g.fillText(t, 300, 320 + i * 90));
    return c.toDataURL("image/png").split(",")[1];
  });
  const photo = { name: "r.png", mimeType: "image/png", buffer: Buffer.from(receipt, "base64") };
  const orders = (id, n) => pg.evaluate(a => { const d = cafes.find(c => c.id === a[0]).drinks.find(x => x.n === a[1]); return d ? drinkOrders(d) : []; }, [id, n]);
  const stored = () => pg.evaluate(async () => ((await caches.has("cafemap-todo")) ? (await (await caches.open("cafemap-todo")).keys()).map(k => k.url.replace(/.*__todo\/\d+/, "")).sort() : null));

  /* ---- the sheet as it opens ---- */
  await pg.evaluate(() => { openDetail("kh", "list"); chaserDismiss(); openQuickCup(); });
  let s = await pg.evaluate(() => {
    const u = $("qc-usual").getBoundingClientRect(), tags = document.querySelector("#dns-panel .dntags").getBoundingClientRect(), ways = [...document.querySelectorAll("#dns-panel .qcways .btn")], more = $("qc-more").getBoundingClientRect();
    return { usual: [$("qc-usual").querySelector("b").textContent, $("qc-usual").querySelector("span").textContent], big: u.height >= 56 && u.width > innerWidth * 0.8, first: u.bottom <= tags.top,
             chips: [...document.querySelectorAll("#dns-panel .dntag")].map(x => x.textContent), ways: ways.map(x => x.textContent), tall: ways.every(x => x.getBoundingClientRect().height >= 44) && more.height >= 44,
             order: tags.bottom <= ways[0].getBoundingClientRect().top && ways[0].getBoundingClientRect().bottom <= more.top, save: !!document.querySelector("#dns-panel .dnact"), head: !!document.querySelector("#dns-panel .qctop .qcscan"),
             inView: more.bottom <= innerHeight, wide: document.documentElement.scrollWidth <= innerWidth };
  });
  eq(s, { usual: ["Flat White again", "$5.00"], big: true, first: true, chips: ["Flat White 3", "Hojicha latte 1", "Something else"], ways: ["Scan a receipt", "Paste a receipt"], tall: true, order: true, save: false, head: false, inView: true, wide: true },
     "the cup's sheet opens on your usual as one big button, with what it last cost; then the drinks; then a receipt scanned or pasted; then More options. No Scan by the title, and no Save that cannot be pressed");

  await pg.click("#qc-usual");
  await pg.waitForFunction(() => $("dnsheet").hidden);
  let fw = await orders("kh", "Flat White");
  eq([fw.length, (o => [o.date, o.p, o.size, o.sweet, o.ice, o.milk])(fw[fw.length - 1]), await pg.evaluate(() => $("toast").textContent)], [4, [today, "5.00", "8 oz", "0%", "Warm", "Oat"], "Logged Flat White"],
     "one tap on it logs the usual today, as you last had it and at what it last cost");

  await pg.evaluate(() => { openDetail("nd", "list"); chaserDismiss(); openQuickCup(); });
  eq(await pg.evaluate(() => [!!$("qc-usual"), [...document.querySelectorAll("#dns-panel .dntag")].map(x => x.textContent), [...document.querySelectorAll("#dns-panel .qcways .btn")].map(x => x.textContent)]),
     [false, ["Something else"], ["Scan a receipt", "Paste a receipt"]], "a cafe with nothing logged has no usual to offer: Something else, and the two ways to bring a receipt");
  await pg.evaluate(() => closeSheet());
  await pg.evaluate(() => { openDetail("kh", "list"); chaserDismiss(); openQuickCup(); });
  /* the comparison that follows a logged cup may be over the sheet: the chip is pressed where it is */
  await pg.evaluate(() => document.querySelector('#dns-panel .dntag[data-n="Hojicha latte"]').click());
  eq(await pg.evaluate(() => [!!$("qc-usual"), !!document.querySelector("#dns-panel .qcways"), [...document.querySelectorAll("#dns-panel .dnact .btn")].map(x => x.textContent)]), [false, false, ["More options", "Save cup"]],
     "with a drink picked the sheet is the one it was: its price, would you order it again, and Save");
  await pg.evaluate(() => closeSheet());

  /* ---- snap and go ---- */
  await pg.evaluate(() => { chaserDismiss(); openQuickCup(); });
  let [fc] = await Promise.all([pg.waitForEvent("filechooser"), pg.click("#dns-panel .qcscan")]);
  await fc.setFiles(photo);
  await pg.waitForFunction(() => _todo.length === 1 && $("dnsheet").hidden);
  s = await pg.evaluate(() => ({ toast: $("toast").textContent, sheet: !$("dnsheet").hidden, scan: !!_scan, item: (t => [t.cafe, t.state === "new" || t.state === "read", t.w, t.h, /^\d{4}-/.test(t.at)])(_todo[0]), fw: drinkOrders(cafes[0].drinks[0]).length, drinks: cafes[0].drinks.length }));
  eq(s, { toast: "Saved. Finish it whenever.", sheet: false, scan: false, item: ["kh", true, 1200, 1600, true], fw: 4, drinks: 2 },
     "Scan a receipt takes the photo and is done: kept for this cafe, the sheet put away, no box to place, nothing to wait for and nothing logged yet");
  eq(await stored(), [".json", ".photo"], "…the photo and what is known of it kept on the phone, in a store of their own");
  await pg.waitForFunction(() => _todo[0].state === "read" && !_todoBusy);
  s = await pg.evaluate(() => {
    const at = $("d-todo"), row = at.querySelector(".todoitem"), go = at.querySelector(".todogo").getBoundingClientRect(), x = at.querySelector(".todox");
    return { shown: !at.hidden, says: [row.querySelector("b").textContent, row.querySelector("small").textContent.replace(/Today, .*$/, "Today, TIME")], tap: go.height >= 44 && x.getBoundingClientRect().height >= 44, x: x.getAttribute("aria-label"),
             above: at.getBoundingClientRect().bottom <= $("d-orderagain").getBoundingClientRect().top + 1, reads: window.__reads, kept: [_todo[0].res.kind, _todo[0].res.items.map(i => i.n + " " + i.price)], wide: document.documentElement.scrollWidth <= innerWidth };
  });
  eq(s, { shown: true, says: ["Receipt to finish", "2 drinks found · Today, TIME"], tap: true, x: "Discard this receipt", above: true, reads: 1, kept: ["receipt", ["Flat White 5.5", "Yuzu fizz 6"]], wide: true },
     "it is read quietly while the app is open, and waits on the cafe's page under its name: when it was taken, how many drinks were found, Finish, and a way to discard it");
  s = await pg.evaluate(() => { show("list"); const bar = $("todo-bar"), r = bar.getBoundingClientRect(); return [bar.hidden, bar.textContent, r.height >= 44, r.bottom <= document.querySelector("#pane-list .listbar").getBoundingClientRect().top + 1]; });
  eq(s, [false, "1 receipt to finish", true, true], "…and the list says so in a line over it, wherever you are");
  await pg.click("#todo-bar");
  s = await pg.evaluate(() => ({ title: $("dns-title").textContent, rows: [...document.querySelectorAll("#todo-all .todoitem")].map(r => r.querySelector("b").textContent + " | " + r.querySelector("small").textContent.replace(/Today, .*$/, "Today, TIME")) }));
  eq(s, { title: "Receipts to finish", rows: ["Kissaten HiFi | 2 drinks found · Today, TIME"] }, "that line opens every receipt that is waiting, each under its cafe's name");
  await pg.evaluate(() => closeSheet());

  /* they outlast the app being closed */
  await pg.reload({ waitUntil: "load" });
  await ready(pg);
  await seed();
  await pg.evaluate(() => { openDetail("kh", "list"); });
  await pg.waitForFunction(() => _todoLoaded && _todo.length === 1 && !$("d-todo").hidden);
  eq(await pg.evaluate(() => [_todo[0].state, $("d-todo").querySelector("small").textContent.replace(/Today, .*$/, "Today, TIME"), window.__reads]), ["read", "2 drinks found · Today, TIME", 0],
     "a receipt to finish is still there when the app is opened again, with what was read of it, and is not read twice");
  eq(await pg.evaluate(async () => { const reg = await navigator.serviceWorker.ready, sw = await (await fetch(reg.active.scriptURL)).text(); return /!==\s*TODO_CACHE\b/.test(sw) && /TODO_CACHE\s*=\s*"cafemap-todo"/.test(sw); }), true,
     "…in a store the app's updates do not clear");

  /* ---- finish ---- */
  await pg.click("#d-todo .todogo");
  await pg.waitForFunction(() => document.querySelectorAll("#dns-panel .scanrow").length === 2);
  s = await pg.evaluate(() => ({ title: $("dns-title").textContent, sub: document.querySelector("#dns-panel .dnhead p").textContent.replace(/· .*/, "· DAY"), rows: [...document.querySelectorAll(".scanrow")].map(x => x.querySelector(".scantick").getAttribute("aria-pressed") + " " + x.querySelector(".scanname").value + " " + x.querySelector(".scanprice").value),
    pic: !!document.querySelector("#dns-panel .scanthumb img"), back: document.querySelector("#dns-panel .dnact .btn").textContent, go: $("scan-log").textContent, reads: window.__reads, how: _scan.how, date: _scan.date }));
  eq(s, { title: "Which ones were yours?", sub: "Kissaten HiFi · DAY", rows: ["true Flat White 5.50", "true Yuzu fizz 6.00"], pic: true, back: "Adjust crop", go: "Log 2 cups", reads: 0, how: s.how, date: today },
     "Finish goes straight to the drinks it found, with the photo to check them against: no box to place first (Adjust crop is the way back to one), nothing read again, and the day the photo was taken");
  await pg.fill('.scanprice[data-i="1"]', "6.25");
  await pg.click("#scan-log");
  await pg.waitForFunction(() => $("dnsheet").hidden && _todo.length === 0);
  fw = await orders("kh", "Flat White");
  const yz = await orders("kh", "Yuzu fizz");
  s = await pg.evaluate(() => ({ toast: $("toast").textContent, view: app.dataset.view, card: $("d-todo").hidden, scan: !!_scan, cup: !!_qc }));
  eq([fw.length, (o => [o.date, o.p, o.size, o.milk])(fw[fw.length - 1]), yz.map(o => [o.date, o.p]), s], [4, [today, "5.50", "8 oz", "Oat"], [[today, "6.25"]], { toast: "Logged 2 cups", view: "detail", card: true, scan: false, cup: false }],
     "one tap logs every drink that is ticked, each at its price (the one you put right too) and, for a drink you have had here, as you last had it: no sheet for each cup");
  await pg.waitForFunction(async () => !(await caches.has("cafemap-todo")));
  eq(await stored(), null, "…and the receipt is let go, photo and all");
  eq(await pg.evaluate(() => { show("list"); return $("todo-bar").hidden; }), true, "…with nothing left to say over the list");

  /* ---- a receipt can be let go unfinished, and a camera closed without a photo marks nothing ---- */
  await pg.evaluate(() => { openDetail("nd", "list"); chaserDismiss(); openQuickCup(); });
  [fc] = await Promise.all([pg.waitForEvent("filechooser"), pg.click("#dns-panel .qcscan")]);
  await fc.setFiles(photo);
  await pg.waitForFunction(() => _todo.length === 1 && _todo[0].state === "read" && !_todoBusy);
  pg.once("dialog", d => d.accept());
  await pg.click("#d-todo .todox");
  await pg.waitForFunction(() => _todo.length === 0);
  /* off the page at once; the photo's going from the phone takes a moment longer */
  await pg.waitForFunction(async () => !(await caches.has("cafemap-todo")));
  eq([await stored(), await pg.evaluate(() => [$("d-todo").hidden, cafes[1].drinks.length])], [null, [true, 0]], "Discard lets a receipt go with nothing logged from it, after asking");
  await pg.evaluate(() => { chaserDismiss(); openQuickCup(); });
  await Promise.all([pg.waitForEvent("filechooser"), pg.click("#dns-panel .qcscan")]);
  /* the camera was closed; now Add a visit, and a photo to be read at once */
  await pg.evaluate(() => { closeSheet(); userLoc = null; show("list"); openForm(); $("f-name").value = "Third Place"; nameTyped(); });
  await pg.setInputFiles("#scan-file", photo);
  await pg.waitForFunction(() => !!$("scan-read") || _todo.length > 0, null, { timeout: 15000 });
  eq(await pg.evaluate(() => [_todo.length, !!$("scan-read"), $("dns-title").textContent]), [0, true, "Where’s the receipt?"], "a camera closed without a photo marks nothing: the next photo, from Add a visit, is read now and not kept for later");
  await pg.evaluate(() => { closeSheet(); _formSnap = formSnapshot(); closeForm(); });

  eq(errs, [], "no page errors");
  const ok = done();
  await ctx.close(); await b.close(); srv.close(); process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
