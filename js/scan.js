/* ---------- scan a receipt (v127) ----------
   Friends' idea, and the owner's chore: a photo of the receipt fills in the log sheet. Scan sits beside the sheet's
   title and nothing else on it changes, because on a repeat order the sheet is already faster than a photo.

   It all happens on the phone, at no cost, and the photo never leaves it: Tesseract, self-hosted in vendor/, turns the
   picture into lines of text and parseReceipt (js/lib/scan.js) works out what they mean. Its files are about 7 MB, so
   they load the first time you scan and no visitor ever fetches them. A text reader cannot guess at faded print
   or know what a shop's abbreviation means, so the result fills in the sheet, shows what was printed, and you
   press Save, as with a ghost price: a misread receipt cannot quietly put a wrong price in your stats.

   One drink on the receipt goes straight to the filled-in sheet. Several items ask which were yours first, and then
   the sheet comes up once for each. A payment screen often shows only a total, and says so. English print only:
   other languages need their own, larger model.

   Tesseract turned out poor on real phone photos (v129), and the owner's first real receipt was a cup's order ticket
   with no prices at all. So Scan now opens on a box for the receipt's text, which the phone's own reader fills far
   better than anything a page can load: Scan Text from an iPhone's keyboard, or text copied out of Google Lens or
   the Photos app and pasted. Reading a photo in the app is still there, as the second choice.

   Log only opens the sheet on a cafe page or standing in a cafe; anywhere else it opens Add a visit, so Scan is there
   too (v128), once the cafe has a name (v130): a scan then always knows whose drinks it is reading. From there each
   cup becomes a row of the form.

   Since v130 every reading stops at the list to tick, one drink or five, so you see what was printed beside what
   the app made of it before anything is filled in.

   Since v131 a photo read in the app stops one step earlier too: your photo with the text it read under it, in a box
   to put right, because a misread word and a misunderstood line look the same from the far end. And a drink's name
   on the list is a box of its own. The list goes back to the text, and the text goes on to the list.

   Since v133 a layout the rules do not know is not a dead end: the text's lines come up, and you tap the one that names
   your drink. The list offers the same ("My drink isn't here"). And on Android the installed app is in the share sheet:
   text shared from Google Lens, or a photo from Photos, arrives here with no copy and paste (sw.js keeps it on the
   phone; scanShared picks it up).

   Since v134 a photo is cut down to its receipt before it is read (js/lib/crop.js finds it; _scanPrep cuts it out and
   stands it upright). An audit had the reader making text of everything around the receipt: on the owner's first real
   photo, 20 lines from a steel pot's holes. What you check the text against is that cut-out too, so the print is larger.
   A guess can be wrong, so there are two ways back to the whole photo: the scan takes that look itself when the paper
   it found has no drink on it, and the review has a chip, Whole photo, which swaps to it and back again. Each look keeps
   its own text, fixes and all.

   Since v135 the cut is the owner's to make ("so I have to crop it myself, so it's super refine where the receipt
   is"). Every photo stops at a box over it before anything is read: the box starts on the receipt the app found, each
   of its four corners is dragged onto the receipt's own with a magnifier beside the finger, and Read this part
   flattens what is inside them (js/lib/crop.js). The review's chip is Adjust crop now, back to the box; the swap to the
   whole photo and the scan's own second look went, since the box is where you say which part is the receipt, and
   Whole photo is a button beside it.

   Since v136 the part you boxed is cleaned before it is read, and the reader says what it doubts. The owner sent six
   of his own photos; measured on them, evening the light and leaving colour out (readable, js/lib/crop.js) was the one
   clean-up that helped, and the contrast slider he had in mind did not. So the text is checked against the cleaned
   picture, with the photo as it was one tap away. The reader's doubt turned out to be worth listening to (85 in 100
   of the words it was unsure of were wrong), so the unsure words on priced lines are listed under the text as Check
   these, and a tap on one selects it there.
   And the box for the receipt's text, which Scan had opened on since v129, is gone: the owner did not think it would be
   useful. Scan opens the camera. The phone's own reader, which a web page cannot start, now reaches the app one way:
   text shared to it from the phone's share sheet (v133), which needs no box.

   Since v138 a photo does not stop at "Text it read" either: "I just don't think it's needed, where the screen where
   you check the drink we can edit there". So it goes from the box to the reading to the list of drinks, where each
   name is a box of its own already. What that screen held moved to the list: the picture and its Cleaned up / Original
   switch, the way back to the box (Adjust crop, where Back to the text was), and the reader's doubts, now a line under
   the drink they are about. Text shared to the app has no photo and no box to go back to, so it alone still has the
   text to put right, when no drink is found in it.
   And the box starts in a better place on a pale table (findStart, js/lib/crop.js).

   Since v140, from a review of the whole scan on the owner's seven photos. The box says when the receipt is too small
   in the photo to read, before any time is spent reading it: at half its size the long receipt went from 28 lines
   right of 29 to 2. And the list is one you can finish on: a priced line that names no drink it knows is ticked all the
   same, since at a cafe it most likely is one (three of his ten drinks came unticked); the price is a box, where it
   could only be put right on the next screen; and a reading that went wrong can be kept, photo and all, on the phone,
   to be shared later and made into a test, which is how every fix since v134 came about.
   And the receipt's picture stays in view for as long as its drinks are being put right ("can we keep the image
   throughout the receipt editing process"): it is pinned while the list scrolls under it, and it goes on with the
   drinks to each cup's sheet and to Add a visit, where it had been let go the moment Log was pressed. */

function scanOn() {
  return isAdmin;
}
/** Reading a photo in the app needs WebAssembly and a way to decode the photo. */
function _scanCanRead() {
  return typeof WebAssembly === "object" && typeof createImageBitmap === "function";
}
const SCAN_WAIT_MS = 90000;
/* Enough for small receipt print to be read, and no more: every extra pixel is time on a phone */
const SCAN_SIDE = 2400;
const OCR_DIR = "vendor/tesseract-7.0.0/";
/** The scan in progress: what the sheet is showing while it is not the quick cup. @type {any} */
let _scan = null;
/** A receipt shared to the app and not read yet. @type {{text: string, photo: Blob|null, at: number}|null} */
let _scanShare = null;
const SHARE_FRESH_MS = 600000;
/* The share sheet's way in (manifest.json share_target; sw.js stores what was shared and opens ./?do=scan). It goes
   where Log goes: standing in a cafe on your list, that cafe's reading starts at once; anywhere else it is Add a
   visit, and the receipt waits for the cafe's name and the Scan button. */
async function scanShared() {
  if (!scanOn()) return;
  let text = "",
    photo = null;
  try {
    const c = await caches.open("cafemap-share");
    const t = await c.match("./__share/text"),
      p = await c.match("./__share/photo");
    if (t) text = await t.text();
    if (p) photo = await p.blob();
    await caches.delete("cafemap-share");
  } catch (e) {
    warn("scan.js share", e);
  }
  if (!text.trim() && !photo) return;
  _scanShare = { text: text, photo: photo, at: Date.now() };
  let asked = false;
  ifLocationAlreadyAllowed(function () {
    asked = true;
    showUserLocation(false);
  });
  /* up to six seconds for a fix, as the Log shortcut waits; none is coming if location was never allowed */
  const go = /** @param {number} left */ function (left) {
    const fresh = userLoc && Date.now() - userLocAt < HERE_FRESH_MS;
    if (!fresh && left > 0 && (asked || left > 10)) {
      setTimeout(() => go(left - 1), 500);
      return;
    }
    if (logHere()) scanStart();
    else {
      openForm();
      toast("Add the cafe’s name, then tap Scan. Your receipt is waiting.");
    }
  };
  go(12);
}
/** Scan opens the camera (v136). From v129 it opened on a box for the receipt's text, for the phone's own reader to
    fill; the owner had it taken out. A receipt shared to the app is still read first, with no photo asked for. */
function scanStart() {
  if (!scanOn()) return;
  /* this one is read now (Add a visit), not kept for later */
  _snapFor = "";
  if (_scanShare && Date.now() - _scanShare.at < SHARE_FRESH_MS) {
    const s = _scanShare;
    _scanShare = null;
    if (s.photo) _scanRun(s.photo);
    else _scanTextRun(s.text);
    return;
  }
  _scanShare = null;
  if (!_scanCanRead()) {
    toast("This browser can’t read a photo. Type it in.");
    return;
  }
  scanPhoto();
}
function scanTyped() {
  const box = /** @type {HTMLTextAreaElement|null} */ ($("scan-text")),
    go = /** @type {HTMLButtonElement|null} */ ($("scan-go"));
  if (box && go) go.disabled = !box.value.trim();
}
/** The box's text, read as a receipt. */
function scanText() {
  const box = /** @type {HTMLTextAreaElement|null} */ ($("scan-text"));
  _scanTextRun(box ? box.value : "");
}
/** @param {string} text */
function _scanTextRun(text) {
  const run = text.trim() ? _scanNew() : null;
  if (!run) return;
  /* the photo, if there is one, goes with the reading, so Back to the text can show it again */
  const prev = _scan;
  if (prev && prev.url) {
    run.url = prev.url;
    run.orig = prev.orig;
    run.show = prev.show;
    run.doubt = prev.doubt;
    run.pic = prev.pic;
    prev.url = "";
    prev.orig = "";
    prev.pic = null;
  }
  _scanStop();
  _qc = null;
  if ($("dnsheet").hidden) openSheet("");
  _sheetOnClose = _scanStop;
  run.text = text;
  _scan = run;
  _scanRoute(run, parseReceipt(text, _scanCtx(run)));
}
/** The lines a drink could be picked from: the ones with words in them. @param {any} run */
function _scanLinesOf(run) {
  return receiptLines(run.text || "", ccyMeta(run.code).dec).filter(l => /[A-Za-z].*[A-Za-z]/.test(l)).slice(0, 40);
}
/** A layout the rules do not know: the text's lines, to tap the one that names your drink. @param {any} run @param {boolean} fromList */
function _scanLines(run, fromList) {
  run.lines = _scanLinesOf(run);
  run.items = [];
  run.back = fromList ? "list" : "";
  _scanShow(
    '<span class="dngrab" aria-hidden="true"></span><div class="qctop"><div class="dnhead"><h2 id="dns-title">Which line is your drink?</h2><p>' +
      (fromList ? "Tap the line that names your drink." : "It couldn’t find a drink in this layout. Tap the line that names yours.") + "</p></div>" + _scanClose() + "</div>" +
      _scanThumb(run) +
      '<div class="scanlines">' +
      run.lines.map((l, i) => '<button type="button" class="scanln" aria-pressed="false" data-i="' + i + '"' + act("scanLine", ["$data.i"]) + ">" + esc(l) + "</button>").join("") +
      "</div>" +
      '<label class="dnlab" for="scan-linename">Drink</label>' +
      '<input id="scan-linename" class="scanname" type="text" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="80" placeholder="Tap a line above"' + act("scanLineName", ["$value"], "input") + ">" +
      '<div class="dnact"><button type="button" class="btn ghost"' + act("scanBack") + ">" + (fromList ? "Back to the list" : _scanBackWord(run)) + "</button>" +
      '<button type="button" class="btn" id="scan-log"' + act("scanLog") + " disabled>Tap a line</button></div>"
  );
}
function _scanLineSync() {
  const btn = /** @type {HTMLButtonElement|null} */ ($("scan-log"));
  const named = !!(_scan && _scan.items[0] && _scan.items[0].n.trim());
  if (btn) {
    btn.disabled = !named;
    btn.textContent = named ? "Log 1 cup" : "Tap a line";
  }
}
/** @param {string} i */
function scanLine(i) {
  if (!_scan || !_scan.lines || !_scan.lines[+i]) return;
  _scan.items = [Object.assign({ i: 0, on: true, say: "" }, lineItem(_scan.lines, +i, _scanCtx(_scan)))];
  $("dns-panel").querySelectorAll(".scanln").forEach(b => b.setAttribute("aria-pressed", String(/** @type {HTMLElement} */ (b).dataset.i === String(i))));
  const box = /** @type {HTMLInputElement|null} */ ($("scan-linename"));
  if (box) box.value = _scan.items[0].n;
  _scanLineSync();
}
/** The name, put right or typed outright. @param {string} v */
function scanLineName(v) {
  if (!_scan) return;
  if (!_scan.items.length) _scan.items = [{ i: 0, on: true, say: "", n: "", isNew: true, printed: "", drink: true, odd: false, price: null, size: "", sweet: "", ice: "", milk: "" }];
  _scan.items[0].n = String(v).slice(0, 80);
  _scanLineSync();
}
function scanPickLine() {
  if (_scan) _scanLines(_scan, true);
}
/* Paste a receipt (v143). A cafe often sends the receipt by email, and the owner asked whether that could be made
   easier; its text copies cleanly, and text needs no photo, no box and no reader, only the rules. The app had nowhere
   to paste since the text box was taken out of the photo's path in v136. Paste reads what is on the clipboard and goes
   straight to the drinks. A phone asks first, and may refuse, and some will not hand a page the clipboard at all: then
   it is a box to paste into with the phone's own Paste. Nothing is sent anywhere. */
const PASTE_MOST = 20000;
async function scanPaste() {
  if (!scanOn()) return;
  let text = "";
  try {
    if (navigator.clipboard && navigator.clipboard.readText) text = String((await navigator.clipboard.readText()) || "");
  } catch (e) {
    /* not allowed, or not a thing this phone gives a page: the box is the way in */
    text = "";
  }
  if (text.trim()) {
    _scanTextRun(text.slice(0, PASTE_MOST));
    return;
  }
  const run = _scanNew();
  if (!run) return;
  _scanStop();
  _qc = null;
  if ($("dnsheet").hidden) openSheet("");
  _sheetOnClose = _scanStop;
  _scan = run;
  _scanReview(run, "", true);
  const box = /** @type {HTMLTextAreaElement|null} */ ($("scan-text"));
  if (box) box.focus({ preventScroll: true });
}
/** Text shared to the app, to put right when no drink was found in it; and the box a receipt is pasted into (v143). A
    photo stopped here too, from v131 until the owner had that taken out in v138; what a photo's reading needs is on
    the list of drinks now. @param {any} run @param {string} text @param {boolean} [paste] an empty box to paste into */
function _scanReview(run, text, paste) {
  run.text = text;
  _scanShow(
    '<span class="dngrab" aria-hidden="true"></span><div class="qctop"><div class="dnhead"><h2 id="dns-title">' + (paste ? "Paste your receipt" : "Check what it read") + "</h2><p>" +
      (paste ? "Copy the receipt’s text from your email, then paste it here." : "Fix anything it got wrong, then continue.") + "</p></div>" + _scanClose() + "</div>" +
      '<label class="dnlab" for="scan-text">' + (paste ? "Receipt text" : "Text it read") + "</label>" +
      '<textarea id="scan-text" class="dntext scantxt" rows="7" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"' + (paste ? ' placeholder="Press and hold here, then Paste"' : "") + act("scanTyped", [], "input") + ">" + esc(text) + "</textarea>" +
      '<div class="dnact"><button type="button" class="btn ghost"' + act("scanPhoto") + ">Take a photo</button>" +
      '<button type="button" class="btn" id="scan-go"' + act("scanText") + (text.trim() ? "" : " disabled") + ">Find the drinks</button></div>"
  );
}
/** The picture above the drinks: as the reader saw it, cleaned up, or as you took it. Only the picture changes, so a name
    you have put right stays. @param {string} v "clean" or "orig" */
function scanShowAs(v) {
  /* the reading's picture while there is a reading, and after it the one kept on */
  const run = _scan && _scan.orig ? _scan : _scanPic;
  if (!run || !run.orig) return;
  run.show = v === "orig" ? "orig" : "clean";
  const img = /** @type {HTMLImageElement|null} */ ($("scan-thumbimg"));
  if (img) img.src = run.show === "orig" ? run.orig : run.url;
  document.querySelectorAll(".scanseg button").forEach(function (b) {
    const on = /** @type {HTMLElement} */ (b).dataset.v === run.show;
    b.setAttribute("aria-pressed", String(on));
    b.classList.toggle("on", on);
  });
}
/** The picture the names are checked against, above the list (v132): the part of the photo you boxed, pulled flat (v135)
    and cleaned up (v136), with a switch to the part as you took it. It is pinned while what is under it scrolls (v140).
    @param {any} o a reading, or the picture kept on after one (_scanPic) */
function _scanThumb(o) {
  if (!o || !o.url) return "";
  const cut = o.cut != null ? o.cut : !!(o.pic && o.pic.read && o.pic.read !== "all"),
    orig = o.show === "orig" && !!o.orig;
  /* With the drinks' places known it is shown at the sheet's width, where its print can be read, in a window that moves
     to the drink in hand (v140). Without them (text shared to the app, a layout no drink was found in) it is shown
     whole, as before. Its size is given so the window knows the picture's height before the picture has loaded. */
  const zoom = !!(o.band && o.pw && o.ph);
  const img = '<img id="scan-thumbimg" src="' + esc(orig ? o.orig : o.url) + '" alt="' + (cut ? "Your receipt, cut out of your photo" : "Your photo") + '"' + (zoom ? ' width="' + o.pw + '" height="' + o.ph + '"' : "") + ">";
  return (
    (zoom
      ? '<div class="scanthumb zoom" tabindex="0" role="group" aria-label="Your receipt, at the drink you are on"><div class="scanpage">' + img + '<span class="scanmark" aria-hidden="true" hidden></span></div></div>'
      : '<div class="scanthumb">' + img + "</div>") +
    (o.orig
      ? '<div class="seg scanseg" role="group" aria-label="Picture">' +
        [["clean", "Cleaned up"], ["orig", "Original"]].map(v => '<button type="button" data-v="' + v[0] + '" aria-pressed="' + ((v[0] === "orig") === orig) + '"' + ((v[0] === "orig") === orig ? ' class="on"' : "") + act("scanShowAs", ["$data.v"]) + ">" + v[1] + "</button>").join("") +
        "</div>"
      : "")
  );
}
/* The receipt's picture, kept on after its reading is done with (v140): while each cup is checked on its own sheet, and
   in Add a visit while the rows it filled in are put right. { url, orig, show, cut } */
/** @type {any} */
let _scanPic = null;
/** Lets go of it, and takes it off Add a visit. */
function _scanPicFree() {
  if (_scanPic)
    new Set([_scanPic.url, _scanPic.orig]).forEach(function (u) {
      if (u) URL.revokeObjectURL(u);
    });
  _scanPic = null;
  const at = $("f-scanpic");
  if (at) {
    at.hidden = true;
    at.innerHTML = "";
  }
}
/** Takes the picture from a reading that is about to end, so ending it does not let the picture go. @param {any} run */
function _scanPicTake(run) {
  /* no reading: a later cup of the same receipt, whose picture is kept already */
  if (!run) return;
  /* a reading with no photo (text shared to the app) must not be shown beside the last receipt's */
  _scanPicFree();
  if (!run.url) return;
  _scanPic = { url: run.url, orig: run.orig || "", show: run.show || "clean", cut: !!(run.pic && run.pic.read && run.pic.read !== "all"), pw: run.pw, ph: run.ph, band: run.band || null, at: run.band || null };
  run.url = "";
  run.orig = "";
}
/** Moves a picture shown at the sheet's width to a place on the receipt and, for one drink's line, marks the line.
    Nothing to do for a picture shown whole. @param {ParentNode|null} root what holds the picture
    @param {{y0: number, y1: number, mark?: boolean}|null} at parts of the picture's height */
function _scanAim(root, at) {
  const win = /** @type {HTMLElement|null} */ (root && root.querySelector(".scanthumb.zoom"));
  if (!win || !at) return;
  const page = /** @type {HTMLElement} */ (win.firstElementChild),
    mark = /** @type {HTMLElement|null} */ (win.querySelector(".scanmark"));
  const all = page.offsetHeight,
    seen = win.clientHeight,
    tall = (at.y1 - at.y0) * all;
  /* one line sits in the middle; several that will not all fit start just under the window's top */
  const top = tall > seen * 0.8 ? at.y0 * all - seen * 0.1 : ((at.y0 + at.y1) / 2) * all - seen / 2;
  win.scrollTop = Math.max(0, Math.min(all - seen, top));
  if (!mark) return;
  mark.hidden = !at.mark;
  if (at.mark) {
    const pad = (at.y1 - at.y0) * 0.35;
    mark.style.top = (at.y0 - pad) * 100 + "%";
    mark.style.height = (at.y1 - at.y0 + 2 * pad) * 100 + "%";
  }
}
/** The kept picture, moved to the drink it is being checked against. A cup's sheet is drawn again at every choice made
    on it (form.js, _qcRedraw), which puts the picture back at its top. */
function _scanPicAim() {
  if (!_scanPic) return;
  const form = $("f-scanpic");
  _scanAim(form && !form.hidden ? form : $("dns-panel"), _scanPic.at);
}
/* On the list the picture follows the drink in hand: its name, its price or its tick taken up moves the picture to its
   line. A tap counts as well as the focus, since a phone gives a button no focus when it is tapped. */
["focusin", "click"].forEach(function (kind) {
  document.addEventListener(kind, function (e) {
    const el = e.target instanceof Element ? e.target.closest(".scanlist .scanrow") : null,
      tag = /** @type {HTMLElement|null} */ (el && el.querySelector("[data-i]"));
    const x = _scan && tag ? _scan.items[+(tag.dataset.i || -1)] : null;
    if (x && x.at) _scanAim($("dns-panel"), { y0: x.at.y0, y1: x.at.y1, mark: true });
  });
});
/** The kept picture, for a cup's sheet (form.js, _qcHTML). */
function _scanPicHTML() {
  return _scanThumb(_scanPic);
}
/** Sets the kept picture aside while one screen closes on the way to the next, since a screen that closes lets it go
    (form.js: a cup saved with more of the receipt to come, and a cup taken on to the whole form). @returns {any} */
function _scanPicAside() {
  const p = _scanPic;
  _scanPic = null;
  return p;
}
/** Puts back a picture set aside. @param {any} p */
function _scanPicBack(p) {
  if (!p) return;
  _scanPicFree();
  _scanPic = p;
}
/** The kept picture in Add a visit: above the rows the receipt filled in, pinned while they are put right, until you
    hide it or leave the form. */
function _scanPicShow() {
  const at = $("f-scanpic");
  if (!at || !_scanPic) return;
  at.innerHTML = _scanThumb(_scanPic) + '<button type="button" class="scanalt" id="f-scanpic-hide"' + act("scanPicHide") + ">Hide the receipt</button>";
  at.hidden = false;
  _scanAim(at, _scanPic.at);
}
/** What the way back from a list is called, which is where it goes (scanBack): to the photo's box, or for text shared
    to the app, to that text. @param {any} run */
function _scanBackWord(run) {
  return run.pic ? "Adjust crop" : "Back to the text";
}
/** What the reader was unsure of in a drink's line (doubtWords, js/lib/scan.js), as a line under the drink: its words
    as printed, and its price. Before v138 these were chips under the text. @param {any} x a row @param {string[]} doubt */
function _scanUnsure(x, doubt) {
  /* read again by itself and found sure (v141) */
  if (x.sure) return "";
  const names = doubt.filter(w => !!x.printed && x.printed.includes(w));
  const price = x.price != null && doubt.some(w => Math.abs(parseFloat(w.replace(/[^0-9.,]/g, "").replace(",", ".")) - x.price) < 0.005);
  if (!names.length) return price ? "The reader wasn’t sure of the price." : "";
  return "The reader wasn’t sure of “" + names.join("”, “") + "”" + (price ? " or the price." : ".");
}
/* the photo as it is shown under the box, on its longer side; and the shortest a side of the box may be, of the photo's
   shorter side, so the box cannot be closed up to nothing */
const CROP_SHOW = 1600;
const CROP_LEAST = 0.06;
const CROP_START = 0.08;
/* The shorter side of the box, in the photo's own pixels, under which its print is unlikely to read (v140). Measured on
   the owner's receipts, shrunk: one 372 across read 26 lines right of 29, and at 248 across, 2. */
const CROP_SMALLEST = 380;
/** Is the part boxed too small in the photo for its print to read? @param {any} pic */
function _scanSmall(pic) {
  const s = quadSize(_scanQuadPx(pic, pic.quad));
  return Math.min(s.w, s.h) < CROP_SMALLEST;
}
/* Pieces of the photo, on a grid across it, each judged for print, blur and brightness as the photo comes in
   (patchLook, js/lib/crop.js), at the size it would have in a photo 1650 across its longer side, which is the size the
   thresholds were measured at. The box then asks only which pieces it holds, so what it says can follow a corner. */
const LOOK_LONG = 1650;
const LOOK_INSIDE = 0.9; /* of the box, about its middle: a piece on its very edge may be the table */
const LOOK_TINT = 0.3; /* a piece whose paper is this far from grey is coloured: a button, a table, and not paper in shadow */
const LOOK_SIDE = 128;
const LOOK_ACROSS = 8;
const LOOK_DOWN_MOST = 12;
/** @param {ImageBitmap} bmp @returns {any[]} each piece with where its middle is, as parts of the photo */
function _scanLooks(bmp) {
  try {
    const across = LOOK_ACROSS,
      down = Math.max(2, Math.min(LOOK_DOWN_MOST, Math.round((across * bmp.height) / bmp.width)));
    const k = Math.min(1, LOOK_LONG / Math.max(bmp.width, bmp.height));
    const side = Math.max(16, Math.min(LOOK_SIDE, Math.floor((bmp.width * k) / across), Math.floor((bmp.height * k) / down))),
      from = side / k;
    const cv = document.createElement("canvas");
    cv.width = cv.height = side;
    const g = cv.getContext("2d", { willReadFrequently: true });
    g.imageSmoothingQuality = "high";
    const Y = new Uint8Array(side * side),
      out = [];
    for (let j = 0; j < down; j++)
      for (let i = 0; i < across; i++) {
        const x = (i + 0.5) / across,
          y = (j + 0.5) / down;
        g.drawImage(bmp, Math.round(x * bmp.width - from / 2), Math.round(y * bmp.height - from / 2), from, from, 0, 0, side, side);
        const d = g.getImageData(0, 0, side, side).data;
        for (let p = 0, k = 0; k < Y.length; p += 4, k++) Y[k] = (d[p] * 77 + d[p + 1] * 150 + d[p + 2] * 29) >> 8;
        const look = patchLook(Y, side, side);
        /* the colour of its paper: of the pixels about as bright as the paper is */
        let r = 0,
          gr = 0,
          bl = 0;
        for (let p = 0, k = 0; k < Y.length; p += 4, k++)
          if (Y[k] >= look.paper - 8) {
            r += d[p];
            gr += d[p + 1];
            bl += d[p + 2];
          }
        const most = Math.max(r, gr, bl);
        out.push(Object.assign({ x: x, y: y, tint: most > 0 && (most - Math.min(r, gr, bl)) / most > LOOK_TINT }, look));
      }
    return out;
  } catch (e) {
    warn("scan.js looks", e);
    return [];
  }
}
/** Whether a place is inside the box: on the same side of all four of its edges. @param {number[][]} q @param {number} x @param {number} y */
function _scanInBox(q, x, y) {
  let side = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i],
      b = q[(i + 1) % 4];
    const c = Math.sign((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]));
    if (c && side && c !== side) return false;
    side = side || c;
  }
  return true;
}
/** Why the part boxed may not read, if it may not: "small", "blur", "shadow", or "". @param {any} pic */
function _scanWhy(pic) {
  if (_scanSmall(pic)) return "small";
  const mx = pic.quad.reduce(/** @param {number} s @param {number[]} p */ (s, p) => s + p[0] / 4, 0),
    my = pic.quad.reduce(/** @param {number} s @param {number[]} p */ (s, p) => s + p[1] / 4, 0);
  const inner = pic.quad.map(/** @param {number[]} p */ p => [mx + (p[0] - mx) * LOOK_INSIDE, my + (p[1] - my) * LOOK_INSIDE]);
  return photoCheck((pic.looks || []).filter(/** @param {any} l */ l => _scanInBox(inner, l.x, l.y))).why;
}
/* What the box says for each, always with what to do about it. */
/** @type {Record<string, string>} */
const SCAN_WHY = {
  small: "The receipt is small in this photo, so its print may not read. Move closer and retake.",
  blur: "This photo looks blurred, so its print may not read. Hold the phone still and retake.",
  shadow: "A shadow falls across the receipt, so part of it may not read. Turn to even light and retake.",
};
/** What the box offers under the photo. With the receipt too small to read, it says so and Retake comes first; the box
    can still be read, and the whole photo is no better, so that drops to the link. The same goes for a photo that is
    blurred or in shadow (v141). @param {string} why "" for a box that should read */
function _scanCropActs(why) {
  return why
    ? '<p class="scansmall" id="' + (why === "small" ? "scan-small" : "scan-warn") + '" data-why="' + esc(why) + '" role="status">' + esc(SCAN_WHY[why] || "") + "</p>" +
        '<div class="dnact"><button type="button" class="btn ghost" id="scan-read"' + act("scanCropGo") + ">Read anyway</button>" +
        '<button type="button" class="btn" id="scan-again"' + act("scanPhoto") + ">Retake</button></div>" +
        '<button type="button" class="scanalt" id="scan-all"' + act("scanCropAll") + ">Whole photo</button>"
    : '<div class="dnact"><button type="button" class="btn ghost" id="scan-all"' + act("scanCropAll") + ">Whole photo</button>" +
        '<button type="button" class="btn" id="scan-read"' + act("scanCropGo") + ">Read this part</button></div>" +
        '<button type="button" class="scanalt"' + act("scanPhoto") + ">Retake</button>";
}
/** A box, held as fractions of the photo, in the photo's own pixels. @param {any} pic @param {number[][]} q */
function _scanQuadPx(pic, q) {
  return q.map(p => [p[0] * pic.w, p[1] * pic.h]);
}
/** @param {any} pic @param {number[][]} q */
function _scanQuadOk(pic, q) {
  return quadOk(_scanQuadPx(pic, q), CROP_LEAST * Math.min(pic.w, pic.h));
}
/** Where's the receipt? Your photo with a straight box over it, a corner to drag at each of its corners (v135; straight
    since v142). Nothing is read until you say which part. @param {any} run */
function _scanCrop(run) {
  const pic = run.pic;
  _scanShow(
    '<span class="dngrab" aria-hidden="true"></span><div class="qctop"><div class="dnhead"><h2 id="dns-title">Where’s the receipt?</h2><p>' +
      (pic.guess ? "Drag a corner until the box holds it." : "Drag a corner until the box holds the receipt.") + "</p></div>" + _scanClose() + "</div>" +
      '<div class="scancropwrap"><div class="scancrop" id="scan-crop"><img id="scan-cropimg" src="' + esc(pic.url) + '" alt="Your photo" draggable="false">' +
      '<svg class="scanquad" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path id="scan-shade" fill-rule="evenodd"/><polygon id="scan-edge"/></svg>' +
      ["Top left", "Top right", "Bottom right", "Bottom left"].map((n, i) => '<button type="button" class="scanhd" data-i="' + i + '" aria-label="' + n + ' corner"></button>').join("") +
      '<canvas class="scanloupe" id="scan-loupe" width="208" height="208" hidden></canvas></div></div>' +
      '<div class="scancropacts" id="scan-cropacts"></div>'
  );
  _scanCropDraw();
  $("scan-crop").querySelectorAll(".scanhd").forEach(function (h) {
    const el = /** @type {HTMLElement} */ (h),
      i = +el.dataset.i;
    /* where on the corner the finger took hold, so the corner does not jump to the finger */
    let off = [0, 0];
    /** @param {number} x @param {number} y a place on the screen, as a fraction of the photo */
    const at = function (x, y) {
      const r = $("scan-cropimg").getBoundingClientRect();
      return r.width && r.height ? [(x - r.left) / r.width, (y - r.top) / r.height] : null;
    };
    el.addEventListener("pointerdown", function (e) {
      const p = at(e.clientX, e.clientY),
        q = _scan && _scan.pic && _scan.pic.quad;
      if (!p || !q) return;
      off = [p[0] - q[i][0], p[1] - q[i][1]];
      el.dataset.drag = "1";
      /* the finger may leave the corner on the way; the drag still belongs to it */
      try {
        el.setPointerCapture(e.pointerId);
      } catch (err) {
        warn("scan.js crop capture", err);
      }
      _scanLoupe(i);
    });
    el.addEventListener("pointermove", function (e) {
      const p = el.dataset.drag ? at(e.clientX, e.clientY) : null;
      if (!p) return;
      _scanCropMove(i, p[0] - off[0], p[1] - off[1]);
      _scanLoupe(i);
    });
    const end = function () {
      delete el.dataset.drag;
      _scanLoupe(-1);
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    /* the arrow keys move a corner too: a little, or with Shift a lot */
    el.addEventListener("keydown", function (e) {
      const d = /** @type {Record<string, number[]>} */ ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] })[e.key],
        q = _scan && _scan.pic && _scan.pic.quad;
      if (!d || !q) return;
      e.preventDefault();
      const step = e.shiftKey ? 0.03 : 0.005;
      _scanCropMove(i, q[i][0] + d[0] * step, q[i][1] + d[1] * step);
    });
  });
}
/** Puts the box where its corners are: the shade outside it, its edge, and the four corners to drag. */
function _scanCropDraw() {
  const pic = _scan && _scan.pic,
    box = $("scan-crop");
  if (!pic || !box) return;
  const pts = pic.quad.map(/** @param {number[]} p */ p => (p[0] * 100).toFixed(2) + " " + (p[1] * 100).toFixed(2));
  $("scan-shade").setAttribute("d", "M0 0H100V100H0Z M" + pts.join(" L") + "Z");
  $("scan-edge").setAttribute("points", pts.join(" "));
  box.querySelectorAll(".scanhd").forEach(function (h, i) {
    const s = /** @type {HTMLElement} */ (h).style;
    s.left = pic.quad[i][0] * 100 + "%";
    s.top = pic.quad[i][1] * 100 + "%";
  });
  /* what is offered follows the box: drawn again only when what is wrong with the part boxed changes */
  const acts = $("scan-cropacts"),
    why = _scanWhy(pic);
  if (acts && acts.dataset.why !== why) {
    acts.dataset.why = why;
    acts.innerHTML = _scanCropActs(why);
  }
}
/** One corner goes where it is put, inside the photo, and the box stays straight: until v142 each corner moved alone,
    and the owner found himself forever evening out its left and right sides ("can it just be straight?"). The move is
    taken only while the box is still a box, so a corner cannot be dragged past its neighbours or the box closed up.
    @param {number} i @param {number} x @param {number} y */
function _scanCropMove(i, x, y) {
  const pic = _scan && _scan.pic;
  if (!pic) return;
  const next = pic.quad.map(/** @param {number[]} p */ p => p.slice());
  const nx = Math.min(1, Math.max(0, x)),
    ny = Math.min(1, Math.max(0, y));
  /* The box stays a straight box (v142): a corner takes with it the two sides it joins, so the corner beside it keeps
     level with it and the one above or below keeps in line. The corners run top left, top right, bottom right, bottom
     left: i ^ 1 is the one beside, 3 - i the one above or below. */
  next[i] = [nx, ny];
  next[i ^ 1][1] = ny;
  next[3 - i][0] = nx;
  if (!_scanQuadOk(pic, next)) return;
  pic.quad = next;
  _scanCropDraw();
}
/** The magnifier: the photo around the corner being dragged, enlarged, since the finger is on top of the very thing it
    is placing. It sits in a top corner of the photo, the one the finger is not in. @param {number} i the corner, or -1 to put it away */
function _scanLoupe(i) {
  const cv = /** @type {HTMLCanvasElement|null} */ ($("scan-loupe")),
    img = /** @type {HTMLImageElement|null} */ ($("scan-cropimg")),
    pic = _scan && _scan.pic;
  if (!cv) return;
  if (i < 0 || !img || !pic || !img.naturalWidth) {
    cv.hidden = true;
    return;
  }
  const r = img.getBoundingClientRect(),
    q = pic.quad,
    p = q[i];
  const side = cv.width,
    zoom = 2.5,
    shown = 104;
  /* how much of the photo, in its own pixels, fills the glass */
  const nw = ((shown / zoom) * img.naturalWidth) / r.width,
    nh = ((shown / zoom) * img.naturalHeight) / r.height;
  const g = cv.getContext("2d");
  g.fillStyle = "#000";
  g.fillRect(0, 0, side, side);
  g.drawImage(img, p[0] * img.naturalWidth - nw / 2, p[1] * img.naturalHeight - nh / 2, nw, nh, 0, 0, side, side);
  /* the two edges of the box that meet here, and a cross on the corner itself */
  /** @param {number[]} c */
  const to = c => [side / 2 + ((c[0] - p[0]) * img.naturalWidth * side) / nw, side / 2 + ((c[1] - p[1]) * img.naturalHeight * side) / nh];
  const a = to(q[(i + 3) % 4]),
    b = to(q[(i + 1) % 4]);
  g.lineWidth = 3;
  g.strokeStyle = "#fff";
  g.beginPath();
  g.moveTo(a[0], a[1]);
  g.lineTo(side / 2, side / 2);
  g.lineTo(b[0], b[1]);
  g.stroke();
  g.strokeStyle = "rgba(0,0,0,.7)";
  g.lineWidth = 6;
  g.beginPath();
  g.arc(side / 2, side / 2, 9, 0, 7);
  g.stroke();
  g.strokeStyle = "#fff";
  g.lineWidth = 3;
  g.beginPath();
  g.arc(side / 2, side / 2, 9, 0, 7);
  g.stroke();
  cv.classList.toggle("r", p[0] < 0.5);
  cv.hidden = false;
}
function scanCropGo() {
  if (_scan && _scan.pic) _scanRead(_scan, _scan.pic.quad);
}
function scanCropAll() {
  if (_scan && _scan.pic) _scanRead(_scan, null);
}
/* Back, from a list or a reading that came to nothing: to the list the lines were opened from, else to the photo's box
   (move it, read the whole photo, or retake), else to the text that was shared to the app */
function scanBack() {
  const run = _scan;
  if (run && run.back === "list" && run.text != null) {
    run.back = "";
    _scanRoute(run, parseReceipt(run.text, _scanCtx(run)));
    return;
  }
  if (run && run.pic) {
    _scanCrop(run);
    return;
  }
  if (run && run.text != null) {
    _scanReview(run, run.text);
    return;
  }
  scanStart();
}
function scanPhoto() {
  const f = /** @type {HTMLInputElement|null} */ ($("scan-file"));
  if (!f || !scanOn()) return;
  /* so choosing the same photo again still counts as a change */
  f.value = "";
  f.click();
}
/** A scan of the cafe you are on, or of Add a visit. @returns {any} */
function _scanNew() {
  const form = app.dataset.view === "form";
  const c = form ? cafes.find(x => x.id === editId) || null : cafes.find(x => x.id === curId);
  if (!c && !form) return null;
  return { c: c, form: form, code: _scanCode(c), ctl: new AbortController(), url: "", items: [], date: null };
}
/** Where the box starts: the straight box that holds the receipt the app found, and the receipt as found; or, with
    none found or a find that is no box once kept inside the photo, a little in from the photo's edges.
    @param {any} f what _scanFind made @param {number} w @param {number} h @returns {{quad: number[][], found: number[][]|null}} */
function _scanStartBox(f, w, h) {
  const plain = [[CROP_START, CROP_START], [1 - CROP_START, CROP_START], [1 - CROP_START, 1 - CROP_START], [CROP_START, 1 - CROP_START]];
  if (!f) return { quad: plain, found: null };
  const fc = foundCorners(f).map(p => [Math.min(1, Math.max(0, p[0] / w)), Math.min(1, Math.max(0, p[1] / h))]);
  const fx = fc.map(p => p[0]),
    fy = fc.map(p => p[1]);
  const q = [[Math.min(...fx), Math.min(...fy)], [Math.max(...fx), Math.min(...fy)], [Math.max(...fx), Math.max(...fy)], [Math.min(...fx), Math.max(...fy)]];
  return _scanQuadOk({ w: w, h: h }, q) ? { quad: q, found: fc } : { quad: plain, found: null };
}

/* ---------- Snap and go (v144) ----------
   The owner, of logging at the counter: "it'd be nice to just take a picture of the receipt and call it … and then
   later on, do more detailed stuff if you're interested." Two drinks from a receipt took seven steps on four screens,
   each with something to decide, while holding a drink. Scan a receipt on a cafe's sheet now takes the photo and is
   done: the photo is kept on the phone as a receipt to finish, and read quietly while the app is open. Later, Finish
   shows the drinks it found, with the photo to check them against, and one tap logs them all: no box to place unless
   the reading wants one, and no sheet for each cup. Whether you would order it again waits for Tidy up.
   Kept in a cache of their own, which the app's updates leave alone (sw.js): the photo, brought down to 3200 across,
   and beside it which cafe, when, and what was read. Nothing leaves the phone. */
const TODO_CACHE = "cafemap-todo";
const TODO_MOST = 20;
const TODO_SIDE = 3200;
/** The receipts waiting, oldest first: { id, cafe, at, w, h, state: "new" | "read", res? }. @type {any[]} */
let _todo = [];
let _todoLoaded = false,
  _todoBusy = false;
/* the cafe a photo about to be taken is for, when it is to be kept and not read now */
let _snapFor = "";
/** Scan a receipt, on a cafe's sheet: the camera, and the photo kept for later. */
function scanSnap() {
  if (!scanOn() || !curId) return;
  if (!_scanCanRead()) {
    toast("This browser can’t read a photo. Type it in.");
    return;
  }
  if (_todo.length >= TODO_MOST) {
    toast("That’s " + TODO_MOST + " receipts waiting. Finish some first.");
    return;
  }
  _snapFor = curId;
  scanPhoto();
}
/** @param {any} item */
async function _todoPut(item) {
  const keep = Object.assign({}, item);
  delete keep.tried;
  await (await caches.open(TODO_CACHE)).put("__todo/" + item.id + ".json", new Response(JSON.stringify(keep), { headers: { "Content-Type": "application/json" } }));
}
/** @param {string} id @returns {Promise<Blob|null>} */
async function _todoPhoto(id) {
  try {
    const hit = await (await caches.open(TODO_CACHE)).match("__todo/" + id + ".photo");
    return hit ? await hit.blob() : null;
  } catch (e) {
    return null;
  }
}
/** What is waiting, from the phone, once as the app starts. */
async function _todoLoad() {
  if (_todoLoaded) return;
  _todoLoaded = true;
  try {
    if (!(await caches.has(TODO_CACHE))) return;
    const store = await caches.open(TODO_CACHE);
    const found = [];
    for (const k of await store.keys()) {
      if (!/__todo\/\d+\.json$/.test(k.url)) continue;
      const hit = await store.match(k);
      const item = hit ? await hit.json() : null;
      if (item && item.id && item.cafe && !_todo.some(t => t.id === item.id)) found.push(item);
    }
    _todo = _todo.concat(found).sort((a, b) => (a.id < b.id ? -1 : 1));
  } catch (e) {
    warn("scan.js todo load", e);
  }
  try {
    _todoSync();
    _todoReadNext();
  } catch (e) {
    warn("scan.js todo start", e);
  }
}
/** Keeps a photo just taken as a receipt to finish. @param {Blob} file @param {string} cafeId */
async function _todoAdd(file, cafeId) {
  if (!cafes.some(x => x.id === cafeId)) return;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, TODO_SIDE / Math.max(bmp.width, bmp.height));
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(bmp.width * k));
    cv.height = Math.max(1, Math.round(bmp.height * k));
    const g = cv.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(bmp, 0, 0, cv.width, cv.height);
    bmp.close();
    const blob = /** @type {Blob|null} */ (await new Promise(ok => cv.toBlob(ok, "image/jpeg", 0.88)));
    if (!blob) throw new Error("no image");
    let id = Date.now();
    while (_todo.some(t => t.id === String(id))) id++;
    const item = { id: String(id), cafe: cafeId, at: new Date().toISOString(), w: cv.width, h: cv.height, state: "new" };
    await (await caches.open(TODO_CACHE)).put("__todo/" + item.id + ".photo", new Response(blob, { headers: { "Content-Type": "image/jpeg" } }));
    await _todoPut(item);
    _todo.push(item);
    /* the cup's sheet has done its work */
    if (_qc && !$("dnsheet").hidden) closeSheet();
    toast("Saved. Finish it whenever.");
    _todoSync();
    _todoReadNext();
  } catch (e) {
    warn("scan.js snap", e);
    toast("Couldn’t keep that photo. Try again.");
  }
}
/** Reads the next receipt that has not been read, one at a time, and never while a scan is on the screen. */
async function _todoReadNext() {
  if (_todoBusy || _scan || !scanOn() || !_scanCanRead()) return;
  const item = _todo.find(t => t.state === "new" && !t.tried);
  if (!item) return;
  _todoBusy = true;
  /* once a visit to the app: one that will not read is read when it is finished, with the screen to say so */
  item.tried = true;
  _todoSync();
  try {
    await _todoRead(item);
  } catch (e) {
    warn("scan.js todo read", e);
  }
  _todoBusy = false;
  _todoSync();
  _todoReadNext();
}
/** The reading itself, with nothing on the screen: the box as the app would start it, made true, read, and its doubted
    lines looked at again, as a scan does. @param {any} item */
async function _todoRead(item) {
  const c = cafes.find(x => x.id === item.cafe),
    file = await _todoPhoto(item.id);
  if (!c || !file) return;
  const ctx = _scanCtx({ c: c, code: _scanCode(c) });
  const bmp = await createImageBitmap(file);
  const w = bmp.width,
    h = bmp.height,
    box = _scanStartBox(_scanFind(bmp), w, h);
  bmp.close();
  /** @param {number[][]} q */
  const px = q => q.map(p => [p[0] * w, p[1] * h]);
  const made = await _scanPrep(file, px(box.quad), box.found ? px(box.found) : null);
  URL.revokeObjectURL(made.url);
  URL.revokeObjectURL(made.orig);
  const ctl = new AbortController();
  const res = await _scanMake(made.image, ctl.signal, ctx);
  try {
    await _scanCloser(file, made.quad || px(box.quad), res, ctx, ctl.signal);
  } catch (e) {
    warn("scan.js todo closer", e);
  }
  /* let go while it was being read */
  if (!_todo.includes(item)) return;
  item.res = JSON.parse(JSON.stringify(res));
  item.state = "read";
  await _todoPut(item);
}
/** When a receipt was photographed, said shortly. @param {any} item */
function _todoWhen(item) {
  const d = new Date(item.at),
    day = statDayKey(d);
  return (day === localToday() ? "Today" : _noteDay(day)) + ", " + d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
/** What is known of a waiting receipt. @param {any} item */
function _todoSays(item) {
  if (item.state !== "read" || !item.res) return _todoBusy && item.tried ? "Reading it…" : "Not read yet";
  const n = item.res.kind === "receipt" ? item.res.items.length : 0;
  return n ? n + (n === 1 ? " drink found" : " drinks found") : "Needs a look";
}
/** One waiting receipt, as a row with its Finish. @param {any} item @param {boolean} named with its cafe's name, for the list of them all */
function _todoRow(item, named) {
  const c = cafes.find(x => x.id === item.cafe);
  return (
    '<div class="todoitem"><span class="todoic" aria-hidden="true">' + ico("camera") + '</span><span class="todotx"><b>' +
    esc(named ? (c ? c.name : "A cafe no longer on your list") : "Receipt to finish") + "</b><small>" + esc(_todoSays(item) + " · " + _todoWhen(item)) + "</small></span>" +
    (c ? '<button type="button" class="btn todogo" data-id="' + esc(item.id) + '"' + act("todoFinish", ["$data.id"]) + ">Finish</button>" : "") +
    '<button type="button" class="todox" aria-label="Discard this receipt" data-id="' + esc(item.id) + '"' + act("todoDrop", ["$data.id"]) + ">" + ico("x") + "</button></div>"
  );
}
/** The cafe's page: its receipts to finish, under its name (detail.js). @param {Cafe} c */
function todoCard(c) {
  if (!_todoLoaded) _todoLoad();
  const at = $("d-todo");
  if (!at) return;
  const mine = scanOn() && c ? _todo.filter(t => t.cafe === c.id) : [];
  at.hidden = !mine.length;
  at.innerHTML = mine.map(t => _todoRow(t, false)).join("");
}
/** Everything that shows what is waiting, drawn again: the open cafe's page, the list's line, and the sheet of them all. */
function _todoSync() {
  const c = typeof curId === "string" ? cafes.find(x => x.id === curId) : null;
  if (c) todoCard(c);
  const bar = $("todo-bar");
  if (bar) {
    const n = scanOn() ? _todo.length : 0;
    bar.hidden = !n;
    bar.innerHTML = n ? ico("camera") + "<span>" + n + (n === 1 ? " receipt to finish" : " receipts to finish") + "</span>" : "";
  }
  const all = $("todo-all");
  if (all) all.innerHTML = _todo.map(t => _todoRow(t, true)).join("") || '<p class="statnote">Nothing waiting.</p>';
}
/** Every receipt that is waiting, from the list's line. */
function todoOpen() {
  if (!_todo.length) return;
  openSheet(
    '<span class="dngrab" aria-hidden="true"></span><div class="qctop"><div class="dnhead"><h2 id="dns-title">Receipts to finish</h2><p>Photos you took at the counter. They stay on this phone.</p></div>' + _scanClose() + "</div>" +
      '<div class="todo" id="todo-all"></div>'
  );
  _todoSync();
}
/** Finish: the drinks the reading found, at once if it has been read. @param {string} id */
async function todoFinish(id) {
  const item = _todo.find(t => t.id === id);
  if (!item || !scanOn()) return;
  const c = cafes.find(x => x.id === item.cafe),
    file = c ? await _todoPhoto(id) : null;
  if (!c || !file) {
    toast(c ? "That photo is gone." : "That cafe is no longer on your list.");
    if (c) todoDrop(id, true);
    return;
  }
  if (!$("dnsheet").hidden) {
    _sheetOnClose = null;
    closeSheet();
  }
  if (curId !== c.id || app.dataset.view !== "detail") openDetail(c.id);
  _snapFor = "";
  _scanRun(file, item);
}
/** Lets a waiting receipt go, photo and all. @param {string} id @param {boolean} [sure] without asking */
async function todoDrop(id, sure) {
  if (!_todo.some(t => t.id === id)) return;
  if (!sure && !confirm("Discard this receipt photo? Nothing has been logged from it.")) return;
  _todo = _todo.filter(t => t.id !== id);
  /* off the page at once: the photo's going from the phone takes a moment longer, and the card must not wait for it */
  _todoSync();
  try {
    const store = await caches.open(TODO_CACHE);
    await store.delete("__todo/" + id + ".photo");
    await store.delete("__todo/" + id + ".json");
    if (!_todo.length && !(await store.keys()).length) await caches.delete(TODO_CACHE);
  } catch (e) {
    warn("scan.js todo drop", e);
  }
  _todoSync();
  if (!_todo.length && $("todo-all")) closeSheet();
}
/** Every drink ticked on a finished receipt, logged at once: each as the quick cup would have filled it in, from the
    receipt and, for a drink you have had here, the last time. @param {any} run @param {any[]} ticked */
function _todoLogAll(run, ticked) {
  const c = run.c,
    item = run.todo,
    day = run.date || localToday();
  if (!c) return;
  ticked.forEach(function (x) {
    const opts = /** @type {any} */ ({});
    ["size", "sweet", "ice", "milk"].forEach(function (k) {
      if (x[k]) opts[k] = x[k];
    });
    const src = _qcSpec(c, x.n, { scan: { opts: opts } }),
      code = String(src.pc || ccyFor(c)).toUpperCase();
    const amount = x.price != null && !run.other ? x.price.toFixed(ccyMeta(code).dec) : "";
    const cup = /** @type {any} */ (Object.assign({ id: uid(), date: day }, priceFields(amount, code, 0, day)));
    if (!cup.p) delete cup.p;
    ["size", "sweet", "ice", "milk"].forEach(function (k) {
      if (src[k]) cup[k] = src[k];
    });
    qcPut(c, x.n, cup);
  });
  saveCafe(c.id);
  _scanStop();
  _scanPicFree();
  _sheetOnClose = null;
  closeSheet();
  try {
    renderMarkers();
    renderList();
  } catch (e) {
    warn("scan.js todo log", e);
  }
  toast("Logged " + ticked.length + (ticked.length === 1 ? " cup" : " cups"));
  if (item) todoDrop(item.id, true);
  openDetail(c.id);
}
/** @param {HTMLInputElement} el */
function scanPicked(el) {
  /* kept for later only if it was asked for on the page of the cafe that is still open: a camera that was closed
     without a photo leaves the asking behind, and the next photo may be one to read now */
  const file = el.files && el.files[0],
    keep = _snapFor && _snapFor === curId && app.dataset.view === "detail" ? _snapFor : "";
  _snapFor = "";
  if (!file) return;
  if (keep) _todoAdd(file, keep);
  else _scanRun(file);
}
/** Lets go of a reading's pictures: the part that was read, cleaned and as it was, and the photo under the box. @param {any} run */
function _scanFree(run) {
  new Set([run.url, run.orig, run.pic && run.pic.url]).forEach(function (u) {
    if (u) URL.revokeObjectURL(u);
  });
  run.url = "";
  run.orig = "";
  run.pic = null;
}
function _scanStop() {
  if (!_scan) return;
  _scan.ctl.abort();
  _scanFree(_scan);
  _scan = null;
}
/** Where the receipt is in a photo (js/lib/crop.js), in the photo's own pixels, or null. It is only where the box
    starts, and whatever goes wrong in here the box starts in the middle. @param {ImageBitmap} bmp */
function _scanFind(bmp) {
  try {
    /** @param {ImageBitmap|HTMLCanvasElement} from @param {number} side */
    const shrink = function (from, side) {
      const k = Math.min(1, side / Math.max(from.width, from.height));
      const c = document.createElement("canvas");
      c.width = Math.max(8, Math.round(from.width * k));
      c.height = Math.max(8, Math.round(from.height * k));
      const g = c.getContext("2d", { willReadFrequently: true });
      g.imageSmoothingQuality = "high";
      g.drawImage(from, 0, 0, c.width, c.height);
      return c;
    };
    /** @param {HTMLCanvasElement} c */
    const grey = function (c) {
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      const Y = new Uint8Array(c.width * c.height);
      const seen = new Uint32Array(256);
      for (let i = 0, p = 0; p < Y.length; i += 4, p++) seen[(Y[p] = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]))]++;
      /* the photo's own white: the colour of its brightest tenth, whatever the light was. A pixel is plain when it is
         no redder, against that, than it is blue: paper and a pale table are, in shadow too; skin and wood are not. */
      let top = 255;
      for (let n = seen[top]; top > 0 && n < Y.length * 0.1; ) n += seen[--top];
      let wr = 0,
        wb = 0;
      for (let i = 0, p = 0; p < Y.length; i += 4, p++)
        if (Y[p] >= top) {
          wr += d[i];
          wb += d[i + 2];
        }
      const plain = new Uint8Array(Y.length);
      for (let i = 0, p = 0; p < Y.length; i += 4, p++) plain[p] = d[i] * wb - d[i + 2] * wr <= 0.14 * Math.max(d[i] * wb, d[i + 2] * wr, 1) ? 1 : 0;
      return { Y: Y, w: c.width, h: c.height, plain: plain };
    };
    /* down in steps, so a 12-megapixel photo is averaged rather than sampled */
    const mid = shrink(shrink(bmp, CROP_MID * 2), CROP_MID),
      small = shrink(mid, CROP_SMALL);
    const f = findStart(grey(small), grey(mid));
    if (!f) return null;
    const k = bmp.width / small.width;
    return { cx: f.cx * k, cy: f.cy * k, w: f.w * k, h: f.h * k, angle: f.angle };
  } catch (e) {
    warn("scan.js crop", e);
    return null;
  }
}
/* the most of the photo taken in to be flattened, on its longer side: a receipt across a 12-megapixel photo, whole */
const FLAT_SIDE = 3200;
/** The part of the photo inside your box, pulled flat and upright (flatten, js/lib/crop.js), no larger than the reader
    wants. It is cut from the photo's own pixels, before any shrinking, so a small receipt in a large photo keeps its
    detail. @param {ImageBitmap} bmp @param {number[][]} quad the box, in the photo's pixels */
function _scanFlat(bmp, quad) {
  const xs = quad.map(p => p[0]),
    ys = quad.map(p => p[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs))),
    y0 = Math.max(0, Math.floor(Math.min(...ys)));
  const bw = Math.max(2, Math.min(bmp.width, Math.ceil(Math.max(...xs))) - x0),
    bh = Math.max(2, Math.min(bmp.height, Math.ceil(Math.max(...ys))) - y0);
  const s = Math.min(1, FLAT_SIDE / Math.max(bw, bh));
  const src = document.createElement("canvas");
  src.width = Math.max(2, Math.round(bw * s));
  src.height = Math.max(2, Math.round(bh * s));
  const sg = src.getContext("2d", { willReadFrequently: true });
  sg.imageSmoothingQuality = "high";
  sg.drawImage(bmp, x0, y0, bw, bh, 0, 0, src.width, src.height);
  const q = quad.map(p => [((p[0] - x0) * src.width) / bw, ((p[1] - y0) * src.height) / bh]);
  const size = quadSize(q);
  const k = Math.min(1, SCAN_SIDE / Math.max(size.w, size.h));
  const cv = document.createElement("canvas");
  cv.width = Math.max(8, Math.round(size.w * k));
  cv.height = Math.max(8, Math.round(size.h * k));
  const px = cv.getContext("2d").createImageData(cv.width, cv.height);
  px.data.set(flatten(sg.getImageData(0, 0, src.width, src.height).data, src.width, src.height, q, cv.width, cv.height));
  cv.getContext("2d").putImageData(px, 0, 0);
  return cv;
}
/** What is read, three times over: as the reader gets it, grey with the light evened and colour left out (readable,
    js/lib/crop.js; before v136 its contrast was only stretched), that same picture to show (url), and the part as it was
    in the photo (orig). Drawing it on a canvas also turns it upright.
    With a box it is the part of the photo inside it, pulled flat (v135); with none, the whole photo.
    @param {Blob} file @param {number[][]|null} [quad] in the photo's pixels @param {number[][]|null} [hint] the receipt as found, for a box left untouched @returns {Promise<{image: HTMLCanvasElement, url: string, orig: string, quad: number[][]|null, how: string}>} */
async function _scanPrep(file, quad, hint) {
  const bmp = await createImageBitmap(file);
  /** @type {HTMLCanvasElement} */
  let cv;
  const made = quad ? _scanTrue(bmp, quad, hint) : null;
  if (made) cv = _scanFlat(bmp, made.quad);
  else {
    const k = Math.min(1, SCAN_SIDE / Math.max(bmp.width, bmp.height));
    cv = document.createElement("canvas");
    cv.width = Math.round(bmp.width * k);
    cv.height = Math.round(bmp.height * k);
    cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
  }
  bmp.close();
  const g = cv.getContext("2d");
  /** @param {number} q @returns {Promise<Blob|null>} */
  const jpeg = q => new Promise(ok => cv.toBlob(ok, "image/jpeg", q));
  const before = await jpeg(0.7);
  if (!before) throw new Error("no image");
  const px = g.getImageData(0, 0, cv.width, cv.height);
  px.data.set(readable(px.data, cv.width, cv.height));
  g.putImageData(px, 0, 0);
  const after = await jpeg(0.8);
  if (!after) throw new Error("no image");
  return { image: cv, url: URL.createObjectURL(after), orig: URL.createObjectURL(before), quad: made ? made.quad : null, how: made ? made.how : "whole" };
}
/* The straight box, made true before it is read (v142). The box is a plain upright rectangle, and what is in it seldom
   is. Two ways of putting that right are tried on a small copy, and the one that leaves the print in the cleaner rows
   is used on the photo itself, which is so resampled only once:
   - turned level: the lean of the print is measured (skewOf, js/lib/crop.js) and the box turned by it about its middle.
     A lean under LEVEL_LEAST is left alone, since turning a picture softens it;
   - its own corners: a screen in its dark frame has four corners that can be found (findEdges), and pulling those
     square takes out the slant no turning can, as the four free corners used to. Found corners are believed only
     when the print is plainly in cleaner rows for them (TRUE_GAIN): on a crumpled or half-shadowed paper the bright
     patch has corners too, and they are not the paper's.
   A box left exactly where the app started it is not a box anyone drew: it only holds the receipt the app found,
   which leans as it leans. Read as drawn it was bigger than the box of v141, and with the owner's six photos left
   untouched two receipts read worse for it. So an untouched box is read from the receipt as found (hint), unless
   found corners are plainly better still.
   A box that is not upright was placed corner by corner, and is taken as it is. */
const TRUE_SIDE = 480;
const LEVEL_LEAST = 0.6;
const TRUE_GAIN = 1.1;
/** @param {ImageBitmap} bmp @param {number[][]} quad the box in the photo's pixels
    @param {number[][]|null} [hint] the receipt as the app found it, when the box is still where the app put it
    @returns {{quad: number[][], how: string}} the box to pull flat, and how it was come by */
function _scanTrue(bmp, quad, hint) {
  const upright = Math.abs(quad[0][1] - quad[1][1]) < 1 && Math.abs(quad[1][0] - quad[2][0]) < 1 && Math.abs(quad[2][1] - quad[3][1]) < 1 && Math.abs(quad[3][0] - quad[0][0]) < 1;
  if (!upright) return { quad: quad, how: "corners" };
  try {
    const x0 = Math.max(0, quad[0][0]),
      y0 = Math.max(0, quad[0][1]),
      bw = Math.min(bmp.width, quad[2][0]) - x0,
      bh = Math.min(bmp.height, quad[2][1]) - y0;
    if (bw < 16 || bh < 16) return { quad: quad, how: "as drawn" };
    const k = Math.min(1, TRUE_SIDE / Math.max(bw, bh));
    const cv = document.createElement("canvas");
    const w = (cv.width = Math.max(16, Math.round(bw * k))),
      h = (cv.height = Math.max(16, Math.round(bh * k)));
    const g = cv.getContext("2d", { willReadFrequently: true });
    g.imageSmoothingQuality = "high";
    g.drawImage(bmp, x0, y0, bw, bh, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    /** @param {Uint8ClampedArray} px */
    const grey = function (px) {
      const Y = new Uint8Array(w * h);
      for (let p = 0, i = 0; i < Y.length; p += 4, i++) Y[i] = (px[p] * 77 + px[p + 1] * 150 + px[p + 2] * 29) >> 8;
      return Y;
    };
    const Y = grey(d);
    /* in the small copy's own pixels */
    const drawn = [[0, 0], [w, 0], [w, h], [0, h]];
    const lean = skewOf(Y, w, h),
      a = (lean * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a);
    /* the turned box is grown to hold all of the one drawn, so nothing boxed is cut off at its sides by the turn */
    const gx = (w * c + h * Math.abs(s)) / w,
      gy = (w * Math.abs(s) + h * c) / h;
    let best = Math.abs(lean) < LEVEL_LEAST ? drawn : drawn.map(p => [w / 2 + (p[0] - w / 2) * gx * c - (p[1] - h / 2) * gy * s, h / 2 + (p[0] - w / 2) * gx * s + (p[1] - h / 2) * gy * c]),
      how = best === drawn ? "as drawn" : "levelled";
    if (hint) {
      best = hint.map(p => [((p[0] - x0) * w) / bw, ((p[1] - y0) * h) / bh]);
      how = "found";
    }
    const edges = findEdges({ Y: Y, w: w, h: h });
    if (edges) {
      /** @param {number[][]} q */
      const rows = q => rowsOf(grey(flatten(d, w, h, /** @type {any} */ (q), w, h)), w, h);
      if (rows(edges) > rows(best) * TRUE_GAIN) {
        best = edges;
        how = "edges";
      }
    }
    return { quad: best === drawn ? quad : how === "found" && hint ? hint : best.map(p => [x0 + (p[0] * bw) / w, y0 + (p[1] * bh) / h]), how: how };
  } catch (e) {
    warn("scan.js true", e);
    return { quad: quad, how: "as drawn" };
  }
}
/** A copy with its lighting evened out, for a photo the first read got nothing from. Each pixel is compared with the area
    around it, so a shadow across the paper or a dark table around it cannot pull faint print under the reader's one
    black-or-white cut. It costs stray marks at the paper's edge, which is why it is the second look and not the first.
    @param {HTMLCanvasElement} from */
function _scanEven(from) {
  const cv = document.createElement("canvas");
  const w = (cv.width = from.width),
    h = (cv.height = from.height);
  const g = cv.getContext("2d");
  g.drawImage(from, 0, 0);
  const px = g.getImageData(0, 0, w, h);
  const d = px.data;
  /* a running total of brightness, so the average of any box costs four lookups */
  const row = w + 1;
  const sum = new Uint32Array(row * (h + 1));
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 4) {
      sum[(y + 1) * row + x + 1] = d[i] + sum[y * row + x + 1] + sum[(y + 1) * row + x] - sum[y * row + x];
    }
  const r = Math.round(Math.max(w, h) / 24);
  for (let y = 0, i = 0; y < h; y++) {
    const y0 = Math.max(0, y - r),
      y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++, i += 4) {
      const x0 = Math.max(0, x - r),
        x1 = Math.min(w, x + r + 1);
      const mean = (sum[y1 * row + x1] - sum[y0 * row + x1] - sum[y1 * row + x0] + sum[y0 * row + x0]) / ((x1 - x0) * (y1 - y0));
      /* paper comes out near-white whatever the light on it; ink, darker than its surroundings, stays dark */
      d[i] = d[i + 1] = d[i + 2] = Math.min(255, Math.max(0, 255 - (mean - d[i]) * 4 - 20));
    }
  }
  g.putImageData(px, 0, 0);
  return cv;
}
let _ocrLoading = null;
function _ocrLoad() {
  if (typeof Tesseract !== "undefined") return Promise.resolve();
  if (!_ocrLoading)
    _ocrLoading = new Promise(function (ok, no) {
      const s = document.createElement("script");
      s.src = OCR_DIR + "tesseract.min.js";
      s.onload = () => ok(undefined);
      s.onerror = function () {
        _ocrLoading = null;
        no(new Error("reader did not load"));
      };
      document.head.appendChild(s);
    });
  return _ocrLoading;
}
/** What the photo says, with a second look when the first read found nothing to log, or (v139) doubted what it found. A real payment screen stops at one
    read, being short and clean; a total picked out of a long page of print is a receipt the reader mostly missed.
    @param {HTMLCanvasElement} image @param {AbortSignal} signal @param {any} ctx for parseReceipt @param {(step: string) => void} [say] */
async function _scanMake(image, signal, ctx, say) {
  /* a reader may answer with the text alone (the tests' stand-ins do) or with the words it doubted as well */
  /** @param {HTMLCanvasElement} img */
  const look = async function (img) {
    const r = /** @type {any} */ (await scanRead(img, signal, say));
    const text = typeof r === "string" ? r : String((r && r.text) || "");
    return Object.assign(parseReceipt(text, ctx), { text: text, doubt: /** @type {string[]} */ ((r && typeof r !== "string" && r.doubt) || []), rows: /** @type {any[]} */ ((r && typeof r !== "string" && r.rows) || []) });
  };
  /* how many of a look's drinks the reader was sure of, name and price (v139) */
  /** @param {any} r */
  const sure = r => r.items.filter(/** @param {any} x */ x => !_scanUnsure(x, r.doubt)).length;
  const res = await look(image);
  const lines = res.text.split("\n").filter(l => l.trim()).length;
  const found = res.kind === "receipt" || (res.kind === "total_only" && lines <= 8);
  if (found && sure(res) === res.items.length) return res;
  if (say) say("again");
  const again = await look(_scanEven(image));
  /* A first look that found drinks but doubted one gets the second look too, and stands unless the second is sure of
     more of its drinks: on the owner's crumpled receipt the first made "Cachan $6.28" of "Cold Brew $6.25", said it was
     unsure of both, and the second, never taken, read it right. */
  if (found) return again.kind === "receipt" && sure(again) > sure(res) ? again : res;
  return again.items.length > res.items.length || res.kind === "unreadable" ? again : res;
}
/* A closer look at the drinks the reader doubted (v141). The picture it reads is the whole receipt, brought down to
   2400 across its longer side, and a long receipt's print comes out small. A doubted drink's line is cut out of the
   photo as it was taken, at the photo's own size, pulled flat and cleaned as the whole was, and read by itself: more
   of the photo's detail on the one line that matters, and a line is straight even where the receipt is creased. What
   it says is taken only if the reader is sure of it this time; a line doubted twice stays as it was, still marked. */
const CLOSER_MOST = 3; /* lines looked at again, at most: each is a reading of its own */
const CLOSER_PAD = 0.6; /* of the line's height, kept above it and below */
/** @param {Blob} file the photo as taken @param {number[][]} quad the box, in the photo's pixels
    @param {any} res a look's answer, put right in place @param {any} ctx @param {AbortSignal} signal
    @param {(step: string) => void} [say] @returns {Promise<number>} how many drinks it settled */
async function _scanCloser(file, quad, res, ctx, signal, say) {
  const rows = /** @type {{t: string, y0: number, y1: number}[]} */ (res.rows || []);
  if (!rows.length || !res.items || !res.items.length) return 0;
  const where = itemLines(res.items, rows);
  const todo = res.items
    .map(/** @param {any} x @param {number} i */ (x, i) => ({ x: x, row: where[i] >= 0 ? rows[where[i]] : null }))
    .filter(/** @param {any} t */ t => t.row && _scanUnsure(t.x, res.doubt || []))
    .slice(0, CLOSER_MOST);
  if (!todo.length) return 0;
  if (say) say("closer");
  const bmp = await createImageBitmap(file);
  let settled = 0;
  try {
    for (const t of todo) {
      const tall = t.row.y1 - t.row.y0;
      const cv = _scanFlat(bmp, quadBand(quad, t.row.y0 - tall * CLOSER_PAD, t.row.y1 + tall * CLOSER_PAD));
      const g = cv.getContext("2d"),
        px = g.getImageData(0, 0, cv.width, cv.height);
      px.data.set(readable(px.data, cv.width, cv.height));
      g.putImageData(px, 0, 0);
      const r = /** @type {any} */ (await scanRead(cv, signal));
      /* a reader that does not say what it doubted cannot settle a doubt */
      if (!r || typeof r === "string" || !Array.isArray(r.rows) || !r.rows.length) continue;
      /* the strip holds the line and the edges of its neighbours: the line is the one nearest its middle */
      const line = r.rows.slice().sort(/** @param {any} a @param {any} b */ (a, b) => Math.abs((a.y0 + a.y1) / 2 - 0.5) - Math.abs((b.y0 + b.y1) / 2 - 0.5))[0];
      const said = String(line.t || "");
      const it = /** @type {any} */ (parseReceipt(said, ctx).items[0]);
      if (!it) {
        /* Read up close it is no drink at all but a line the rules leave out, a total or a tax, that the first look
           had garbled into one: on the owner's Andytown receipt "Total 12.50" was first read "ie 12.5". It goes,
           unless it is the only row there is. */
        if (res.items.length > 1 && /[A-Za-z]{3}/.test(said) && /\d/.test(said)) {
          res.items.splice(res.items.indexOf(t.x), 1);
          settled++;
        }
        continue;
      }
      if (!it.n || it.price == null || _scanUnsure(it, r.doubt || [])) continue;
      ["n", "price", "drink", "odd", "isNew"].forEach(function (k) {
        t.x[k] = it[k];
      });
      ["size", "sweet", "ice", "milk"].forEach(function (k) {
        if (it[k]) t.x[k] = it[k];
      });
      t.x.printed = [it.printed].concat(String(t.x.printed || "").split(" + ").slice(1)).join(" + ").slice(0, 80);
      t.x.sure = true;
      settled++;
    }
  } finally {
    bmp.close();
  }
  return settled;
}
/** The text in the picture. Tests replace it. Its worker is a file of our own rather than a blob, because a worker
    from a file is not bound by this page's Content Security Policy, which does not allow WebAssembly.
    @param {HTMLCanvasElement} image @param {AbortSignal} signal @param {(step: string) => void} [say] */
async function scanRead(image, signal, say) {
  await _ocrLoad();
  const base = new URL(OCR_DIR, location.href).href;
  const worker = await Tesseract.createWorker("eng", 1, {
    workerPath: base + "worker.min.js",
    workerBlobURL: false,
    corePath: base,
    langPath: base.slice(0, -1),
    logger: m => {
      if (say && m.status === "recognizing text" && m.progress === 0) say("reading");
    },
  });
  const stop = () => worker.terminate();
  try {
    if (signal.aborted) throw new DOMException("stopped", "AbortError");
    signal.addEventListener("abort", stop, { once: true });
    /* one column of lines, keeping the gap before a price */
    await worker.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" });
    /* the words come back too, each with how sure the reader was of it, for Check these (v136) */
    const res = await worker.recognize(image, {}, { blocks: true });
    /** @type {{text: string, confidence: number}[][]} */
    const lines = [];
    /* and where each line is, as a part of the picture's height, for the picture to be moved to a drink's line (v140) */
    /** @type {{t: string, y0: number, y1: number}[]} */
    const rows = [];
    const high = image.height || 1;
    (res.data.blocks || []).forEach(b =>
      (b.paragraphs || []).forEach(p =>
        (p.lines || []).forEach(function (l) {
          lines.push((l.words || []).map(w => ({ text: w.text, confidence: w.confidence })));
          const t = String(l.text || "").trim();
          if (t && l.bbox) rows.push({ t: t, y0: l.bbox.y0 / high, y1: l.bbox.y1 / high });
        })
      )
    );
    return { text: res.data.text, doubt: doubtWords(lines), rows: rows };
  } finally {
    signal.removeEventListener("abort", stop);
    worker.terminate();
  }
}
/** The screen that says to wait, with the photo once there is one to show. @param {string} title */
function _scanWait(title) {
  _scanShow(
    '<div class="scanr"><button type="button" class="ocx" aria-label="Cancel"' + act("closeSheet") + ">" + ico("x") + "</button>" +
      '<div class="scanphoto"><img id="scan-img" alt="Your photo" hidden><span class="scanline" aria-hidden="true"></span></div>' +
      '<div class="scanwords"><h2 id="dns-title">' + esc(title) + '</h2><p id="scan-note">Getting ready. The first time takes a little longer.</p></div></div>'
  );
}
/** A photo, from the file box or shared to the app, as far as its box (v135): nothing is read until you say which part
    of it is the receipt. @param {Blob} file
    @param {any} [todo] a receipt kept to finish later (v144): read as the app boxes it, with no stop at the box */
async function _scanRun(file, todo) {
  _scanStop();
  _scanPicFree();
  const run = _scanNew();
  if (!run) return;
  _scan = run;
  _qc = null;
  if ($("dnsheet").hidden) openSheet("");
  _sheetOnClose = _scanStop;
  _scanWait("Getting your photo ready…");
  try {
    const bmp = await createImageBitmap(file);
    const f = _scanFind(bmp);
    const looks = _scanLooks(bmp);
    const w = bmp.width,
      h = bmp.height;
    const k = Math.min(1, CROP_SHOW / Math.max(w, h));
    const cv = document.createElement("canvas");
    cv.width = Math.round(w * k);
    cv.height = Math.round(h * k);
    cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
    bmp.close();
    const blob = await new Promise(ok => cv.toBlob(ok, "image/jpeg", 0.8));
    if (!blob) throw new Error("no image");
    if (_scan !== run) return;
    /* the box starts on the receipt it found, kept inside the photo; with none found, or a find that is not a box
       once it is kept inside, a little in from the photo's edges */
    /** @type {any} */
    const pic = { file: file, w: w, h: h, looks: looks, url: URL.createObjectURL(blob), guess: false, read: "", quad: [[CROP_START, CROP_START], [1 - CROP_START, CROP_START], [1 - CROP_START, 1 - CROP_START], [CROP_START, 1 - CROP_START]] };
    const box = _scanStartBox(f, w, h);
    if (box.found) {
      pic.quad = box.quad;
      pic.guess = true;
      /* the receipt as it was found, leaning as it leans, and the straight box it was given: a box left where it
         started is read from the first, as it was before the box was straight */
      pic.found = box.found;
      pic.start = box.quad.map(p => p.slice());
    }
    run.pic = pic;
    run.todo = todo || null;
    /* a receipt kept to finish later is read as the app boxes it, with no stop at the box (v144); Adjust crop, on the
       list, is the way back to it */
    if (todo) _scanRead(run, pic.quad);
    else _scanCrop(run);
  } catch (e) {
    if (_scan !== run) return;
    warn("scan.js", e);
    _scanFail("Something went wrong reading that. Try again, or type it in.");
  }
}
/** Reads the part of the photo inside the box, or all of it, and goes on to the drinks it found (to the text it read,
    until v138). A box left as it was is not read twice. @param {any} run @param {number[][]|null} quad as fractions of the photo */
async function _scanRead(run, quad) {
  const pic = run.pic,
    key = quad ? JSON.stringify(quad) : "all";
  if (pic.read === key && run.url && run.text != null) {
    _scanRoute(run, parseReceipt(run.text, _scanCtx(run)));
    return;
  }
  /* an earlier reading that ran out of time has spent its stop: this one gets its own */
  if (run.ctl.signal.aborted) run.ctl = new AbortController();
  const ctl = run.ctl;
  _scanWait("Reading your receipt…");
  const timer = setTimeout(() => ctl.abort(), SCAN_WAIT_MS);
  try {
    /* still exactly where the app put it: read from the receipt as found */
    const untouched = !!quad && !!pic.found && !!pic.start && JSON.stringify(quad) === JSON.stringify(pic.start);
    const made = await _scanPrep(pic.file, quad ? _scanQuadPx(pic, quad) : null, untouched ? _scanQuadPx(pic, pic.found) : null);
    if (_scan !== run) {
      URL.revokeObjectURL(made.url);
      URL.revokeObjectURL(made.orig);
      return;
    }
    new Set([run.url, run.orig]).forEach(u => u && URL.revokeObjectURL(u));
    run.url = made.url;
    run.orig = made.orig;
    run.how = made.how;
    run.pw = made.image.width;
    run.ph = made.image.height;
    run.show = "clean";
    run.doubt = [];
    pic.read = "";
    const img = /** @type {HTMLImageElement|null} */ ($("scan-img"));
    if (img) {
      img.src = made.url;
      img.hidden = false;
    }
    /* an abort stops the reader, which then never answers, so it has to end the wait too */
    const stopped = new Promise((_, no) => ctl.signal.addEventListener("abort", () => no(new DOMException("stopped", "AbortError"))));
    const say = /** @param {string} step */ function (step) {
      const note = $("scan-note");
      if (note && _scan === run)
        note.textContent = step === "again" ? "That was hard to read. Taking a closer look." : step === "closer" ? "Reading a line it wasn’t sure of again, up close." : "Looking for drinks and prices. The photo stays on your phone.";
    };
    if (ctl.signal.aborted) throw new DOMException("stopped", "AbortError");
    /* the box in the photo's pixels, or the whole photo's corners */
    const corners = made.quad || [[0, 0], [pic.w, 0], [pic.w, pic.h], [0, pic.h]];
    /* a receipt kept to finish later was read when it was kept, from this same box: that reading stands (v144) */
    const kept = run.todo && run.todo.res && untouched ? JSON.parse(JSON.stringify(run.todo.res)) : null;
    const made2 = kept ? Promise.resolve(kept) : _scanMake(made.image, ctl.signal, _scanCtx(run), say).then(async function (r) {
      try {
        await _scanCloser(pic.file, corners, r, _scanCtx(run), ctl.signal, say);
      } catch (e) {
        /* the closer look is a help, not a need: the reading stands without it */
        if (e && /** @type {any} */ (e).name === "AbortError") throw e;
        warn("scan.js closer", e);
      }
      return r;
    });
    const res = await Promise.race([made2, stopped]);
    if (_scan !== run) return;
    if (!String(res.text || "").trim()) {
      run.text = null;
      _scanFail("Try your phone’s text reader instead, or type it in.");
    } else {
      pic.read = key;
      run.doubt = res.doubt || [];
      run.text = res.text;
      _scanRoute(run, res);
    }
  } catch (e) {
    if (_scan !== run) return;
    warn("scan.js", e);
    run.text = null;
    _scanFail(
      e && e.name === "AbortError"
        ? "That took too long. Try your phone’s text reader instead, or type it in."
        : navigator.onLine === false
          ? "The reader needs a connection the first time you scan."
          : "Something went wrong reading that. Try again, or type it in."
    );
  } finally {
    clearTimeout(timer);
  }
}
/** The currency of a cafe, or of the form when there is none yet. @param {Cafe|null} c */
function _scanCode(c) {
  return String(ccyFor(c || { cc: formCC, ccy: formCcy })).toUpperCase();
}
/** What the parser needs to know. Your drinks at this cafe come first, then everywhere else, so a name on a receipt
    becomes the name you already use for it. @param {any} run */
function _scanCtx(run) {
  const here = ((run.c && run.c.drinks) || []).map(d => d.n).filter(Boolean);
  const seen = new Set(here.map(n => n.toLowerCase()));
  const rest = Object.values(drinkIndex()).map(e => e.n).filter(n => !seen.has(n.toLowerCase()));
  return { known: here.concat(rest), code: run.code, dec: ccyMeta(run.code).dec, today: localToday() };
}
/** A way out of any screen that is waiting on you. */
function _scanClose() {
  return '<button type="button" class="ocx" aria-label="Close"' + act("closeSheet") + ">" + ico("x") + "</button>";
}
/** @param {string} html */
function _scanShow(html) {
  /* a scan on the screen is being read now: a photo taken from here is for it, not one to keep for later */
  _snapFor = "";
  $("dns-panel").innerHTML = html;
  const t = $("dns-title");
  if (t) {
    t.setAttribute("tabindex", "-1");
    t.focus({ preventScroll: true });
  }
}
/** @param {string} why */
function _scanFail(why) {
  _scanShow(
    '<span class="dngrab" aria-hidden="true"></span><div class="qctop"><div class="dnhead"><h2 id="dns-title">Couldn’t read that</h2><p>' + esc(why) + "</p></div>" + _scanClose() + "</div>" +
      '<div class="dnact"><button type="button" class="btn ghost"' + act("scanType") + ">Type it in</button>" +
      '<button type="button" class="btn"' + act("scanBack") + ">Try again</button></div>"
  );
}
function scanType() {
  const form = _scan && _scan.form;
  _sheetOnClose = _scanStop;
  closeSheet();
  if (!form) openQuickCup();
}
/** Add a visit, filled in: the shop's name if the box is empty, and a row for each cup. Nothing is saved until you do.
    @param {any} run @param {any[]} rows */
function _scanFill(run, rows) {
  const date = run.date || localToday(),
    code = run.code,
    dec = ccyMeta(code).dec,
    off = run.off,
    other = run.other;
  _scanPicTake(run);
  _sheetOnClose = _scanStop;
  closeSheet();
  _scanPicShow();
  if ($("f-wish") && $("f-wish").checked) {
    $("f-wish").checked = false;
    syncWishMode();
    syncMore(false);
  }
  document.querySelectorAll("#f-drinks .dr").forEach(function (r) {
    const name = /** @type {HTMLInputElement|null} */ (r.querySelector(".dn"));
    if (name && !name.value.trim()) r.remove();
  });
  let first = null;
  rows.forEach(function (x) {
    const amt = x.price != null ? x.price.toFixed(dec) : "";
    const row = addDrinkRow(x.n, amt, date, x.sweet, x.ice, x.size, "", false, x.milk, 1, amt && code !== "USD" ? { pc: code, pl: amt } : null);
    first = first || row;
  });
  if (first) {
    activateDrinkRow(first);
    first.scrollIntoView({ block: "start" });
  }
  toast(other ? "Filled in. This receipt is in " + other + ", so add the prices." : off ? "Filled in, but the prices don’t add up. Check them." : rows[0].n ? "Filled in from your receipt. Check it and save." : "Only a total on this one. Add your drink.");
}
function scanPicHide() {
  _scanPicFree();
}
/** @param {any} run @param {any} res what parseReceipt made of the text */
function _scanRoute(run, res) {
  /* a receipt finished later with no date printed on it was had the day it was photographed, not the day it is finished */
  run.date = res.date || (run.todo ? statDayKey(new Date(run.todo.at)) : null);
  run.other = res.other;
  if (res.kind === "unreadable") {
    if (_scanLinesOf(run).length) _scanLines(run, false);
    else _scanFail(run.pic ? "No drinks found in that part of the photo. Adjust the crop, or type it in." : "No drinks found in that text. Check that it all came across, or type it in.");
    return;
  }
  if (res.kind === "total_only") {
    const amount = res.total != null ? fmtLocal(res.total, run.code) : "";
    if (run.form) {
      _scanFill(run, [{ n: "", price: res.total, size: "", sweet: "", ice: "", milk: "" }]);
      return;
    }
    _scanCups(
      [{ n: "", isNew: false, price: res.total, size: "", sweet: "", ice: "", milk: "",
         notice: res.other ? "This screen is in " + res.other + " and shows no drinks. Pick yours and add the price."
           : "This screen only shows a total" + (amount ? ", " + amount : "") + ", with no drinks listed. Pick yours and check the price.",
         say: "The total on the screen. It may include tax, or more than one drink." }],
      0, res.date, res.other
    );
    return;
  }
  run.off = res.off;
  run.back = "";
  const doubt = run.doubt || [];
  /* where each drink is on the receipt, for the picture to be moved to (v140) */
  const rows = /** @type {{t: string, y0: number, y1: number}[]} */ (res.rows || []),
    where = itemLines(res.items, rows);
  run.items = res.items.map(function (x, i) {
    const unsure = _scanUnsure(x, doubt);
    /* A priced line that names no drink it knows is most likely your drink all the same, at a cafe: ticked (v140), and
       called new here. Not when the reader doubted the line, which is how a misread subtotal looks. */
    const guess = !!x.odd && x.price != null && !unsure;
    return Object.assign({ i: i, on: x.drink || guess, guess: guess, say: res.off ? "Read from the receipt, but its prices don’t add up. Check this one." : "", unsure: unsure, at: where[i] >= 0 ? { y0: rows[where[i]].y0, y1: rows[where[i]].y1 } : null }, x);
  });
  const placed = run.items.filter(/** @param {any} x */ x => x.at);
  run.band = placed.length ? { y0: Math.min(...placed.map(/** @param {any} x */ x => x.at.y0)), y1: Math.max(...placed.map(/** @param {any} x */ x => x.at.y1)) } : null;
  run.kept = false;
  _scanShow(_scanPickHTML(run));
  _scanAim($("dns-panel"), run.band);
  _scanKeptSync();
}
/** What a row knows, as tags: "oat", "16 oz", and then "had 3× here". @param {any} run @param {any} x a row */
function _scanTags(run, x) {
  const d = ((run.c && run.c.drinks) || []).find(y => (y.n || "").trim().toLowerCase() === x.n.trim().toLowerCase());
  const cups = d ? drinkOrders(d).reduce((t, o) => t + orderQty(o), 0) : 0;
  const note = x.odd && !x.guess ? "Not sure it’s a drink" : !x.drink && !x.guess ? "Not a drink" : cups ? "had " + cups + "× here" : run.c ? "new here" : "";
  return (
    orderOptsText(x).split(" · ").filter(Boolean).map(t => '<span class="scantag">' + esc(t) + "</span>").join("") +
    (note ? '<span class="scannote">' + esc(note) + "</span>" : "")
  );
}
/** "Log 2 cups", counting the ticked rows that have a name. @param {any} run */
function _scanGo(run) {
  const n = run.items.filter(x => x.on && x.n.trim()).length;
  return n ? "Log " + n + (n === 1 ? " cup" : " cups") : "";
}
/** @param {any} run */
function _scanPickHTML(run) {
  const go = _scanGo(run);
  const day = run.date || localToday();
  const money = ccyMeta(run.code);
  return (
    '<span class="dngrab" aria-hidden="true"></span><div class="qctop"><div class="dnhead"><h2 id="dns-title">' + (run.items.length === 1 ? "Is this yours?" : "Which ones were yours?") + "</h2><p>" +
    esc(run.c ? run.c.name : $("f-name").value.trim() || "Your receipt") + " · " + (day === localToday() ? "Today, " : "") + esc(_noteDay(day)) + "</p></div>" + _scanClose() + "</div>" +
    _scanThumb(run) +
    '<div class="scanlist">' +
    run.items
      .map(function (x) {
        return (
          '<div class="scanrow"><button type="button" class="scantick" aria-label="Log this drink" aria-pressed="' + x.on + '" data-i="' + x.i + '"' + act("scanTick", ["$data.i"]) + ">" +
          '<span class="scanbox" aria-hidden="true">' + (x.on ? "✓" : "") + "</span></button>" +
          '<span class="scantext"><input class="scanname" type="text" aria-label="Drink name" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="80" data-i="' + x.i + '" value="' + esc(x.n) + '"' +
          act("scanName", ["$data.i", "$value"], "input") + '><span class="scantags">' + _scanTags(run, x) + "</span>" +
          (x.printed ? "<small>Printed: " + esc(x.printed) + "</small>" : "") + (x.unsure ? '<small class="scanunsure">' + esc(x.unsure) + "</small>" : "") + "</span>" +
          /* the price is a box (v140): it could only be put right on the next screen before */
          '<label class="scanp"><span aria-hidden="true">' + esc(money.sym) + '</span><input class="scanprice" type="text" inputmode="decimal" autocomplete="off" aria-label="Price" maxlength="9" data-i="' + x.i + '" value="' +
          esc(x.price != null ? x.price.toFixed(money.dec) : "") + '"' + act("scanPrice", ["$data.i", "$value"], "input") + "></label></div>"
        );
      })
      .join("") +
    "</div>" +
    (_scanLinesOf(run).length ? '<button type="button" class="scanalt"' + act("scanPickLine") + ">My drink isn’t here</button>" : "") +
    '<p class="scanfoot">' + (run.other ? "This receipt is in " + esc(run.other) + ", so add each price yourself." : run.off ? "These prices don’t add up to the receipt’s subtotal, so one may be misread." : "Tax, tip and the total are left out.") + "</p>" +
    '<div class="scankept" id="scan-kept">' + _scanKeptHTML(run, 0) + "</div>" +
    '<div class="dnact"><button type="button" class="btn ghost"' + act("scanBack") + ">" + _scanBackWord(run) + "</button>" +
    '<button type="button" class="btn" id="scan-log"' + act("scanLog") + (go ? ">" + go : " disabled>Tick a drink") + "</button></div>"
  );
}
/** A price put right on the list. Empty is no price, for you to fill in on the sheet. @param {string} i @param {string} v */
function scanPrice(i, v) {
  if (!_scan) return;
  const x = _scan.items[+i];
  if (!x) return;
  /* a comma for the decimal point, as much of the world writes it */
  const s = String(v).trim();
  x.price = ccyNum(s.includes(".") ? s : s.replace(",", "."));
}

/* ---------- a reading kept for testing (v140) ----------
   Every fix to the reader came from a real photo the owner sent. This makes sending one a tap at the counter and another
   later: the photo as taken, and beside it what the app made of it (the box, the text, the drinks), are kept in a cache
   of their own on the phone, and shared from here when it suits. Nothing leaves the phone until it is shared.
   sw.js spares this cache when it clears the old ones on an update. */
const KEPT_CACHE = "cafemap-kept";
const KEPT_MOST = 12;
/** The readings kept, oldest first, each by the time it was kept. @returns {Promise<string[]>} */
async function _scanKept() {
  try {
    /* asking must not make it: an emptied store is gone, not empty */
    if (!(await caches.has(KEPT_CACHE))) return [];
    const keys = await (await caches.open(KEPT_CACHE)).keys();
    return [...new Set(keys.map(k => (/__kept\/(\d+)\./.exec(k.url) || [])[1]).filter(Boolean))].sort();
  } catch (e) {
    return [];
  }
}
/** The line under the list: the way to keep this reading, and what is kept already. @param {any} run @param {number} n kept so far */
function _scanKeptHTML(run, n) {
  return (
    (run.pic && !run.kept ? '<button type="button" class="scanalt" id="scan-keep"' + act("scanKeep") + ">Read it wrong? Keep this photo for testing</button>" : "") +
    (n
      ? '<p class="scankeptn"><span id="scan-keptn">' + n + " kept for testing</span>" +
        '<button type="button" class="scanalt" id="scan-keptshare"' + act("scanKeptShare") + ">Share</button>" +
        '<button type="button" class="scanalt" id="scan-keptclear"' + act("scanKeptClear") + ">Clear</button></p>"
      : "")
  );
}
/** Brings that line up to date, once the phone has said what is kept. */
async function _scanKeptSync() {
  const n = (await _scanKept()).length;
  const el = $("scan-kept");
  if (el && _scan) el.innerHTML = _scanKeptHTML(_scan, n);
}
async function scanKeep() {
  const run = _scan,
    pic = run && run.pic;
  if (!pic) return;
  try {
    if ((await _scanKept()).length >= KEPT_MOST) {
      toast("That’s " + KEPT_MOST + " kept. Share them, then clear them, to keep more.");
      return;
    }
    const id = Date.now();
    const tag = document.querySelector('script[src*="js/scan.js"]');
    const v = /[?&]v=(\d+)/.exec((tag && tag.getAttribute("src")) || "");
    const note = {
      kept: new Date(id).toISOString(),
      app: v ? "v" + v[1] : "",
      photo: pic.w + "x" + pic.h,
      box: pic.read === "all" ? "whole photo" : pic.quad,
      /* how the box was made true before it was read (v142): "levelled", "edges", or "as drawn" */
      made: run.how || "",
      read: run.text || "",
      unsure: run.doubt || [],
      drinks: run.items.map(/** @param {any} x */ x => ({ name: x.n, price: x.price, ticked: x.on, printed: x.printed })),
    };
    const c = await caches.open(KEPT_CACHE);
    await c.put("__kept/" + id + ".photo", new Response(pic.file, { headers: { "Content-Type": pic.file.type || "image/jpeg" } }));
    await c.put("__kept/" + id + ".txt", new Response(JSON.stringify(note, null, 1), { headers: { "Content-Type": "text/plain" } }));
    run.kept = true;
    toast("Kept on this phone");
  } catch (e) {
    warn("scan.js keep", e);
    toast("Couldn’t keep that photo");
  }
  _scanKeptSync();
}
/** Every reading kept, to the phone's share sheet: each photo and the note beside it. Where a browser will not share
    files, they are saved instead. They stay kept until cleared, since a share can be let go half way. */
async function scanKeptShare() {
  /** @type {File[]} */
  const files = [];
  try {
    const c = await caches.open(KEPT_CACHE);
    for (const id of await _scanKept()) {
      const p = await c.match("__kept/" + id + ".photo"),
        t = await c.match("__kept/" + id + ".txt");
      if (p) {
        const b = await p.blob();
        files.push(new File([b], "scan-" + id + "." + ((/image\/(\w+)/.exec(b.type) || [])[1] || "jpg").replace("jpeg", "jpg"), { type: b.type || "image/jpeg" }));
      }
      if (t) files.push(new File([await t.blob()], "scan-" + id + ".txt", { type: "text/plain" }));
    }
  } catch (e) {
    warn("scan.js kept", e);
  }
  if (!files.length) return;
  if (navigator.canShare && navigator.canShare({ files: files })) {
    try {
      await navigator.share({ files: files, title: "Scans kept for testing" });
    } catch (e) {
      if (!e || e.name !== "AbortError") toast("Couldn’t share them");
    }
    return;
  }
  files.forEach(function (f) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(f);
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });
}
async function scanKeptClear() {
  try {
    await caches.delete(KEPT_CACHE);
  } catch (e) {
    warn("scan.js kept", e);
  }
  if (_scan) _scan.kept = false;
  toast("Kept photos cleared");
  _scanKeptSync();
}

/* The ticks and the button, brought in line with the rows without drawing them again: a name being typed keeps its cursor */
function _scanPickSync() {
  if (!_scan) return;
  _scan.items.forEach(function (x) {
    const b = $("dns-panel").querySelector('.scantick[data-i="' + x.i + '"]');
    if (!b) return;
    b.setAttribute("aria-pressed", String(x.on));
    b.querySelector(".scanbox").textContent = x.on ? "✓" : "";
  });
  const btn = /** @type {HTMLButtonElement|null} */ ($("scan-log")),
    go = _scanGo(_scan);
  if (btn) {
    btn.disabled = !go;
    btn.textContent = go || "Tick a drink";
  }
}
/** @param {string} i */
function scanTick(i) {
  if (!_scan) return;
  const x = _scan.items[+i];
  if (!x) return;
  x.on = !x.on;
  _scanPickSync();
}
/** A name put right on the list. Naming a row is saying it is yours, so it ticks itself. @param {string} i @param {string} v */
function scanName(i, v) {
  if (!_scan) return;
  const x = _scan.items[+i];
  if (!x) return;
  x.n = String(v).slice(0, 80);
  if (x.n.trim()) x.on = true;
  _scanPickSync();
}
function scanLog() {
  if (!_scan) return;
  const ticked = _scan.items.filter(x => x.on && x.n.trim()).map(x => Object.assign({}, x, { n: x.n.trim() }));
  if (!ticked.length) return;
  if (_scan.form) _scanFill(_scan, ticked);
  else if (_scan.todo) _todoLogAll(_scan, ticked);
  else _scanCups(ticked, 0, _scan.date, _scan.other);
}
/** The quick cup, filled in with one row of the receipt; saving it brings up the next (form.js, qcSave).
    @param {any[]} rows @param {number} i @param {string|null} date @param {string} other a currency not the cafe's */
function _scanCups(rows, i, date, other) {
  /* the first cup takes the picture from the reading; the cups after it find it kept */
  _scanPicTake(_scan);
  _scanStop();
  if (!$("dnsheet").hidden) {
    _sheetOnClose = null;
    closeSheet();
  }
  const x = rows[i];
  const opts = /** @type {any} */ ({});
  ["size", "sweet", "ice", "milk"].forEach(function (k) {
    if (x[k]) opts[k] = x[k];
  });
  openSheet("", document.activeElement, function () {
    _qc = null;
    /* the last cup saved, or the sheet put away: the picture has done its work */
    _scanPicFree();
  });
  _qc = {
    n: x.n,
    same: true,
    rv: "",
    other: false,
    keepPrice: false,
    scan: {
      rows: rows,
      i: i,
      date: date,
      other: other,
      opts: opts,
      price: x.price,
      notice: x.notice || "Filled in from your receipt. Change anything.",
      say: other ? "The receipt is in " + other + ", so the price is yours to fill in." : x.say || (x.price != null ? "From the receipt, before tax and tip." : ""),
    },
  };
  /* the picture opens on this cup's line, and on the drinks together if its line was not found */
  if (_scanPic) _scanPic.at = x.at ? { y0: x.at.y0, y1: x.at.y1, mark: true } : _scanPic.band;
  _qcRedraw();
  /* each cup's sheet starts at its top: the list, and the cup before, leave the sheet where they were scrolled to */
  $("dns-panel").scrollTop = 0;
  _qcFocus();
}
/* What is waiting to be finished is looked for once the app has started (boot.js marks the page ready), and not after
   a fixed wait: on a slow load 1.2 seconds came before the rest of the app was there to draw it with. */
(function wait() {
  if (document.documentElement.dataset.ready === "1") _todoLoad();
  else setTimeout(wait, 300);
})();
