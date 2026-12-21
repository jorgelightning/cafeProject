"use strict";
/* form.js — Add/edit visit form.
   Loaded by index.html; script order matters (config first, boot last). */
/* ---------- form ---------- */
function checkExisting() {
  if (editId) return;
  /* A new branch starts out named like its sibling. Until it has a pin there is nothing to say it
     is the same place, so do not go and open the sibling instead. */
  if (branchSrc && !picked) return;
  const name = $("f-name").value.trim();
  if (!name) return;
  const ex = findSameCafe(name, $("f-area").value.trim(), picked ? picked.lat : null, picked ? picked.lng : null);
  if (ex) {
    openForm(ex.id);
    toast("Found " + ex.name + " — loaded your notes to edit");
  }
}
function fmtEdited(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(/** @type {any} */ (d))) return "";
  return (
    d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) +
    " · " +
    d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
  );
}
/* Brand detection fills the box only while the person has not decided it: once they type in it, or
   open a cafe that already has one, the detector leaves it alone. */
let branchSrc = null; /* the cafe a new branch is being added to; null otherwise */
let brandTouched = false;
let brandAuto = null; /* what the detector last put in the box */
let brandEdit = false; /* the brand box is showing, because Edit was tapped */
let brandUnlinked = ""; /* the brand just unlinked, so it can be linked again */
/* The brand box stays out of the way while there is a brand: a chip under the name says what the
   cafe is linked to. Edit or Unlink bring the box back (it lives under More). */
function syncBrandUI() {
  const f = $("f-brand"),
    host = $("f-link");
  if (!f || !host) return;
  const brand = f.value.trim(),
    fld = f.closest(".field");
  let html = "";
  if (branchSrc && brand && !brandEdit) {
    html = '<div class="branchbadge">\u{1F517} New branch of ' + esc(brand) + "</div>";
  } else if (brand && !brandEdit) {
    const n = brandMembers(brand, cafes).filter(x => x.id !== editId).length + 1;
    html =
      '<div class="linkchip">\u{1F517} ' +
      (n > 1 ? "Linked to " + esc(brand) + " (" + n + " spots)" : "Brand: " + esc(brand)) +
      '<button type="button"' + act("editBrand") + '>Edit</button><button type="button"' + act("unlinkBrand") + '>Unlink</button></div>';
  } else if (!brand && brandUnlinked) {
    html = '<button type="button" class="relink"' + act("relinkBrand") + '>Link to ' + esc(brandUnlinked) + "</button>";
  }
  host.innerHTML = html;
  host.hidden = !html;
  if (fld) fld.hidden = !!brand && !brandEdit;
}
function editBrand() {
  brandEdit = true;
  const m = $("f-more"),
    f = $("f-brand");
  if (m) m.open = true;
  syncBrandUI();
  if (f) f.focus();
}
function unlinkBrand() {
  const f = $("f-brand");
  if (!f) return;
  brandUnlinked = f.value.trim();
  f.value = "";
  brandTouched = true;
  brandAuto = null;
  brandEdit = false;
  syncBrandUI();
  syncMoreSum();
  renderUsuals();
}
function relinkBrand() {
  const f = $("f-brand");
  if (!f || !brandUnlinked) return;
  f.value = brandUnlinked;
  brandAuto = brandUnlinked;
  brandTouched = false;
  brandUnlinked = "";
  syncBrandUI();
  syncMoreSum();
  renderUsuals();
}
/* Scan on Add a visit waits for the cafe's name (v130): the owner's ask, and a scan then knows whose drinks it reads */
function syncFormScan() {
  const b = $("f-scan"),
    p = $("f-paste");
  if (b) b.hidden = !scanOn() || !$("f-name").value.trim();
  /* and so does Paste a receipt, under the drinks (v143) */
  if (p) p.hidden = !b || b.hidden;
}
function nameTyped() {
  autoBrand();
  syncFormScan();
}
function autoBrand() {
  const f = $("f-brand"),
    n = $("f-name");
  if (!f || !n || brandTouched) return;
  const cur = f.value.trim();
  if (cur && cur !== brandAuto) return;
  const r = inferBrand(n.value, cafes, editId, KNOWN_BRANDS);
  f.value = r ? r.brand : "";
  brandAuto = r ? r.brand : null;
  syncBrandUI();
  syncMoreSum();
  renderUsuals();
}
function fillBrands() {
  if (!isAdmin) return toast("Sign in to edit first");
  const plan = backfillBrands(true);
  if (!plan.length) {
    toast("Nothing to fill in ✓");
    return updateBrandBtn();
  }
  if (
    !confirm(
      "Set the brand on " +
        plan.length +
        " cafe" +
        (plan.length === 1 ? "" : "s") +
        " whose names show a chain?\n\nOnly empty brands are filled; none you set are changed."
    )
  )
    return;
  backfillBrands(false);
  renderList();
  updateBrandBtn();
  toast("Brands filled in for " + plan.length);
}
function updateBrandBtn() {
  const b = $("ab-brand");
  if (!b) return;
  const n = isAdmin ? backfillBrands(true).length : 0;
  b.style.display = n ? "" : "none";
  if (n) b.innerHTML = ico("tag") + " Fill in " + n + " brand" + (n === 1 ? "" : "s");
}
/** @param {string|{branchOf:string}} [id] a cafe id to edit, or {branchOf} to add another branch of that cafe's brand */
function openForm(id) {
  /* a receipt's picture from the last visit added is not this one's (scan.js, v140) */
  if (typeof _scanPicFree === "function") _scanPicFree();
  editId = typeof id === "string" ? id : null;
  const c = editId ? cafes.find(x => x.id === editId) : null;
  branchSrc = (id && typeof id === "object" && cafes.find(x => x.id === id.branchOf)) || null;
  formSyncBase = c ? syncBaseFor(c.id) : null;
  $("form-title").textContent = c ? "Edit visit" : branchSrc ? "Add a branch" : "Add a visit";
  $("f-name").value = c ? c.name : branchSrc ? brandBaseName(branchSrc.name) : "";
  $("f-area").value = c ? areaOf(c) : "";
  if ($("f-brand"))
    $("f-brand").value = c ? c.brand || "" : branchSrc ? branchSrc.brand || brandBaseName(branchSrc.name) : "";
  brandTouched = !!(c && (c.brand || "").trim()) || !!branchSrc;
  brandAuto = null;
  brandEdit = false;
  brandUnlinked = "";
  $("f-review").value = c ? c.review || "" : "";
  $("f-fav").checked = c ? !!c.fav : false;
  if ($("f-wish")) $("f-wish").checked = c ? !!c.wish : false;
  if ($("f-custom")) $("f-custom").checked = c ? !!c.custom : false;
  syncWishMode();
  formPhoto = c ? c.photo || null : null;
  formRating = c ? c.rating || 0 : 0;
  formTags = c ? (c.tags || []).slice() : [];
  formKind = c ? c.kind || "" : "";
  formCC = c ? c.cc || "" : branchSrc ? branchSrc.cc || "" : "";
  formCcy = c ? c.ccy || "" : branchSrc ? branchSrc.ccy || "" : "";
  formPid = c ? c.pid || "" : "";
  formStreet = "";
  picked = c && latOf(c) != null ? { lat: latOf(c), lng: lngOf(c) } : null;
  renderRate();
  renderTags();
  renderKind(c);
  renderDrinkRows(c ? c.drinks : null);
  syncFormScan();
  syncBrandUI();
  renderUsuals();
  syncCafeDetails(false); /* Adding a cafe from the Want tab is almost always saving a place to try, and the
    wishlist tick now lives under More — so tick it and open More, where it shows. */
  if (!c && listTab === "want" && $("f-wish")) {
    $("f-wish").checked = true;
    syncWishMode();
  }
  syncMore(!!($("f-wish") && $("f-wish").checked));
  syncWhere();
  _formSnap = formSnapshot();
  show("form");
  setTimeout(initFormMap, 90);
  if (branchSrc)
    setTimeout(() => {
      const n = $("f-name");
      if (n) {
        n.focus();
        n.select();
      }
    }, 120);
}
/* Unsaved-changes guard: snapshot the form on open, compare on any exit path (close button, back button, tab/nav via show(), page unload). Saving clears the snapshot so it never prompts. Pin coords are normalized to 5 decimals because setPicked rounds them. */
let _formSnap = null,
  formSyncBase = null;
function formSnapshot() {
  const rows = [...document.querySelectorAll("#f-drinks .dr")]
    .map(r => {
      const g = cl => {
        const el = r.querySelector(cl);
        return el ? el.value : "";
      };
      const gs = cl => {
        const el = r.querySelector(cl);
        return el ? el.value + ":" + ((el.dataset && el.dataset.set) || "") : "";
      };
      return [
        g(".dn"),
        g(".dp"),
        g(".dd"),
        g(".dqt"),
        gs(".dsz"),
        gs(".dsw"),
        gs(".dic"),
        g(".dmk"),
        g(".dre"),
        g(".dpc"),
        g(".dnt"),
        g(".dtg"),
      ].join("|");
    })
    .filter(s => s.split("|")[0].trim())
    .sort();
  return JSON.stringify([
    formPid,
    $("f-name").value,
    $("f-area").value,
    $("f-brand") ? $("f-brand").value : "",
    $("f-review").value,
    $("f-fav").checked,
    $("f-wish") ? $("f-wish").checked : false,
    $("f-custom") ? $("f-custom").checked : false,
    formPhoto,
    formRating,
    formTags,
    formKind,
    picked ? [+(+picked.lat).toFixed(5), +(+picked.lng).toFixed(5)] : null,
    rows,
  ]);
}
function formDirty() {
  return _formSnap !== null && app.dataset.view === "form" && formSnapshot() !== _formSnap;
}
/* Straight from a cafe page into a dated, expanded, focused drink row. The snapshot is
   retaken after the row is appended, so backing out of an untouched row does not prompt. */
/* "+ Add another drink" on the form: a blank cup dated today (was addDrinkRow('','',localToday()) inline) */
function addBlankDrinkRow() {
  addDrinkRow("", "", localToday());
}
function logDrinkHere() {
  if (!curId) return;
  openForm(curId); /* logging a drink IS the visit, so it takes the cafe off the wishlist — and without
    this the drinks field focused just below is still hidden. */
  if ($("f-wish") && $("f-wish").checked) {
    $("f-wish").checked = false;
    syncWishMode();
    syncMore(false);
  }
  setTimeout(function () {
    const row = addDrinkRow("", "", localToday());
    activateDrinkRow(row);
    const n = /** @type {HTMLElement|null} */ (row.querySelector(".dn"));
    if (n) n.focus({ preventScroll: true });
    row.scrollIntoView({ block: "start" });
    _formSnap = formSnapshot();
  }, 140);
}
function closeForm() {
  if (formDirty() && !confirm("Discard unsaved changes to this visit?")) return;
  _formSnap = null;
  if (typeof _scanPicFree === "function") _scanPicFree();
  if (editId) show("detail");
  else if (listTab === "want") show("wish");
  else if (favOnly) show("list", true);
  else show(lastMain);
}
/** A place picked from either dropdown, in the old Places shape. @param {any} p */
function formPlacePicked(p) {
  /* Picking a different place is a relocation, so the area has to follow it. Keeping the
    old one left the cafe reading as its previous neighbourhood, and left the photo query
    (name + area) unchanged, so the wrong photo came straight back. */
  const _wasAt = picked ? { lat: picked.lat, lng: picked.lng } : null;
  let _moved = false;
  if (p.geometry && p.geometry.location) {
    const loc = p.geometry.location;
    setPicked(loc.lat(), loc.lng());
    if (fgmap) {
      fgmap.setCenter(loc);
      fgmap.setZoom(16);
    }
    _moved = !_wasAt || Math.abs(_wasAt.lat - picked.lat) > 0.0004 || Math.abs(_wasAt.lng - picked.lng) > 0.0004;
  }
  if (p.name) $("f-name").value = p.name;
  syncFormScan();
  /* The one piece of the answer that is not a guess. Every Places record has a unique id,
    and this response already contains it — the app used to throw it away and then go
    looking for the place again by name, which is how a cafe ends up wearing another
    cafe's photo. Keep it and the photo lookup stops searching entirely. */
  if (p.place_id) formPid = String(p.place_id);
  /* address_components was already being requested and already being walked for the area;
   the country component rides along on the same response. It is the authoritative answer
   to "which money is this", which no lat/lng rectangle can be. */
  if (p.address_components) {
    const co = p.address_components.find(x => x.types.includes("country"));
    if (co && co.short_name) {
      formCC = co.short_name.toUpperCase();
      refreshRowCcy();
    }
    if (!$("f-area").value || _moved) {
      const nb = p.address_components.find(
        x => x.types.includes("neighborhood") || x.types.includes("sublocality") || x.types.includes("locality")
      );
      if (nb) $("f-area").value = nb.long_name;
    }
    /* the street, for the where line only: "Union Square" alone hid that this Andytown was six miles away */
    const rt = p.address_components.find(x => x.types.includes("route"));
    formStreet = rt ? rt.short_name || rt.long_name || "" : "";
  }
  syncWhere();
  autoBrand();
  checkExisting();
}
/* ---------- nearest branch first ----------
   Day run, 27 Oct: at the Lawton St Andytown, the first suggestion was the Kearny St one, six miles away; the
   search was never told where you were. This list asks Google with your location as the origin and as a
   preference (never a fence: a cafe in another city still comes up by name), keeps Google's order between
   different names, and puts branches of one name nearest first, each with its distance. A pick is fetched once
   and handed to formPlacePicked in the shape the old dropdown gave. */
let _ns = /** @type {{tok:any, list:any[], t:number, seq:number}|null} */ (null);
const NEAR_BIAS_M = 20000;
function nearSearchInit() {
  const inp = /** @type {HTMLInputElement} */ ($("f-name"));
  if (!inp || inp.dataset.near) return;
  inp.dataset.near = "1";
  inp.setAttribute("autocomplete", "off");
  inp.setAttribute("aria-autocomplete", "list");
  inp.setAttribute("aria-controls", "f-sugg");
  const box = document.createElement("div");
  box.id = "f-sugg";
  box.className = "fsugg";
  box.setAttribute("role", "listbox");
  box.setAttribute("aria-label", "Places");
  box.hidden = true;
  inp.after(box);
  _ns = { tok: null, list: [], t: 0, seq: 0 };
  inp.addEventListener("input", function () {
    clearTimeout(_ns.t);
    _ns.t = setTimeout(nearSearchRun, 250);
  });
  inp.addEventListener("keydown", function (e) {
    const first = /** @type {HTMLElement|null} */ (box.querySelector(".fsg"));
    if (e.key === "ArrowDown" && first && !box.hidden) {
      e.preventDefault();
      first.focus();
    } else if (e.key === "Escape") nearSearchClose();
  });
  box.addEventListener("keydown", function (e) {
    const opts = /** @type {HTMLElement[]} */ ([...box.querySelectorAll(".fsg")]);
    const i = opts.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    if (e.key === "ArrowDown" && i < opts.length - 1) opts[i + 1].focus();
    else if (e.key === "ArrowUp") (i > 0 ? opts[i - 1] : inp).focus();
    else if (e.key === "Escape") {
      nearSearchClose();
      inp.focus();
    } else return;
    e.preventDefault();
  });
  document.addEventListener("pointerdown", function (e) {
    const t = /** @type {Node} */ (e.target);
    if (!box.hidden && t !== inp && !box.contains(t)) nearSearchClose();
  });
}
function nearSearchClose() {
  const box = $("f-sugg");
  if (box) {
    box.hidden = true;
    box.innerHTML = "";
  }
  if ($("f-name")) $("f-name").setAttribute("aria-expanded", "false");
}
async function nearSearchRun() {
  const inp = /** @type {HTMLInputElement} */ ($("f-name"));
  const q = (inp.value || "").trim();
  if (!_ns || q.length < 2 || document.activeElement !== inp) {
    nearSearchClose();
    return;
  }
  const P = google.maps.places;
  if (!_ns.tok) _ns.tok = new P.AutocompleteSessionToken();
  const seq = ++_ns.seq;
  /** @type {any} */
  const req = { input: q, sessionToken: _ns.tok };
  const here = typeof userLoc !== "undefined" && userLoc ? userLoc : null;
  if (here) {
    req.origin = here;
    req.locationBias = { center: here, radius: NEAR_BIAS_M };
  }
  let res;
  try {
    res = await P.AutocompleteSuggestion.fetchAutocompleteSuggestions(req);
  } catch (e) {
    warn("form.js place search", e);
    return;
  }
  if (seq !== _ns.seq) return; /* a newer keystroke has its own answer coming */
  const preds = ((res && res.suggestions) || []).map(s => s.placePrediction).filter(Boolean);
  _ns.list = nearSort(preds);
  nearSearchPaint();
}
/** Google's order between names, nearest first within one name. @param {any[]} preds */
function nearSort(preds) {
  const nameOf = p =>
    String((p.mainText && p.mainText.text) || (p.text && p.text.text) || "")
      .trim()
      .toLowerCase();
  const firstAt = {};
  preds.forEach((p, i) => {
    const k = nameOf(p);
    if (!(k in firstAt)) firstAt[k] = i;
  });
  const far = p => (p.distanceMeters == null ? Infinity : p.distanceMeters);
  return preds
    .map((p, i) => ({ p, i }))
    .sort((a, b) => firstAt[nameOf(a.p)] - firstAt[nameOf(b.p)] || far(a.p) - far(b.p) || a.i - b.i)
    .map(x => x.p);
}
function nearSearchPaint() {
  const box = $("f-sugg");
  if (!box || !_ns) return;
  if (!_ns.list.length) {
    nearSearchClose();
    return;
  }
  box.innerHTML =
    _ns.list
      .map(function (p, i) {
        const main = (p.mainText && p.mainText.text) || (p.text && p.text.text) || "";
        const sub = (p.secondaryText && p.secondaryText.text) || "";
        const d = p.distanceMeters == null ? "" : fmtDist(p.distanceMeters / 1000);
        return (
          '<button type="button" class="fsg" role="option" id="fsg-' +
          i +
          '"' +
          act("nearSearchPick", [i]) +
          ">" +
          ico("pin") +
          "<b>" +
          esc(main) +
          "</b>" +
          (d ? '<span class="d">' + esc(d) + "</span>" : "") +
          (sub ? "<small>" + esc(sub) + "</small>" : "") +
          "</button>"
        );
      })
      .join("") + '<span class="fsg-by">Powered by Google</span>';
  box.hidden = false;
  $("f-name").setAttribute("aria-expanded", "true");
}
/** @param {number} i */
async function nearSearchPick(i) {
  const p = _ns && _ns.list[i];
  if (!p) return;
  nearSearchClose();
  $("f-name").focus();
  try {
    const pl = p.toPlace();
    await pl.fetchFields({ fields: ["displayName", "location", "addressComponents", "id"] });
    _ns.tok = null; /* a pick ends the session; the next search starts another */
    formPlacePicked({
      name: pl.displayName || "",
      place_id: pl.id || p.placeId || "",
      geometry: pl.location ? { location: pl.location } : null,
      address_components: (pl.addressComponents || []).map(a => ({
        types: a.types || [],
        long_name: a.longText,
        short_name: a.shortText,
      })),
    });
  } catch (e) {
    warn("form.js place pick", e);
    toast("Couldn't load that place. Try again, or drop a pin.");
  }
}
function initFormMap() {
  if (!gReady) return;
  const start = picked ? { lat: picked.lat, lng: picked.lng } : { lat: DEFAULT_CENTER[0], lng: DEFAULT_CENTER[1] };
  if (!fgmap) {
    fgmap = new google.maps.Map($("form-map"), {
      center: start,
      zoom: 13,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
      clickableIcons: false,
      gestureHandling: "greedy",
    });
    fgmap.addListener("click", e => {
      formPid = "";
      formStreet = "";
      setPicked(e.latLng.lat(), e.latLng.lng());
    });
    try {
      /* Nearest first when Google's suggestion service is there (nearSearchInit); the plain dropdown otherwise. */
      const P = google.maps.places;
      if (P.AutocompleteSuggestion && P.AutocompleteSessionToken) nearSearchInit();
      else {
        const ac = new P.Autocomplete($("f-name"), {
          fields: ["name", "geometry", "address_components", "place_id"],
        });
        ac.addListener("place_changed", () => formPlacePicked(ac.getPlace()));
      }
    } catch (e) {
      warn("form.js", e);
    }
    try {
      const ac2 = new google.maps.places.Autocomplete($("f-area"), {
        fields: ["geometry", "name"],
        types: ["geocode"],
      });
      ac2.addListener("place_changed", () => {
        const p = ac2.getPlace();
        if (p.geometry && p.geometry.location) {
          const loc = p.geometry.location;
          fgmap.setCenter(loc);
          fgmap.setZoom(15);
          if (!picked) setPicked(loc.lat(), loc.lng());
        }
        if (p.name) $("f-area").value = p.name;
        syncWhere();
      });
    } catch (e) {
      warn("form.js", e);
    }
  }
  google.maps.event.trigger(fgmap, "resize");
  fgmap.setCenter(start);
  if (picked) setPicked(picked.lat, picked.lng);
  else if (fgmarker) {
    fgmarker.setMap(null);
    fgmarker = null;
    $("f-coords").textContent = "";
    syncWhere();
  }
}
function setPicked(lat, lng) {
  picked = { lat: +lat.toFixed(5), lng: +lng.toFixed(5) };
  if (fgmarker) fgmarker.setMap(null);
  fgmarker = new google.maps.Marker({ position: { lat: picked.lat, lng: picked.lng }, map: fgmap });
  $("f-coords").textContent = picked.lat + ", " + picked.lng;
  syncWhere();
}
function formLocate() {
  if (!navigator.geolocation) {
    toast("Location not available");
    return;
  }
  navigator.geolocation.getCurrentPosition(
    p => {
      formPid = "";
      formStreet = "";
      if (fgmap) {
        fgmap.setCenter({ lat: p.coords.latitude, lng: p.coords.longitude });
        fgmap.setZoom(15);
      }
      setPicked(p.coords.latitude, p.coords.longitude);
    },
    () => toast("Couldn't get location")
  );
}
/* No drink-photo box: the owner never used the paste-a-link field (27 Sep). A photo already on a
   cafe is kept — formPhoto still carries c.photo through the form untouched — and it still
   wins over the Google one on the card; there is just no field to add a new one. */
/* Re-tapping the lit one clears it, which is the only way back to "no opinion yet" now that
   there is no empty run of stars to tap the start of. */
function renderRate() {
  const host = $("f-rate");
  if (!host) return;
  const cur = bucketOf({ rating: formRating });
  host.innerHTML = BUCKETS.map(function (b) {
    const on = cur === b[0];
    return (
      '<button type="button" class="bkt' +
      (on ? " on" : "") +
      '" aria-pressed="' +
      (on ? "true" : "false") +
      '"' +
      act("setBucket", [b[0]]) +
      '><i style="background:' +
      BUCKET_HEX[b[0]] +
      '"></i>' +
      b[2] +
      "</button>"
    );
  }).join("");
}
function setBucket(k) {
  formRating = bucketOf({ rating: formRating }) === k ? 0 : bucketRating(k);
  renderRate();
}
function renderTags() {
  $("f-tags").innerHTML = ALL_TAGS.map(
    t =>
      '<span class="chip ' +
      (formTags.includes(t) ? "on" : "") +
      '" role="button" tabindex="0"' +
      act("toggleTag", [t]) +
      ">" +
      t +
      "</span>"
  ).join("");
}
function toggleTag(t) {
  formTags.includes(t) ? (formTags = formTags.filter(x => x !== t)) : formTags.push(t);
  renderTags();
  syncMoreSum();
}
/* What kind of place it is: comparisons stay inside one kind, and Go lists by kind, so a wrong guess puts a cafe in
   the wrong questions. Nothing chosen means guessed from what you order; tapping the chosen one again goes back to
   the guess. @param {Cafe|null} [c] the cafe being edited, for the guess */
function renderKind(c) {
  const host = $("f-kind");
  if (!host) return;
  if (c !== undefined) host.dataset.guess = c ? guessedKind(c) : "";
  host.innerHTML = KIND_KEYS.map(
    k => '<span class="chip' + (formKind === k ? " on" : "") + '" role="button" tabindex="0" aria-pressed="' + (formKind === k) + '"' + act("toggleKind", [k]) + ">" + KIND_WORD[k] + "</span>"
  ).join("");
  const hint = $("f-kind-hint"),
    g = host.dataset.guess;
  if (hint)
    hint.textContent = formKind
      ? "Set by you. Tap it again to go back to the guess" + (g ? " (" + kindAs(g) + ")." : ".")
      : g
        ? "Guessed from what you order: " + kindAs(g) + "."
        : "Guessed from what you order until you choose.";
}
/** @param {string} k */
function toggleKind(k) {
  formKind = formKind === k ? "" : k;
  renderKind();
  syncMoreSum();
}
function drinkGroupPriceText(d) {
  const r = drinkPriceRange(d);
  if (!r) return "No price";
  const f = function (n) {
    return r.code === "USD" ? fmtPrice(n) : fmtLocal(n, r.code);
  };
  return Math.abs(r.max - r.min) < 0.0001 ? f(r.max) : f(r.min) + "–" + f(r.max);
}
function toggleDrinkGroup(btn) {
  const g = btn.closest(".drgroup");
  if (!g) return;
  const open = g.classList.toggle("open");
  btn.setAttribute("aria-expanded", open ? "true" : "false");
  const ch = btn.querySelector(".drgchev");
  if (ch) ch.textContent = open ? "▾" : "▸";
}
function syncDrinkGroupName(inp) {
  const g = inp.closest(".drgroup");
  if (!g) return;
  const n = inp.value.trim();
  g.dataset.name = n;
  g.querySelectorAll(".dn").forEach(function (x) {
    x.value = n;
  });
  const b = g.querySelector(".drgmain b");
  if (b) b.textContent = n || "Drink";
  const add = g.querySelector(".drgadd");
  if (add) add.textContent = "＋ Add another " + (n || "order");
}
function addOrderToGroup(btn) {
  const g = btn.closest(".drgroup"),
    body = g && g.querySelector(".drgorders");
  if (!g || !body) return;
  const src = body.querySelector(".dr"),
    val = function (sel) {
      const e = src && src.querySelector(sel);
      return e ? e.value : "";
    };
  const set = function (sel) {
    const e = src && src.querySelector(sel);
    return e && e.dataset && e.dataset.set === "1" ? e.value : "";
  };
  const pc = val(".dpc") || ccyFor({ cc: formCC, ccy: formCcy });
  const ice = src && src.querySelector(".dic"),
    iceVal = ice && ice.dataset.set === "1" ? ice.dataset.labels.split("|")[ice.value] : "";
  const row = addDrinkRow(
    g.dataset.name,
    "",
    localToday(),
    set(".dsw"),
    iceVal,
    set(".dsz"),
    "",
    false,
    val(".dmk"),
    1,
    { pc: pc },
    body,
    true
  );
  g.classList.add("open");
  const h = g.querySelector(".drghead");
  if (h) {
    h.setAttribute("aria-expanded", "true");
    const ch = h.querySelector(".drgchev");
    if (ch) ch.textContent = "▾";
  }
  activateDrinkRow(row);
  const p = /** @type {HTMLInputElement|null} */ (row.querySelector(".dp"));
  if (p) {
    try {
      p.focus({ preventScroll: true });
    } catch (e) {
      p.focus();
    }
  }
  row.scrollIntoView({ block: "center" });
}
/* One compact group per drink, then one independently editable row per purchase. This is
   what prevents a price typed for September from rewriting the same drink bought in June. */
/* ---------- your usuals ----------
   Three taps' worth of shortcut at the top of the drinks section. The drink you order most
   is the one you should never have to spell, and the options you always pick are the ones
   you should never have to set again — "Hojicha latte" has been typed out by hand at more
   than twenty cafes, and four of those came out misspelled into their own separate record.

   Scoped to your whole history rather than this cafe deliberately: at a cafe you have logged
   before, the drink already has a group with its own "＋ Add another" button, so this is for
   the case that has no shortcut at all — a cafe you have never been to. */
let _formIx = null;
/* The form ran to 2,273px on an 844px screen, and on a revisit none of the top half changes —
   the pin, the area, the brand, the photo and the tags are facts about the cafe, not about
   today's cup. They fold into one disclosure that opens for a cafe you are adding and stays
   shut for one you are editing, so a revisit starts at the drink.

   The map inside it is the catch: Google sizes it on creation, and a map created inside a
   closed <details> has no size to measure. Opening it re-triggers the resize and re-centres. */
/* The form is laid out in the order you know things at the counter: the cafe, what you had,
   how it was, a line. Where it is folds into one line (#f-details) that says what Google
   filled in, and everything else a visit can carry folds under More (#f-more). Both used to
   sit open between the name and the drink, 1,180px above it on a phone. */
function syncCafeDetails(open) {
  const d = $("f-details");
  if (!d) return;
  d.open = !!open;
  if (d.dataset.wired) return;
  d.dataset.wired = "1";
  d.addEventListener("toggle", function () {
    syncWhere();
    if (!d.open) return;
    setTimeout(function () {
      try {
        mapResize();
      } catch (e) {
        warn("form.js", e);
      }
      if (fgmap && picked) fgmap.setCenter({ lat: picked.lat, lng: picked.lng });
    }, 60);
  });
}
/* The place line reads as a sentence about what is already known, so a Google pick is one
   glance rather than a map to check; with nothing known it says so and opens onto the pin. */
function syncWhere() {
  const d = $("f-details"),
    t = $("f-where-text"),
    a = $("f-where-act");
  if (!t) return;
  const area = ($("f-area").value || "").trim();
  /* "Lawton St · Outer Sunset": with the street, a branch six miles off shows before you save (day run) */
  const where = (formPid && formStreet ? formStreet + " · " : "") + (area || "Pinned");
  if (picked) t.innerHTML = "<b>" + esc(where) + "</b> · " + (formPid ? "from Google" : "pinned by you");
  else t.innerHTML = area ? "<b>" + esc(area) + "</b> · no pin yet" : "No location yet";
  if (d) d.classList.toggle("located", !!picked);
  if (a) a.textContent = d && d.open ? "Done" : picked ? "Change" : "Add pin";
  formGhosts(); /* a guess "near here" follows the place */
}
function syncMore(open) {
  const m = $("f-more");
  if (!m) return;
  m.open = !!open;
  if (!m.dataset.wired) {
    m.dataset.wired = "1";
    m.addEventListener("toggle", function () {
      const ch = m.querySelector(".cdchev");
      if (ch) ch.textContent = m.open ? "\u25be" : "\u25b8";
    });
    m.addEventListener("input", syncMoreSum);
    const fb = $("f-brand");
    if (fb) {
      fb.addEventListener("input", () => {
        brandTouched = true;
        brandEdit = true; /* typing keeps the box in front of you until you leave it */
        brandUnlinked = "";
        renderUsuals();
      });
      fb.addEventListener("blur", () => {
        brandEdit = false;
        syncBrandUI();
      });
    }
    m.addEventListener("change", syncMoreSum);
  }
  const ch = m.querySelector(".cdchev");
  if (ch) ch.textContent = m.open ? "\u25be" : "\u25b8";
  syncMoreSum();
}
/* Shut, More still says what it holds, so a favourite or a wishlist tick is never out of sight. */
function syncMoreSum() {
  const el = $("f-more-sum");
  if (!el) return;
  const ck = id => !!($(id) && $(id).checked);
  const wish = ck("f-wish"),
    set = [];
  if (wish) set.push("Want to try");
  if (ck("f-custom")) set.push("Private");
  if (!wish && ck("f-fav")) set.push("Favourite");
  const br = $("f-brand") ? $("f-brand").value.trim() : "";
  if (br) set.push(br);
  if (formKind) set.push(KIND_WORD[formKind]);
  if (!wish && formTags.length) set.push(formTags.length + (formTags.length === 1 ? " tag" : " tags"));
  el.textContent = set.length ? set.join(" · ") : "kind, tags, brand, favourite, wishlist, private";
  el.classList.toggle("set", set.length > 0);
}
function renderUsuals() {
  const host = $("f-usuals");
  if (!host) return;
  /* A chain's orders first — even one is enough, a menu is small — then your usuals everywhere. */
  const brand = $("f-brand") ? $("f-brand").value.trim() : "";
  const mine = brand ? brandMembers(brand, cafes) : [];
  const all = drinkIndex();
  const sib = mine.length ? drinkIndex(mine) : {};
  _formIx = Object.assign({}, all, sib);
  const top = topUsuals(sib, 3, 1);
  const have = {};
  top.forEach(e => (have[e.key] = 1));
  topUsuals(all, 3).forEach(e => {
    if (top.length < 3 && !have[e.key]) top.push(e);
  });
  if (!top.length) {
    host.hidden = true;
    host.innerHTML = "";
    return;
  }
  host.hidden = false;
  host.innerHTML =
    /* "Log again" only where you have been: another branch of this brand. Otherwise these are your drinks from
       everywhere, and "again" read as if you had been to a cafe you had never logged (day run). */
    '<span class="usuallbl">' +
    (Object.keys(sib).length ? "Log again \u00b7 " + esc(brand) : "Your usuals") +
    "</span>" +
    top
      .map(function (e) {
        const spec = usualSpec(e);
        const bits = USUAL_FIELDS.map(function (f) {
          return spec[f];
        })
          .filter(Boolean)
          .join(" · ");
        return (
          '<button type="button" class="uchip"' + act("logUsual", ["$el"]) + ' data-key="' +
          esc(e.key) +
          '"' +
          ' title="' +
          esc(e.n + (bits ? " — " + bits : "")) +
          '">' +
          esc(e.n) +
          '<span class="ucount">' +
          e.count +
          "</span></button>"
        );
      })
      .join("");
}
/* One tap has to produce a finished order, not a head start: the name spelled the way you
   spell it, the options you usually pick, dated today. Price is the one thing that genuinely
   differs per cafe, so that is where the cursor lands. */
function logUsual(btn) {
  const e = (_formIx || drinkIndex())[btn.dataset.key];
  if (!e) return;
  const spec = usualSpec(e);
  const row = addDrinkRow(e.n, "", localToday(), spec.sweet, spec.ice, spec.size, "", false, spec.milk, 1, null);
  if (!row) return;
  activateDrinkRow(row);
  const p = /** @type {HTMLInputElement|null} */ (row.querySelector(".dp"));
  if (p) {
    try {
      p.focus({ preventScroll: true });
    } catch (_) {
      p.focus();
    }
  }
  row.scrollIntoView({ block: "start" });
  const bits = USUAL_FIELDS.map(function (f) {
    return spec[f];
  })
    .filter(Boolean)
    .join(" · ");
  toast("Added " + e.n + (bits ? " — " + bits : "") + " ✓");
}
function renderDrinkRows(drinks) {
  const host = $("f-drinks");
  host.innerHTML = "";
  /* The first drink of a first visit is a name and a price; size, sweetness, ice and milk
     are one tap further, so they no longer stand 940px tall between you and "How was it?". */
  if (!drinks || !drinks.length) {
    const r = addDrinkRow("", "", localToday());
    r.classList.add("quick");
    r.insertAdjacentHTML(
      "beforeend",
      '<button type="button" class="drmore"' + act("expandDrinkRow", ["$el"]) + '>Today · size, sweetness, ice, milk<span aria-hidden="true"> ▸</span></button>'
    );
    return;
  }
  drinks
    .slice()
    .sort(function (a, b) {
      const ad = (latestDrinkOrder(a) || {}).date || "",
        bd = (latestDrinkOrder(b) || {}).date || "";
      return bd.localeCompare(ad);
    })
    .forEach(function (d) {
      const orders = drinkOrders(d).sort(function (a, b) {
        return (b.date || "").localeCompare(a.date || "");
      });
      const qty = orders.reduce(function (t, o) {
          return t + orderQty(o);
        }, 0),
        latest = latestDrinkOrder(d) || {};
      const g = document.createElement("div");
      g.className = "drgroup";
      g.dataset.name = d.n || "";
      g.innerHTML =
        '<button type="button" class="drghead" aria-expanded="false"' + act("toggleDrinkGroup", ["$el"]) + '>' +
        '<span class="drgchev">▸</span><span class="drgmain"><b>' +
        esc(d.n || "Drink") +
        "</b><small>" +
        qty +
        " order" +
        (qty === 1 ? "" : "s") +
        " · latest " +
        esc(latest.date ? fmtDate(latest.date) : "undated") +
        "</small></span>" +
        '<span class="drgprice">' +
        esc(drinkGroupPriceText(d)) +
        '</span></button><div class="drgbody"><label class="drgname">Drink name<input type="text" value="' +
        esc(d.n || "") +
        '"' + act("syncDrinkGroupName", ["$el"], "input") + '></label><div class="drgorders"></div></div>' +
        '<button type="button" class="drgadd"' + act("addOrderToGroup", ["$el"]) + '>＋ Add another ' +
        esc(d.n || "order") +
        "</button>";
      host.appendChild(g);
      const body = g.querySelector(".drgorders");
      orders.forEach(function (o) {
        addDrinkRow(
          d.n,
          o.p,
          o.date,
          o.sweet,
          o.ice,
          o.size,
          o.reorder,
          false,
          o.milk,
          orderQty(o),
          { pl: o.pl, pc: o.pc, pr: o.pr, pd: o.pd, id: o.id, note: o.note, tags: o.tags },
          body,
          true
        );
      });
      arrangeOrderHistory(body);
    });
}
/* The currency control doubles as the row's storage for .pc — it is a real <select>, so it
   round-trips through the form the way .dmk and .dre already do rather than needing the
   keep{} rescue that saveForm() uses for Elo. Hidden when the cafe is a resolved USD one,
   but still in the DOM so saveForm() always finds a value; shown when the cafe's money is
   not dollars, when this drink already carries a currency, or when we never resolved a
   country at all (custom cafes) — which is exactly where the escape hatch is needed. */
function ccyOptions(sel) {
  sel = (sel || "USD").toUpperCase();
  const seen = {},
    out = [];
  const push = function (code) {
    if (!code || seen[code]) return;
    seen[code] = 1;
    out.push(code);
  };
  push(sel);
  push("USD");
  push(ccyFor({ cc: formCC, ccy: formCcy }));
  Object.keys(CCY_META).forEach(push);
  return out;
}
function ccyOptionsHTML(sel) {
  sel = (sel || "USD").toUpperCase();
  return ccyOptions(sel)
    .map(function (code) {
      const m = ccyMeta(code);
      return (
        '<option value="' +
        esc(code) +
        '"' +
        (code === sel ? " selected" : "") +
        ">" +
        esc((m.sym || "").trim() || code) +
        " " +
        esc(code) +
        "</option>"
      );
    })
    .join("");
}
function ccySelectHTML(sel, hidden) {
  return (
    '<select class="dpc"' +
    (hidden ? " hidden" : "") +
    '' + act("syncCcy", ["$el"], "change") + ' aria-label="Currency">' +
    ccyOptionsHTML(sel) +
    "</select>"
  );
}
function rowPriceLabel(amt, pc) {
  pc = (pc || "USD").toUpperCase();
  return pc === "USD" ? fmtPrice(amt) : fmtLocal(amt, pc);
}
function convHintHTML(amt, pc, rate, date, visit) {
  pc = (pc || "USD").toUpperCase();
  if (pc === "USD") return "";
  if (ccyNum(amt) == null) return "";
  const usd = toUSD(amt, pc, rate);
  if (usd == null) return '<span class="needs">No rate for ' + esc(pc) + " — saves without a dollar figure</span>";
  const r = typeof rate === "number" && rate > 0 ? rate : fxRate(pc, visit);
  let h =
    '<span class="usd">≈ $' +
    usd.toFixed(2) +
    '</span><span class="fxrate">' +
    esc((ccyMeta(pc).sym || "") + String(r)) +
    " = $1" +
    (date ? " · " + esc(fmtDate(date)) : "") +
    "</span>";
  /* Typing up a trip months later is the normal case, so say plainly when the number is
     today's rate standing in for the day you actually paid. */
  if (visit && date && daysBetween(visit, date) > 45)
    h += '<span class="stale">no ' + esc(fmtDate(visit)) + " rate on file</span>";
  return h;
}
function rowVisitDate(dr) {
  const d = dr && dr.querySelector(".dd");
  return (d && d.value) || localToday();
}
/* Typing an amount never re-rates a row that already carries a frozen rate — editing the
   notes on a drink bought in Taipei in 2024 must not re-price it at today's market. Only a
   row that has no rate yet picks one up. */
function syncPrice(inp) {
  const dr = inp.closest(".dr");
  if (!dr) return;
  const sel = dr.querySelector(".dpc"),
    rt = dr.querySelector(".dpr"),
    dt = dr.querySelector(".dpd");
  const pc = sel ? sel.value : "USD",
    visit = rowVisitDate(dr);
  /* A rate that came off a saved drink stays put — editing an old drink's notes must never
     re-price it. Any other row follows its own visit date, so fixing the date on a
     backdated visit also fixes the rate it converts at. */
  if (rt && rt.dataset.frozen !== "1" && pc !== "USD") {
    const q = fxRateAt(pc, visit);
    rt.value = q.rate ? String(q.rate) : "";
    if (dt) dt.value = q.rate ? q.asof : "";
    /* and go ask for the real one for this date; it repaints the row if it arrives */
    fxEnsure(pc, visit, function () {
      if (document.body.contains(inp)) syncPrice(inp);
    });
  }
  const hint = dr.querySelector(".convhint");
  if (hint) hint.innerHTML = convHintHTML(inp.value, pc, rt ? parseFloat(rt.value) : 0, dt ? dt.value : "", visit);
  if (dr.classList.contains("collapsed")) {
    const t = dr.querySelector(".drtitle");
    if (t) t.textContent = drinkRowLabel(dr);
  }
}
/* Choosing a currency by hand is an active re-declaration, so it does take today's rate. */
function syncCcy(sel) {
  const dr = sel.closest(".dr");
  if (!dr) return;
  sel.dataset.user = "1";
  formCcy = sel.value; /* remember it on the cafe so this is a once-per-cafe question */
  const rt = /** @type {HTMLElement|null} */ (dr.querySelector(".dpr"));
  if (rt) rt.dataset.frozen = ""; /* re-declaring the currency re-rates */
  const dp = dr.querySelector(".dp");
  if (dp) syncPrice(dp);
  formGhost(dr); /* a guess is in the cup's own currency */
}
/* Places resolves the country after the blank first row is already on screen. Adopt the
   cafe's currency on rows that are still empty and untouched; a row with an amount already
   typed is left alone, because reinterpreting a number is how $6.50 silently becomes ₩6.50. */
function refreshRowCcy() {
  const ccy = ccyFor({ cc: formCC, ccy: formCcy });
  document.querySelectorAll("#f-drinks .dr").forEach(function (dr) {
    const sel = /** @type {HTMLSelectElement|null} */ (dr.querySelector(".dpc")),
      dp = /** @type {HTMLInputElement|null} */ (dr.querySelector(".dp"));
    if (!sel || !dp || sel.dataset.user === "1") return;
    if (String(dp.value || "").trim()) return;
    sel.innerHTML = ccyOptionsHTML(ccy);
    sel.value = ccy;
    sel.hidden = ccy === "USD" && !!formCC;
    const rt = /** @type {HTMLElement|null} */ (dr.querySelector(".dpr"));
    if (rt) rt.dataset.frozen = "";
    syncPrice(dp);
    formGhost(dr);
  });
}
/* No reverse geocode here on purpose. new google.maps.Geocoder bills against the Geocoding
   API — a separate, metered API from the Maps JavaScript and Places ones this app already
   uses — and it is not worth a bill to save a tap. The country still arrives free for any
   cafe picked through Autocomplete, because address_components was already being fetched.
   For a cafe with no country on file the currency chip is shown instead, and whatever you
   pick is stored on the cafe (c.cc) and never asked for again. */
/* A wishlist entry is somewhere you have not been, so the fields describing a visit —
   photo, drinks, rating, tags, favourite — have nothing to describe. They are hidden
   rather than cleared, so anything already typed survives unticking the box. The notes
   box stays either way: "heard the hojicha is good" is exactly what is worth keeping
   about a place you are saving for later, which is why it stops being a "review". */
function syncWishMode() {
  const pane = $("pane-form");
  if (!pane) return;
  const w = $("f-wish"),
    on = !!(w && w.checked);
  pane.dataset.wish = on ? "1" : "";
  const lab = $("f-review-label");
  if (lab) lab.textContent = on ? "Notes" : "Review / thoughts";
  const ta = $("f-review");
  if (ta) ta.placeholder = on ? "Why you want to go, what to order…" : "Vibe, taste, service…";
  const ti = $("form-title");
  if (ti && !editId) ti.textContent = on ? "Add a place to try" : branchSrc ? "Add a branch" : "Add a visit";
  syncMoreSum();
}
function drinkRowLabel(dr) {
  const g = cls => {
    const el = dr.querySelector(cls);
    return el ? el.value : "";
  };
  const q = parseInt(g(".dqt"), 10) || 1;
  const grouped = !!dr.closest(".drgroup");
  const d = g(".dd");
  const parts = [grouped ? (d ? fmtDate(d) : "Undated order") : (g(".dn") || "").trim() || "New drink"];
  const p = (g(".dp") || "").trim();
  if (p) parts.push(rowPriceLabel(p, g(".dpc") || "USD"));
  if (q > 1) parts.push("×" + q);
  if (!grouped && d) parts.push(fmtDate(d));
  return parts.join(" · ");
}
/* Quantity for ordering several of the same drink on one visit. Stored as the drink's
   count, which is also what repeat visits increment, so N here and N separate visits
   are the same thing to the rest of the app. */
/* The date input keeps its class, value and position in the DOM — only its presentation
   changes — so formSnapshot(), saveForm() and drinkRowLabel() are untouched. */
function datePillLabel(v) {
  if (!v) return "Add date";
  if (v === localToday()) return "Today";
  const y = new Date(Date.now() - 86400000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  if (v === y) return "Yesterday";
  return fmtDate(v);
}
function syncDatePill(inp) {
  const w = inp.closest(".datepill");
  if (w) w.querySelector(".dpv").textContent = datePillLabel(inp.value);
  const dr = inp.closest(".dr");
  if (dr) {
    const dp = dr.querySelector(".dp");
    if (dp) syncPrice(dp);
  }
  if (dr && dr.classList.contains("collapsed")) {
    const t = dr.querySelector(".drtitle");
    if (t) t.textContent = drinkRowLabel(dr);
  }
}
function setOrderDay(btn, offset) {
  const inp = btn.closest(".orderdate").querySelector(".dd");
  if (offset === null) inp.value = "";
  else {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    inp.value =
      d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  syncDatePill(inp);
  inp.dispatchEvent(new Event("input", { bubbles: true }));
}
function arrangeOrderHistory(body, active) {
  let history = body.querySelector(":scope > .orderhistory");
  if (!history) {
    history = document.createElement("details");
    history.className = "orderhistory";
    history.innerHTML = "<summary>Previous orders</summary>";
    body.appendChild(history);
  }
  [...body.querySelectorAll(".dr")].forEach(function (row) {
    if (row !== active) {
      row.classList.add("collapsed");
      row.querySelector(".drchev").textContent = "▸";
      row.querySelector(".drtitle").textContent = drinkRowLabel(row);
      history.appendChild(row);
    }
  });
  if (active) body.insertBefore(active, history);
  const count = history.querySelectorAll(".dr").length;
  history.querySelector("summary").textContent = "Previous orders (" + count + ")";
  history.hidden = !count;
  history.open = false;
}
function expandDrinkRow(btn) {
  const dr = btn.closest(".dr");
  if (!dr) return;
  dr.classList.remove("quick");
  const n = dr.querySelector(".dd");
  if (n) n.focus({ preventScroll: true });
}
function activateDrinkRow(row) {
  const group = row.closest(".drgroup");
  document.querySelectorAll("#f-drinks .dr").forEach(function (other) {
    if (other !== row) {
      other.classList.remove("quick");
      other.classList.add("collapsed");
      other.querySelector(".drchev").textContent = "▸";
      other.querySelector(".drtitle").textContent = drinkRowLabel(other);
    }
  });
  document.querySelectorAll("#f-drinks .drgroup").forEach(function (g) {
    if (g !== group) {
      g.classList.remove("open");
      g.querySelector(".drghead").setAttribute("aria-expanded", "false");
      g.querySelector(".drgchev").textContent = "▸";
    }
  });
  if (group) {
    $("f-drinks").prepend(group);
    arrangeOrderHistory(group.querySelector(".drgorders"), row);
  } else $("f-drinks").prepend(row);
  row.classList.remove("collapsed");
  row.querySelector(".drchev").textContent = "▾";
}
/* closest() rather than parentNode: the trash sits inside .dr today, but parentNode would
   silently delete the wrong node the moment the row markup gains a wrapper. A named row is
   real logged data, so it asks first; a blank row has nothing to lose and just goes. */
function delDrinkRow(btn) {
  const row = btn.closest(".dr");
  if (!row) return;
  const el = row.querySelector(".dn");
  const n = el ? el.value.trim() : "";
  const q = parseInt((row.querySelector(".dqt") || {}).value, 10) || 1;
  const dt = (row.querySelector(".dd") || {}).value || "";
  if (n && !confirm("Remove " + n + (q > 1 ? " ×" + q : "") + (dt ? " from " + fmtDate(dt) : " from this visit") + "?"))
    return;
  const g = row.closest(".drgroup");
  row.remove();
  if (g && !g.querySelector(".dr")) g.remove();
}
function bumpQty(btn, delta) {
  const w = btn.closest(".qtywrap");
  const hid = w.querySelector(".dqt");
  const v = Math.max(1, Math.min(99, (parseInt(hid.value, 10) || 1) + delta));
  hid.value = v;
  w.querySelector(".qval").textContent = "×" + v;
  const dr = btn.closest(".dr");
  if (dr && dr.classList.contains("collapsed")) {
    const t = dr.querySelector(".drtitle");
    if (t) t.textContent = drinkRowLabel(dr);
  }
}
const MILKS = [
  "Whole",
  "2%",
  "Skim",
  "Oat",
  "Almond",
  "Soy",
  "Coconut",
  "Macadamia",
  "Lactose-free",
  "Half & half",
  "None",
];
/* Milk used to be typed into drink names ("Hojicha latte w/ oak milk"), which also split
   one drink across several ranking entries. This moves it into the milk field. A rename is
   applied only when the trimmed name is unique in that cafe — otherwise the name is left
   alone and just the milk is set, so entries that record separate visits never merge. */
/** @type {[RegExp, string][]} */
const MILK_IN_NAME = [
  [/\s*\/w\s*oak\s*milk\b/i, "Oat"],
  [/\s*[+]\s*oak\s*milk\b/i, "Oat"],
  [/\s*\bw\/\s*oak\s*milk\b/i, "Oat"],
  [/\s*\bw\/\s*oak\b/i, "Oat"],
  [/\s*\/\s*oak\b/i, "Oat"],
  [/\s*\boat\s*milk\b/i, "Oat"],
  [/\s*\boak\s*milk\b/i, "Oat"],
  [/\s*\blactose[\s-]*free\b/i, "Lactose-free"],
];
function milkFromName(n) {
  for (let i = 0; i < MILK_IN_NAME.length; i++) {
    const re = MILK_IN_NAME[i][0];
    if (re.test(n))
      return {
        milk: MILK_IN_NAME[i][1],
        name: n
          .replace(re, "")
          .replace(/\s{2,}/g, " ")
          .replace(/[\s+/-]+$/, "")
          .trim(),
      };
  }
  return null;
}
function milkCleanupPlan() {
  const out = [];
  cafes.forEach(c => {
    const t = {};
    (c.drinks || []).forEach(d => {
      if (!d || !d.n) return;
      const m = milkFromName(d.n);
      const k = (m && m.name ? m.name : d.n).trim().toLowerCase();
      t[k] = (t[k] || 0) + 1;
    });
    (c.drinks || []).forEach(d => {
      if (!d || !d.n) return;
      const m = milkFromName(d.n);
      if (!m) return;
      const rename = m.name && t[m.name.toLowerCase()] === 1 ? m.name : null;
      if (d.milk && !rename) return;
      out.push({ d: d, milk: m.milk, newName: rename });
    });
  });
  return out;
}
function updateMilkBtn() {
  const b = $("ab-milk");
  if (!b) return;
  const n = isAdmin ? milkCleanupPlan().length : 0;
  b.style.display = n ? "" : "none";
  if (n) b.innerHTML = ico("drop") + " Fix milk in " + n + " name" + (n === 1 ? "" : "s");
}
/* ---------- fix drinks already split by a typo ----------
   Prevention does nothing for the ones already on record. A variant is a name that is one or
   two keystrokes from a spelling you use far more often — "Hojica latte" beside twenty-odd
   "Hojicha latte". The dominant spelling wins; the rare one is renamed onto it.

   Two shapes come out of that. Usually the cafe has only the misspelled record, so it is a
   rename. Sometimes the cafe has both, and then it is a real merge — orders from each are
   concatenated and syncDrinkSummary() rebuilds the dates, count and summary fields, exactly
   as saveForm() does when two rows share a name. Elo follows whichever record has more
   matches, because that is the one the ranking actually knows about. */
function spellingFixPlan() {
  const ix = drinkIndex();
  const keys = Object.keys(ix);
  const canon = {};
  keys.forEach(function (k) {
    const e = ix[k];
    let best = null;
    keys.forEach(function (other) {
      if (other === k) return;
      const o = ix[other];
      /* only a clearly dominant spelling may absorb another, so two drinks you order about
         equally are left alone rather than silently collapsed into one */
      if (o.count < e.count * 3) return;
      const cap = Math.min(2, Math.floor(k.length * 0.2) || 1);
      const dist = editDistance(k, other, cap);
      if (dist > cap) return;
      if (!best || dist < best.dist || (dist === best.dist && o.count > best.count))
        best = { key: other, n: o.n, count: o.count, dist: dist };
    });
    if (best) canon[k] = best;
  });
  const plan = [];
  (cafes || []).forEach(function (c) {
    (c.drinks || []).forEach(function (d) {
      const k = (d.n || "").trim().toLowerCase();
      const to = canon[k];
      if (!to) return;
      const into = (c.drinks || []).find(function (x) {
        return x !== d && (x.n || "").trim().toLowerCase() === to.key;
      });
      plan.push({ cafe: c, drink: d, from: d.n, to: to.n, merge: !!into, into: into || null });
    });
  });
  return plan;
}
/* An action that only appears when there is work to do is invisible the rest of the time, so
   it needs to announce itself from outside the screen it lives on. The count rides on every
   settings door — the List and the Map both say something is waiting, and tapping through is
   where it gets done. */
function adminTodo() {
  if (!isAdmin) return 0;
  let n = 0;
  try {
    n += spellingFixPlan().length;
  } catch (e) {
    warn("form.js", e);
  }
  try {
    n += milkCleanupPlan().length;
  } catch (e) {
    warn("form.js", e);
  }
  return n;
}
function updateAdminBadge() {
  const n = adminTodo();
  document.querySelectorAll(".setdoor").forEach(function (b) {
    const el = /** @type {HTMLElement|null} */ (b.querySelector(".gcount"));
    if (el) {
      el.textContent = n ? String(n) : "";
      el.hidden = !n;
    }
    /* icon-only doors say nothing without this; the side-nav one reads its own text */
    if (b.hasAttribute("aria-label")) b.setAttribute("aria-label", n ? "Settings, " + n + " to tidy" : "Settings");
  });
  const idle = $("ab-idle");
  if (idle) idle.hidden = n > 0;
}
function updateSpellBtn() {
  updateAdminBadge();
  const b = $("ab-spell");
  if (!b) return;
  const n = isAdmin ? spellingFixPlan().length : 0;
  b.style.display = n ? "" : "none";
  if (n) b.innerHTML = ico("spell") + " Fix " + n + " misspelled drink" + (n === 1 ? "" : "s");
}
function fixDrinkSpellings() {
  if (!isAdmin) {
    toast("Sign in to edit first");
    return;
  }
  const plan = spellingFixPlan();
  if (!plan.length) {
    toast("No misspelled drinks ✓");
    updateSpellBtn();
    return;
  }
  const merges = plan.filter(function (x) {
    return x.merge;
  }).length;
  const lines = plan.map(function (x) {
    return (
      "• " +
      x.from +
      "  →  " +
      x.to +
      "   (" +
      x.cafe.name +
      (x.merge ? ", merges with the one already there" : "") +
      ")"
    );
  });
  if (
    !confirm(
      "Rename " +
        plan.length +
        " drink" +
        (plan.length === 1 ? "" : "s") +
        " onto the spelling you use more often?\n\n" +
        lines.join("\n") +
        "\n\nEvery order, date and price is kept" +
        (merges ? "; " + merges + " of these merge into a drink already at that cafe" : "") +
        ". Nothing is deleted."
    )
  )
    return;
  plan.forEach(function (x) {
    if (x.merge && x.into) {
      const keep = x.into;
      const ledger = { n: x.to, orders: drinkOrders(keep).concat(drinkOrders(x.drink)) };
      /* the ranking follows the record it actually knows */
      const a = keep.matches || 0,
        b = x.drink.matches || 0;
      const src = b > a ? x.drink : keep;
      if (src.elo !== undefined) ledger.elo = src.elo;
      if (src.matches !== undefined) ledger.matches = Math.max(a, b);
      syncDrinkSummary(ledger);
      Object.keys(keep).forEach(function (k) {
        delete keep[k];
      });
      Object.assign(keep, ledger);
      x.cafe.drinks = x.cafe.drinks.filter(function (d) {
        return d !== x.drink;
      });
    } else {
      x.drink.n = x.to;
    }
  });
  save();
  try {
    renderList();
  } catch (e) {
    warn("form.js", e);
  }
  if (app.dataset.view === "detail" && curId) openDetail(curId);
  toast("Fixed " + plan.length + " drink name" + (plan.length === 1 ? "" : "s") + " ✓");
  updateSpellBtn();
}
function cleanupMilkNames() {
  if (!isAdmin) {
    toast("Sign in to edit first");
    return;
  }
  const plan = milkCleanupPlan();
  if (!plan.length) {
    toast("Nothing to clean ✓");
    updateMilkBtn();
    return;
  }
  const ren = plan.filter(x => x.newName).length;
  if (
    !confirm(
      "Set the milk field on " +
        plan.length +
        " drink" +
        (plan.length === 1 ? "" : "s") +
        " that mention milk in their name?\n\n• " +
        ren +
        " also get the milk trimmed out of the name\n• " +
        (plan.length - ren) +
        " keep their name so separate visits stay separate\n\nNo drinks or dates are removed. This updates your saved data."
    )
  )
    return;
  plan.forEach(x => {
    const orders = drinkOrders(x.d);
    orders.forEach(function (o) {
      if (!o.milk) o.milk = x.milk;
    });
    x.d.orders = orders;
    if (x.newName) x.d.n = x.newName;
    syncDrinkSummary(x.d);
  });
  save();
  try {
    renderList();
  } catch (e) {
    warn("form.js", e);
  }
  if (app.dataset.view === "detail" && curId) openDetail(curId);
  toast("Updated " + plan.length + " drinks ✓");
  updateMilkBtn();
}
/* "Done editing this order": fold the row it sits in */
function doneEditingRow(btn) {
  const head = btn.closest(".dr") && btn.closest(".dr").querySelector(".drhead");
  if (head) toggleDrinkRow(head);
}
function toggleDrinkRow(btn) {
  const dr = btn.closest(".dr");
  if (dr.classList.contains("collapsed")) {
    activateDrinkRow(dr);
    dr.scrollIntoView({ block: "nearest" });
  } else {
    dr.classList.add("collapsed");
    btn.querySelector(".drchev").textContent = "▸";
    btn.querySelector(".drtitle").textContent = drinkRowLabel(dr);
  }
}
/* Commit on click, never pointerdown: a finger scrolling over a choice changes nothing. */
function setDrinkOption(control, value) {
  const wrap = control.closest(".drinkoption"),
    input = wrap.querySelector(".optionvalue");
  input.dataset.set = value === null ? "0" : "1";
  if (value !== null) input.value = value;
  wrap.querySelectorAll("[data-option]").forEach(function (b) {
    b.setAttribute("aria-pressed", String(value !== null && b.dataset.option === String(value)));
  });
  const output = wrap.querySelector("output");
  if (output) output.textContent = value === null ? "Not set" : value + " oz";
  const custom = wrap.querySelector(".sweetcustom");
  if (custom && custom !== control)
    custom.value = value !== null && ![0, 25, 50, 75, 100].includes(Number(value)) ? value : "";
  input.dispatchEvent(new Event("input", { bubbles: true }));
}
function chooseDrinkOption(btn) {
  setDrinkOption(btn, btn.getAttribute("aria-pressed") === "true" ? null : btn.dataset.option);
}
function stepDrinkSize(btn, delta) {
  const input = btn.closest(".drinkoption").querySelector(".optionvalue");
  setDrinkOption(btn, Math.max(8, Math.min(32, (input.dataset.set === "1" ? Number(input.value) : 16) + delta)));
}
function customDrinkSweetness(input) {
  if (input.value === "") {
    setDrinkOption(input, null);
    return;
  }
  if (input.validity.valid) setDrinkOption(input, Number(input.value));
}
function addDrinkRow(n, p, date, sweet, ice, size, reorder, old, milk, qty, fx, target, orderRow) {
  const re =
    reorder === "yes" || reorder === true
      ? "yes"
      : reorder === "no" || reorder === false
        ? "no"
        : reorder === "neutral"
          ? "neutral"
          : "";
  const sv = parseInt(String(sweet || "").replace(/[^0-9]/g, ""), 10);
  const hasSweet = !isNaN(sv);
  const sval = hasSweet
    ? sv
    : 50; /* Ice/Temp runs coldest (left) to hottest (right). Stored values are the labels themselves, so reordering the scale doesn't touch saved data. */
  const ICS = ["Extra ice", "Regular ice", "Less ice", "No ice", "Warm", "Hot"];
  const iv = ICS.indexOf(ice || "");
  const hasIce = iv >= 0;
  const ival = hasIce ? iv : 3;
  const zoz = parseInt(String(size || "").replace(/[^0-9]/g, ""), 10);
  const hasSize = !isNaN(zoz);
  const zval = hasSize ? Math.max(8, Math.min(32, Math.round(zoz / 2) * 2)) : 16;
  const qv = Math.max(1, Math.min(99, parseInt(qty, 10) || 1));
  const collapsed = !!(n && String(n).trim());
  /* The visible price field holds whatever was actually paid, so for a non-USD drink it shows
   the local amount and .p is derived at save. A drink that has a price but no recorded
   currency is a legacy dollar price and stays one — only a row with nothing in it yet
   inherits the cafe's money, which is what keeps the 60 existing USD drinks untouched. */
  fx = fx || {};
  const pcode = (
    fx.pc ? String(fx.pc) : p && String(p).trim() ? "USD" : ccyFor({ cc: formCC, ccy: formCcy })
  ).toUpperCase();
  const amt = pcode !== "USD" && fx.pl != null && String(fx.pl) !== "" ? String(fx.pl) : p == null ? "" : String(p);
  const _q = fxRateAt(pcode, date);
  const prate = typeof fx.pr === "number" && fx.pr > 0 ? fx.pr : _q.rate;
  const pdate = fx.pd || _q.asof;
  const showCcy = pcode !== "USD" || ccyFor({ cc: formCC, ccy: formCcy }) !== "USD" || !formCC;
  const title = esc(
    ((n || "").trim() || "New drink") +
      (qv > 1 ? " ×" + qv : "") +
      (amt.trim() ? " · " + rowPriceLabel(amt, pcode) : "") +
      (date ? " · " + fmtDate(date) : "")
  );

  const div = document.createElement("div");
  div.dataset.orderId = fx.id || uid();
  div.className = "dr" + (collapsed ? " collapsed" : "") + (orderRow ? " orderrow" : "");

  /* Collapsed, the header is the whole row — drinkRowLabel() keeps its text in sync. */
  const head =
    '<button type="button" class="drhead"' + act("toggleDrinkRow", ["$el"]) + '>' +
    '<span class="drchev">' +
    (collapsed ? "▸" : "▾") +
    "</span>" +
    '<span class="drtitle">' +
    title +
    "</span>" +
    '<span class="dredit">' + ico("edit") + "</span>" +
    "</button>";

  /* The currency <select> IS this row's storage for .pc — it round-trips through the form the
   way .dmk and .dre do, rather than needing saveForm()'s keep{} rescue. The two hidden
   inputs carry the frozen rate and the date that rate is from. */
  const nameAndPrice =
    '<input class="dn" aria-label="Drink name" type="text" autocomplete="off" placeholder="Drink" value="' +
    esc(n || "") +
    '">' +
    '<div class="priceline">' +
    ccySelectHTML(pcode, !showCcy) +
    '<input class="dp" aria-label="Price each" type="text" autocomplete="off" placeholder="Price" value="' +
    esc(amt) +
    '"' + act("syncPrice", ["$el"], "input") + '>' +
    "</div>" +
    '<input type="hidden" class="dpr" data-frozen="' +
    (fx.pr ? "1" : "") +
    '" value="' +
    esc(prate ? String(prate) : "") +
    '">' +
    '<input type="hidden" class="dpd" value="' +
    esc(pdate) +
    '">' +
    '<div class="convhint">' +
    convHintHTML(amt, pcode, prate, pdate, date || localToday()) +
    "</div>";

  const qtyRow =
    '<div class="qtywrap">' +
    '<span class="swlabel">How many</span>' +
    '<button type="button" class="qbtn"' + act("bumpQty", ["$el", -1]) + ' aria-label="One fewer">−</button>' +
    '<span class="qval">×' +
    qv +
    "</span>" +
    '<button type="button" class="qbtn"' + act("bumpQty", ["$el", 1]) + ' aria-label="One more">+</button>' +
    '<input type="hidden" class="dqt" value="' +
    qv +
    '">' +
    "</div>";

  /* Hidden values keep the existing ledger and unsaved-change detection intact. */
  const sizeRow =
    '<div class="drinkoption">' +
    '<div class="optionhead">Cup size<button type="button"' + act("setDrinkOption", ["$el", null]) + '>Clear</button></div>' +
    '<input class="dsz optionvalue" type="hidden" value="' +
    zval +
    '" data-set="' +
    (hasSize ? 1 : 0) +
    '">' +
    '<div class="sizesteps"><button type="button"' + act("stepDrinkSize", ["$el", -2]) + ' aria-label="Decrease size by 2 ounces">−</button><output aria-live="polite">' +
    (hasSize ? zval + " oz" : "Not set") +
    '</output><button type="button"' + act("stepDrinkSize", ["$el", 2]) + ' aria-label="Increase size by 2 ounces">+</button></div>' +
    "</div>";

  const sweetRow =
    '<div class="drinkoption">' +
    '<div class="optionhead">Sweetness<button type="button"' + act("setDrinkOption", ["$el", null]) + '>Clear</button></div>' +
    '<input class="dsw optionvalue" type="hidden" value="' +
    sval +
    '" data-set="' +
    (hasSweet ? 1 : 0) +
    '">' +
    '<div class="optionchoices" role="group" aria-label="Sweetness">' +
    [0, 25, 50, 75, 100]
      .map(function (v) {
        return (
          '<button type="button" data-option="' +
          v +
          '" aria-pressed="' +
          (hasSweet && sval === v) +
          '"' + act("chooseDrinkOption", ["$el"]) + '>' +
          v +
          "%</button>"
        );
      })
      .join("") +
    "</div>" +
    '<label class="customsweet">Custom <input class="sweetcustom" type="number" min="0" max="100" step="1" inputmode="numeric" aria-label="Custom sweetness percentage" value="' +
    (hasSweet && ![0, 25, 50, 75, 100].includes(sval) ? sval : "") +
    '"' + act("customDrinkSweetness", ["$el"], "input") + '> %</label>' +
    "</div>";

  const iceRow =
    '<div class="drinkoption">' +
    '<div class="optionhead">Ice / temperature<button type="button"' + act("setDrinkOption", ["$el", null]) + '>Clear</button></div>' +
    '<input class="dic optionvalue" type="hidden" value="' +
    ival +
    '" data-set="' +
    (hasIce ? 1 : 0) +
    '" data-labels="Extra ice|Regular ice|Less ice|No ice|Warm|Hot">' +
    '<div class="optionchoices icechoices" role="group" aria-label="Ice and temperature">' +
    ICS.map(function (v, i) {
      return (
        '<button type="button" data-option="' +
        i +
        '" aria-pressed="' +
        (hasIce && iv === i) +
        '"' + act("chooseDrinkOption", ["$el"]) + '>' +
        v +
        "</button>"
      );
    }).join("") +
    "</div>" +
    "</div>";

  const milkRow =
    '<label class="mkwrap compactmilk">Milk<select class="dmk" aria-label="Milk"><option value="">Not set</option>' +
    MILKS.concat(milk && !MILKS.includes(milk) ? [milk] : [])
      .map(mk => '<option value="' + esc(mk) + '"' + (mk === milk ? " selected" : "") + ">" + esc(mk) + "</option>")
      .join("") +
    "</select></label>";

  const rateRow =
    '<div class="rowrap">' +
    '<span class="swlabel">Would order again?</span>' +
    '<button type="button" aria-label="Would order again: yes" class="rbtn yes' +
    (re === "yes" ? " on" : "") +
    '"' + act("setReorder", ["$el", "yes"]) + '>👍</button>' +
    '<button type="button" aria-label="Would order again: maybe" class="rbtn neutral' +
    (re === "neutral" ? " on" : "") +
    '"' + act("setReorder", ["$el", "neutral"]) + '>😐</button>' +
    '<button type="button" aria-label="Would order again: no" class="rbtn no' +
    (re === "no" ? " on" : "") +
    '"' + act("setReorder", ["$el", "no"]) + '>👎</button>' +
    '<input type="hidden" class="dre" value="' +
    re +
    '">' +
    "</div>";

  /* The cup's note, written here or from the drink's ⋯ on the cafe page. The tags have no control in this form
     (the ⋯ sheet sets them); the hidden field only carries them through a save. */
  const noteRow =
    '<label class="dnotef">Note on this cup<textarea class="dnt" rows="2" maxlength="280" placeholder="What stood out?">' +
    esc(fx.note || "") +
    "</textarea></label>" +
    '<input type="hidden" class="dtg" value="' +
    esc((Array.isArray(fx.tags) ? fx.tags : []).join("|")) +
    '">';

  const dateRow =
    '<div class="orderdate"><label>Order date<input class="dd" type="date" value="' +
    esc(date || "") +
    '"' + act("syncDatePill", ["$el"], "change") + '></label><div class="datequick"><button type="button"' + act("setOrderDay", ["$el", 0]) + '>Today</button><button type="button"' + act("setOrderDay", ["$el", -1]) + '>Yesterday</button><button type="button"' + act("setOrderDay", ["$el", null]) + '>Clear date</button></div></div>';
  div.innerHTML =
    head +
    dateRow +
    nameAndPrice +
    qtyRow +
    sizeRow +
    milkRow +
    sweetRow +
    iceRow +
    rateRow +
    noteRow +
    '<button type="button" class="orderdone"' +
    act("doneEditingRow", ["$el"]) +
    ">Done editing this order</button>" +
    '<button class="delrow"' + act("delDrinkRow", ["$el"]) + ' aria-label="Remove this drink">' + ico("x") + "</button>";

  if (old) {
    div.classList.add("dr-old");
    div.style.display = "none";
  }
  const host = target || $("f-drinks");
  host.appendChild(div);
  if (!target && !old) activateDrinkRow(div);
  formGhost(div);
  return div;
}
/* What makes two names the same name. "MoonTea" and "Moon Tea", and "Sunright Tea Studio" and
   "Sunright Tea Studio - Burlingame", are one cafe written two ways; the exact-match check missed both, and each
   became a second record. Returns a key: two names with the same key are the same name.
   How forgiving it is decides which way it fails: too loose and two different places merge into one record (the
   visit is merged silently, with only a toast); too strict and the next duplicate slips through. It ignores case,
   accents, spacing, punctuation, a "(branch)" in brackets and a " - suffix". */
function sameCafeKey(name) {
  return String(name || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\(.*?\)/g, " ")
    .replace(/\s[-–—•|].*$/, " ")
    .replace(/[^a-z0-9぀-ヿ一-鿿]+/g, "");
}
function findSameCafe(name, area, lat, lng) {
  const nm = (name || "").trim().toLowerCase();
  if (!nm) return null;
  const key = sameCafeKey(name);
  return (
    cafes.find(c => {
      const exact = (c.name || "").trim().toLowerCase() === nm;
      /* a different spelling of the name only counts when it is the same spot: pinned within about 150 m, or, with
         no pins, written with the same area. Branches of a chain are further apart than that. */
      if (!exact) {
        if (key.length < 3 || sameCafeKey(c.name) !== key) return false;
        if (lat != null && c.lat != null) return Math.abs(lat - c.lat) < 0.0015 && Math.abs(lng - c.lng) < 0.0015;
        const b1 = (area || "").trim().toLowerCase(),
          b2 = (c.area || "").trim().toLowerCase();
        return !!b1 && b1 === b2;
      }
      if (lat != null && c.lat != null) return Math.abs(lat - c.lat) < 0.004 && Math.abs(lng - c.lng) < 0.004;
      const a1 = (area || "").trim().toLowerCase(),
        a2 = (c.area || "")
          .trim()
          .toLowerCase(); /* Same name, no pin, no area to compare: not enough to call it the same place. A visible
   duplicate you can merge on purpose beats a silent merge you never notice. */
      if (a1 && a2) return a1 === a2;
      return false;
    }) || null
  );
}
/* Merges a fresh visit into a cafe that already exists. Unlike saveForm()'s edit branch this
   mutates field by field instead of replacing c.drinks wholesale, which is why it has never
   destroyed anything — but it only stays safe if every field added to a drink is handled here
   deliberately. Laid out one statement per line for that reason. */
function mergeVisitInto(c, data) {
  c.drinks = c.drinks || [];
  (data.drinks || []).forEach(function (nd) {
    const key = nd.n.toLowerCase();
    const ex = c.drinks.find(function (d) {
      return d.n.toLowerCase() === key;
    });
    if (!ex) {
      c.drinks.push(syncDrinkSummary(nd));
      return;
    }
    /* Append purchases; never replace the old drink's price with the newest one. The
       compatibility fields are rebuilt from the latest dated order after the append. */
    const ledger = { n: ex.n, orders: drinkOrders(ex).concat(drinkOrders(nd)) };
    if (ex.elo !== undefined) ledger.elo = ex.elo;
    if (ex.matches !== undefined) ledger.matches = ex.matches;
    syncDrinkSummary(ledger);
    Object.keys(ex).forEach(function (k) {
      delete ex[k];
    });
    Object.assign(ex, ledger);
  });
  c.tags = [...new Set([...(c.tags || []), ...(data.tags || [])])];
  if (data.fav) c.fav = true;
  if (data.rating) c.rating = data.rating;
  if (data.photo && !c.photo) c.photo = data.photo;
  if (!c.area && data.area) c.area = data.area;
  if (!c.cc && data.cc) c.cc = data.cc;
  if (!c.pid && data.pid) c.pid = data.pid;
  if (data.ccy) c.ccy = data.ccy;
  if ((c.drinks || []).length) c.wish = false; /* a drink on the record means you went */
  if (c.lat == null && data.lat != null) {
    c.lat = data.lat;
    c.lng = data.lng;
  }
  if (data.review) {
    c.review = c.review
      ? c.review.indexOf(data.review) >= 0
        ? c.review
        : c.review + "\n\n" + data.review
      : data.review;
  }
  if (data.updated) c.updated = data.updated;
}
function saveForm() {
  try {
    const name = $("f-name").value.trim();
    if (!name) {
      toast("Please add a cafe name");
      return;
    }
    const invalidSweet = /** @type {HTMLInputElement|null} */ (document.querySelector("#f-drinks .sweetcustom:invalid"));
    if (invalidSweet) {
      const row = invalidSweet.closest(".dr"),
        group = invalidSweet.closest(".drgroup");
      if (group && !group.classList.contains("open")) toggleDrinkGroup(group.querySelector(".drghead"));
      if (row.classList.contains("collapsed")) toggleDrinkRow(row.querySelector(".drhead"));
      invalidSweet.reportValidity();
      return;
    }

    /* One entry per visible drink row, read straight back out of the form. Every field the form
     owns has to be listed here: anything missing is silently dropped on the next edit, which
     is the trap DESIGN_NOTES opens with. */
    const raw = [...document.querySelectorAll("#f-drinks .dr")]
      .map(function (/** @type {HTMLElement} */ r) {
        /** @returns {any} */
        const q = function (sel) {
          return r.querySelector(sel);
        };
        const dn = q(".dn"),
          dp = q(".dp"),
          dsz = q(".dsz"),
          dd = q(".dd"),
          dsw = q(".dsw"),
          dic = q(".dic"),
          dre = q(".dre"),
          dmk = q(".dmk"),
          dqt = q(".dqt"),
          dpc = q(".dpc"),
          dprt = q(".dpr"),
          dpdt = q(".dpd"),
          dnt = q(".dnt"),
          dtg = q(".dtg");
        return {
          /* carried so the guard below can write a correction back into the field the user is
         looking at; `raw` is filtered, so an index into the row list would not line up.
         Never reaches saved data — the grouping below copies named fields only. */
          _row: r,
          qty: Math.max(1, Math.min(99, (dqt ? parseInt(dqt.value, 10) : 1) || 1)),
          n: dn ? dn.value.trim() : "",
          id: r.dataset.orderId,
          p: dp ? dp.value.trim() : "",
          size: dsz && dsz.dataset.set === "1" ? dsz.value + " oz" : "",
          date: dd ? dd.value : "",
          sweet: dsw && dsw.dataset.set === "1" ? dsw.value + "%" : "",
          ice: dic && dic.dataset.set === "1" ? dic.dataset.labels.split("|")[dic.value] : "",
          milk: dmk ? dmk.value : "",
          reorder: dre ? dre.value : "",
          pc: dpc ? dpc.value : "USD",
          pr: dprt ? parseFloat(dprt.value) || 0 : 0,
          pd: dpdt ? dpdt.value : "",
          note: dnt ? dnt.value.trim() : "",
          tags: dtg && dtg.value ? dtg.value.split("|").filter(Boolean) : [],
        };
      })
      .filter(function (d) {
        return d.n;
      });

    /* A name one keystroke away from something you already log is almost always that thing,
     typed in a hurry — "Hojica latte" and "Hojicha lattye" both reached the record this way
     and became separate drinks with their own counts and their own Elo.

     It asks rather than corrects, and that is not politeness: "Hojicha latte (Snoopy version)"
     and "Hojicha Einspanner" are real, separate drinks. Only a name that is genuinely new AND
     within a keystroke or two of an existing one gets a question; everything else saves
     silently. Corrections are applied to the rows themselves, so the grouping below merges
     them the same way it merges any two rows sharing a name. */
    const _gix = drinkIndex();
    const _asked = {};
    raw.forEach(function (d) {
      const k = d.n.toLowerCase();
      if (_asked[k] !== undefined) {
        if (_asked[k]) d.n = _asked[k];
        return;
      }
      const near = nearestDrinkName(_gix, d.n);
      if (!near) {
        _asked[k] = "";
        return;
      }
      const use = confirm(
        'Did you mean "' +
          near.n +
          '"?\n\n' +
          'You typed "' +
          d.n +
          '", and you have logged "' +
          near.n +
          '" ' +
          near.count +
          " time" +
          (near.count === 1 ? "" : "s") +
          ".\n\n" +
          'OK — log it as "' +
          near.n +
          '"\n' +
          'Cancel — keep "' +
          d.n +
          '" as a separate drink'
      );
      _asked[k] = use ? near.n : "";
      if (use) {
        d.n = near.n;
        const el = d._row && /** @type {HTMLInputElement|null} */ (d._row.querySelector(".dn"));
        if (el) el.value = near.n;
      }
    });

    /* Rows still group by lowercased drink name, but every row remains an independent order.
     This is the key distinction: dates, prices, quantities and options travel together. */
    const dmap = new Map();
    raw.forEach(function (d) {
      const k = d.n.toLowerCase();
      if (!dmap.has(k)) dmap.set(k, { n: d.n, orders: [] });
      const e = dmap.get(k);
      const o = priceFields(d.p, d.pc, d.pr, d.pd);
      o.id = d.id;
      if (d.date) o.date = d.date;
      if (d.qty > 1) o.qty = d.qty;
      if (d.size) o.size = d.size;
      if (d.sweet) o.sweet = d.sweet;
      if (d.ice) o.ice = d.ice;
      if (d.milk) o.milk = d.milk;
      if (d.reorder) o.reorder = d.reorder;
      if (d.note) o.note = d.note;
      if (d.tags.length) o.tags = d.tags;
      e.orders.push(o);
    });

    const drinks = [...dmap.values()].map(syncDrinkSummary);

    /** @type {any} */
    const data = {
      name,
      area: $("f-area").value.trim(),
      brand: $("f-brand") ? $("f-brand").value.trim() : "",
      lat: picked ? picked.lat : null,
      lng: picked ? picked.lng : null,
      photo: formPhoto,
      rating: formRating,
      fav: $("f-fav").checked,
      wish: $("f-wish") ? $("f-wish").checked : false,
      custom: $("f-custom") ? $("f-custom").checked : false,
      tags: formTags.slice(),
      review: $("f-review").value.trim(),
      cc: formCC || "",
      ccy: formCcy || "",
      pid: formPid || "",
      drinks,
      updated: new Date().toISOString(),
    };
    /* an unresolved country must not blank a country we already knew */
    if (!data.cc) delete data.cc;
    if (!data.ccy) delete data.ccy;
    if (!data.pid) delete data.pid;
    /* Everything this app writes is world-readable — cafes.json is served from the repo and the
     Firebase node is read without auth — so a private spot has to be blurred here, before the
     value leaves the form. Hiding it in the UI instead would be theatre: anyone can open the
     JSON. Re-saving an old private spot that predates this heals it. */
    /* Grab the real values before redactPrivate() takes them, so they can go to the owner-only
     node. `data` itself must leave here blurred — it is what gets written to the public one. */
    const _exact = data.custom ? { area: data.area || "", lat: data.lat, lng: data.lng } : null;
    redactPrivate(data);

    let savedId = editId,
      msg = "Saved ✓";
    const c = editId ? cafes.find(x => x.id === editId) : null;
    /* Object.assign below overwrites c, so what it was has to be read now: whether it was a private
       spot, and the blurred pin and area the form was showing. */
    const wasCustom = !!(c && c.custom);
    const _pre = c
      ? { area: c.area || "", lat: c.lat == null ? null : c.lat, lng: c.lng == null ? null : c.lng }
      : null;
    /* A wishlist entry is a place you have not been, so it saves no visit. The visit fields were
   hidden while the box was ticked; anything typed before it was ticked goes with them rather
   than being filed as a visit that never happened. Tags survive — "matcha" is a fine reason
   to want to go. Editing is the dangerous direction: ticking the box on a cafe that really
   does have history would quietly delete it, so that case asks first and names what it costs. */
    if (data.wish) {
      if (c) {
        const lost = [],
          nd = (c.drinks || []).length;
        if (nd) lost.push(nd + " logged drink" + (nd === 1 ? "" : "s"));
        if (c.rating) lost.push("its rating");
        if (c.photo) lost.push("its photo");
        if (c.fav) lost.push("its favorite mark");
        if (
          lost.length &&
          !confirm("Mark " + c.name + " as a wishlist place?\n\nThat removes " + lost.join(", ") + ".")
        )
          return;
      }
      data.drinks = [];
      data.rating = 0;
      data.photo = null;
      data.fav = false;
    }
    /* ...and the same rule the other way round: a drink on the record means you went, so the
   cafe cannot still be somewhere you mean to go. */
    if ((data.drinks || []).length) data.wish = false;
    if (c) {
      const moved = c.lat !== data.lat || c.lng !== data.lng;
      /* Re-picking the cafe from the dropdown to correct a wrong photo often lands on the same
   coordinates, so "moved" alone would not have invalidated anything and the wrong picture
   would have stayed cached. A changed place id means the lookup itself changed. */
      const pidChanged = (c.pid || "") !== (data.pid || "");
      /* data.drinks is rebuilt from the form rows and carries no elo/matches, so Object.assign
   below replaces c.drinks wholesale and destroys every head-to-head ever recorded at this
   cafe — which is exactly what happened to every cafe edited since ranking shipped. Carry
   the ledger across on the same lowercased-name key that dmap and mergeVisitInto collapse
   on; a renamed drink legitimately starts over. (Cafe-level c.elo survives this assign only
   because `data` has no elo key — do not add one.) */
      const keep = {};
      (c.drinks || []).forEach(function (d) {
        if (!d || !d.n) return;
        if (d.elo === undefined && d.matches === undefined) return;
        const k = d.n.trim().toLowerCase();
        if (!keep[k] || (d.matches || 0) > (keep[k].matches || 0)) keep[k] = { elo: d.elo, matches: d.matches };
      });
      Object.assign(c, data);
      /* `data` carries no kind, so a kind you cleared in the form has to be taken off here */
      if (formKind) c.kind = formKind;
      else delete c.kind;
      (c.drinks || []).forEach(function (d) {
        const p = keep[(d.n || "").trim().toLowerCase()];
        if (!p) return;
        if (p.elo !== undefined) d.elo = p.elo;
        if (p.matches !== undefined) d.matches = p.matches;
      });
      if (moved || pidChanged) {
        delete gphotoCache[c.id];
        if (c.gphoto) delete c.gphoto;
        saveGphotoCache();
        /* The pin moved somewhere we could not tie to a Places record (data.pid is gone), so the
       stored id now describes a different place. Deleting data.pid above only stops it being
       overwritten — the stale one has to go, or the photo lookup keeps fetching the old
       place's picture with total confidence. */
        if (moved && !data.pid && c.pid) delete c.pid;
      }
      if (c.custom) {
        if (c.emoji === "☕") c.emoji = "🏠";
        if (c.gphoto) {
          delete c.gphoto;
          delete gphotoCache[c.id];
          saveGphotoCache();
        }
      } else if (c.emoji === "🏠") c.emoji = "☕";
    } else {
      /* Not an edit: either this is another visit to a cafe already on record, or a new one. */
      const ex = findSameCafe(data.name, data.area, data.lat, data.lng);
      if (ex) {
        mergeVisitInto(ex, data);
        if (formKind) ex.kind = formKind;
        savedId = ex.id;
        msg = "Added another visit to " + ex.name + " ✓";
      } else {
        data.id = uid();
        data.emoji = data.custom ? "🏠" : "☕";
        if (formKind) data.kind = formKind;
        savedId = data.id;
        cafes.push(data);
      }
    }

    saveCafe(savedId, editId ? formSyncBase : undefined);
    /* The public record is written above, blurred. The exact address goes to the owner-only node
    — or is deleted from it, if this stopped being a private spot, so unticking the box does
    not leave an address behind in a place nobody looks at again. */
    if (_exact) {
      /* The private copy had not loaded, so the form showed the blurred pin and area. Saving those as
         "the exact address" would overwrite the real one: only save when the person moved it. */
      const loaded = Object.prototype.hasOwnProperty.call(privDetail, savedId);
      const untouched = wasCustom && !loaded && _pre && _privSameLoc(_exact, _pre);
      if (!untouched) savePrivateDetail(savedId, _exact);
    } else removePrivateDetail(savedId, wasCustom);
    _formSnap = null;
    if (typeof _scanPicFree === "function") _scanPicFree();
    try {
      renderMarkers();
    } catch (e) {
      warn("form.js renderMarkers", e);
    }
    try {
      renderList();
    } catch (e) {
      warn("form.js renderList", e);
    }
    toast(msg);
    try {
      chaserArm(savedId);
    } catch (e) {
      _chaser = null;
      warn("form.js chaserArm", e);
    }
    savedId ? openDetail(savedId) : show(lastMain);
  } catch (err) {
    console.error("saveForm failed", err);
    toast("Couldn't save — " + (err && err.message ? err.message : "unexpected error"));
  }
}

/* ---------- a cup, on one screen ----------
   "Log a drink here" opened the whole visit, titled Edit visit, and a new cup was a 993px stack of date, name,
   currency, price, how many, size, milk, sweetness, ice, verdict and note: taller than the phone, at the counter,
   one-handed. Now it is a sheet. Pick the drink (this cafe's, most ordered first, or something else), and "Same as
   last time" carries the size, milk, sweetness and ice of the last one; the price is the last price; 👍 😐 👎 if you
   like; Save. "More options" is the full form with that cup already in it. A new cafe still uses the form. */
/** @type {{n:string, same:boolean, rv:string, other:boolean, keepPrice?:boolean, here?:number, scan?:any}|null} */
let _qc = null;
/* ---------- Log, where you are ----------
   Day run, 27 Oct: a 13th Flat White at Kissaten HiFi took nine taps, because Log opened the new-cafe form unless
   that cafe's page was already open: List, search, the row, Log here, then the cup. Now Log, anywhere, opens the
   quick cup of a cafe on your list within HERE_M of a recent fix (four taps). "Not here?" lists the closest ones
   and Somewhere new. No fix, an old one, or nothing that close, and Log is the new-cafe form as before. Private
   spots never match: their pins are blurred on purpose. Location is only read when you have already allowed it. */
const HERE_M = 150,
  HERE_FRESH_MS = 5 * 60000;
/** Cafes on your list by distance from a recent fix, closest first; none without one. */
function cafesNearYou() {
  if (typeof userLoc === "undefined" || !userLoc || Date.now() - userLocAt > HERE_FRESH_MS) return [];
  const at = userLoc;
  return cafes
    .filter(c => !c.custom && latOf(c) != null)
    .map(c => ({ c: c, m: 1000 * distKm(at.lat, at.lng, latOf(c), lngOf(c)) }))
    .sort((a, b) => a.m - b.m);
}
/** Opens the quick cup of the cafe you are standing in, if there is one. @returns {boolean} */
function logHere() {
  const near = cafesNearYou();
  if (!near.length || near[0].m > HERE_M) return false;
  openDetail(near[0].c.id);
  openQuickCup("", near[0].m);
  return true;
}
/* "Not here?": the closest cafes on your list, and a new one */
function qcNotHere() {
  const near = cafesNearYou().slice(0, 5);
  closeSheet();
  openSheet(
    '<span class="dngrab" aria-hidden="true"></span>' +
      '<div class="dnhead"><h2 id="dns-title">Where are you?</h2><p>Closest on your list</p></div>' +
      '<div class="qcwhere">' +
      near
        .map(
          x =>
            '<button type="button" class="qcw"' +
            act("logAt", [x.c.id]) +
            ">" +
            ico("pin") +
            "<b>" +
            esc(x.c.name) +
            '</b><span class="d">' +
            esc(fmtDist(x.m / 1000)) +
            "</span></button>"
        )
        .join("") +
      '<button type="button" class="qcw new"' +
      act("logSomewhereNew") +
      ">＋ Somewhere new</button></div>"
  );
}
/** @param {string} id */
function logAt(id) {
  closeSheet();
  openDetail(id);
  openQuickCup();
}
function logSomewhereNew() {
  closeSheet();
  openForm();
}
/** The last cup of a drink called `n` here, or, for a drink new to this cafe, your usual for it anywhere.
    @param {Cafe} c @param {string} n @returns {any} */
function _qcSource(c, n) {
  const key = (n || "").trim().toLowerCase();
  const d = (c.drinks || []).find(x => (x.n || "").trim().toLowerCase() === key);
  if (d) return latestDrinkOrder(d) || {};
  const e = drinkIndex()[key];
  return e ? usualSpec(e) : {};
}
/** @param {any} o */
function _qcSpecText(o) {
  return orderOptsText(o);
}
/** What this cup starts with: last time's options, with anything printed on the receipt over them.
    @param {Cafe} c @param {string} n @param {any} st */
function _qcSpec(c, n, st) {
  return Object.assign({}, _qcSource(c, n), st && st.scan ? st.scan.opts : null);
}
/** How many cups of `n` you have logged here. @param {Cafe} c @param {string} n */
function _qcCups(c, n) {
  const key = (n || "").trim().toLowerCase();
  const d = (c.drinks || []).find(x => (x.n || "").trim().toLowerCase() === key);
  return d ? drinkOrders(d).reduce((t, o) => t + orderQty(o), 0) : 0;
}
/** @param {string} [n] a drink to start on (from the drink's own ⋯) @param {number} [here] metres away, when Log
    picked this cafe from where you are (logHere) */
function openQuickCup(n, here) {
  if (!isAdmin || !curId) return;
  const c = cafes.find(x => x.id === curId);
  if (!c) return;
  const opener = document.activeElement;
  openSheet("", opener, function () {
    _qc = null;
  });
  _qc = { n: n || "", same: true, rv: "", other: false, keepPrice: false, here: here };
  _qcRedraw();
  _qcFocus();
}
/* With a drink picked, the keyboard goes to its price; with none yet, to the sheet's title, never to a drink: a ring
   on Flat White as the sheet opened read as Flat White already chosen (design audit D8). */
function _qcFocus() {
  /* a sheet the receipt filled in is there to be checked, so it does not open the keyboard */
  const p = _qc && _qc.scan ? null : $("qc-price") || $("qc-other");
  if (p) {
    /** @type {HTMLElement} */ (p).focus({ preventScroll: true });
    return;
  }
  const t = $("dns-title");
  if (t) {
    t.setAttribute("tabindex", "-1");
    t.focus({ preventScroll: true });
  }
}
/** @param {Cafe} c */
function _qcHTML(c) {
  const st = _qc || { n: "", same: true, rv: "", other: false };
  const mine = (c.drinks || [])
    .map(function (d) {
      return {
        n: d.n,
        k: drinkOrders(d).reduce(function (t, o) {
          return t + orderQty(o);
        }, 0),
      };
    })
    .filter(function (x) {
      return (x.n || "").trim();
    })
    .sort(function (a, b) {
      return b.k - a.k;
    })
    .slice(0, 4);
  /* the drink on the receipt is one of the chips, even one new here or outside your top four */
  if (st.scan && st.n.trim() && !mine.some(x => x.n.toLowerCase() === st.n.trim().toLowerCase()))
    mine.splice(Math.min(mine.length, 3), 1, { n: st.n.trim(), k: _qcCups(c, st.n) });
  const chips =
    mine
      .map(function (x) {
        const on = !st.other && st.n.toLowerCase() === x.n.toLowerCase();
        return (
          '<button type="button" class="dntag" aria-pressed="' + on + '" data-n="' + esc(x.n) + '"' + act("qcPick", ["$data.n"]) + '>' +
          esc(x.n) + (x.k ? " <small>" + x.k + "</small>" : "") + "</button>"
        );
      })
      .join("") +
    '<button type="button" class="dntag" aria-pressed="' + st.other + '"' + act("qcOther") + '>Something else</button>';
  let body = "";
  if (st.other)
    body +=
      '<label class="dnlab" for="qc-other">Drink</label><input id="qc-other" class="dntext qcin" type="text" autocomplete="off" placeholder="What did you get?" value="' +
      esc(st.n) +
      '"' + act("qcName", ["$value"], "input") + '>';
  if (st.n.trim()) {
    const src = _qcSource(c, st.n),
      spec = _qcSpecText(_qcSpec(c, st.n, st));
    const code = String(src.pc || ccyFor(c)).toUpperCase();
    const got = st.scan ? Object.keys(st.scan.opts) : [];
    const sameLab = !got.length
      ? "Same as last time"
      : ["size", "sweet", "ice", "milk"].every(k => !src[k] || got.includes(k))
        ? "From the receipt"
        : "From the receipt and last time";
    const last = code !== "USD" && src.pl != null ? src.pl : src.p;
    /* "5" as typed last time reads as "5.00", the way money reads everywhere else (day run) */
    const scanned = st.scan && st.scan.price != null ? st.scan.price : null;
    const lastNum = st.scan && st.scan.other ? null : scanned != null ? scanned : ccyNum(last),
      lastTxt = lastNum == null ? "" : lastNum.toFixed(ccyMeta(code).dec);
    /* no last price here: a ghost guess instead, one tap to take (v122) */
    const ghost = lastTxt ? null : guessPrice(st.n, { id: c.id, code: code, at: latOf(c) != null ? { lat: latOf(c), lng: lngOf(c) } : null });
    const ghostTxt = ghost ? ghost.amount.toFixed(ccyMeta(code).dec) : "";
    if (spec)
      body +=
        '<button type="button" class="qcsame" aria-pressed="' + st.same + '"' + act("qcSame") + '><b>' +
        (st.same ? "✓ " : "") + sameLab + "</b><span>" + esc(spec) + "</span></button>";
    body +=
      '<label class="dnlab" for="qc-price">Price' + (code !== "USD" ? " (" + esc(code) + ")" : "") + "</label>" +
      '<input id="qc-price" class="dntext qcin" type="text" inputmode="decimal" autocomplete="off" placeholder="' +
      (ghost
        ? esc(ghostTxt) + '" data-ghost="' + esc(ghostTxt) + '" data-why="' + esc(ghost.why) + '" data-ph="' + esc(ccyMeta(code).sym || "") + "0.00"
        : esc(ccyMeta(code).sym || "") + "0.00") +
      '" aria-describedby="qc-say" value="' + esc(lastTxt) + '"' + act("qcPriceCtx", [], "input") + ">" +
      '<div class="qcctx" id="qc-ctx" aria-live="polite"></div>' +
      '<div class="dnq" role="group" aria-label="Would order again?"><span class="dnlab">Would order again?</span><span class="dnvs big">' +
      _verdictButtons(st.rv, true, "qcVerdict") +
      "</span></div>";
  }
  const day = (st.scan && st.scan.date) || localToday();
  const left = st.scan && st.scan.i + 1 < st.scan.rows.length;
  /* The sheet as it opens, with nothing picked yet (v144). The owner: "I'm trying to have the app simple as possible
     … you got a drink and you just want to enjoy your drink … log it and then forget about it." It had a Scan button
     by its title, a Paste link under it, the drinks, and a Save that could not be pressed. Now your usual is the one
     big button, logged in a tap as you last had it; the drinks are under it for anything else; and a receipt is
     scanned or pasted from two quiet buttons. */
  const hub = !st.scan && !st.n.trim() && !st.other;
  const td = hub && !c.wish && typeof topDrinkAt === "function" ? topDrinkAt(c) : null;
  let usual = "";
  if (td && td.d && (td.d.n || "").trim()) {
    const us = _qcSource(c, td.d.n),
      ucode = String(us.pc || ccyFor(c)).toUpperCase(),
      unum = ccyNum(ucode !== "USD" && us.pl != null ? us.pl : us.p);
    usual =
      '<button type="button" class="btn qcusual" id="qc-usual" data-n="' + esc(td.d.n) + '"' + act("qcUsual", ["$data.n"]) + "><b>" + esc(td.d.n) + " again</b>" +
      (unum == null ? "" : "<span>" + esc((ccyMeta(ucode).sym || "") + unum.toFixed(ccyMeta(ucode).dec)) + "</span>") + "</button>";
  }
  const ways =
    hub && scanOn()
      ? '<div class="qcways"><button type="button" class="btn ghost qcscan"' + act("scanSnap") + ">" + ico("camera") + "Scan a receipt</button>" +
        '<button type="button" class="btn ghost" id="qc-paste"' + act("scanPaste") + ">Paste a receipt</button></div>"
      : "";
  return (
    '<span class="dngrab" aria-hidden="true"></span>' +
    '<div class="qctop"><div class="dnhead"><h2 id="dns-title">A cup at ' + esc(c.name) + "</h2><p>" +
    (day === localToday() ? "Today, " : "") + esc(_noteDay(day)) + "</p></div>" +
    (st.scan && st.scan.rows.length > 1 ? '<span class="qcof">Cup ' + (st.scan.i + 1) + " of " + st.scan.rows.length + "</span>" : "") +
    "</div>" +
    (st.scan ? '<p class="qcfrom">' + ico("camera") + esc(st.scan.notice) + "</p>" : "") +
    /* the receipt it came from, kept in view while this cup is checked (scan.js, v140) */
    (st.scan && typeof _scanPicHTML === "function" ? _scanPicHTML() : "") +
    (st.here != null
      ? '<p class="qchere">' + ico("pin") + "You’re here · " + esc(fmtDist(st.here / 1000)) +
        '<button type="button" class="qcnot"' + act("qcNotHere") + ">Not here?</button></p>"
      : "") +
    usual +
    '<div class="dnq" role="group" aria-label="Which drink"><span class="dntags">' + chips + "</span></div>" +
    body +
    ways +
    /* with nothing picked there is nothing to save: only the way to the whole form */
    (hub
      ? '<button type="button" class="scanalt qcmore" id="qc-more"' + act("qcMore") + ">More options</button>"
      : '<div class="dnact"><button type="button" class="btn ghost"' + act("qcMore") + ">More options</button>" +
        '<button type="button" class="btn"' + act("qcSave") + (st.n.trim() ? (left ? ">Save, next cup" : ">Save cup") : " disabled>Pick a drink") + "</button></div>")
  );
}
function _qcRedraw() {
  const c = cafes.find(x => x.id === curId);
  if (!c || !_qc) return;
  const price = /** @type {HTMLInputElement|null} */ ($("qc-price"));
  const keep = price ? price.value : null;
  $("dns-panel").innerHTML = _qcHTML(c);
  /* a price you had typed survives a redraw for the same drink */
  const p2 = /** @type {HTMLInputElement|null} */ ($("qc-price"));
  if (p2 && keep != null && _qc.keepPrice) p2.value = keep;
  qcPriceCtx();
  /* the receipt's picture, drawn again with the rest, goes back to this cup's line (scan.js, v140) */
  if (typeof _scanPicAim === "function") _scanPicAim();
}
/* ---------- the price, in context ----------
   Typing $8.14 for a hojicha latte said nothing about whether that is a lot (ideas, 28 Oct). Under the price, every
   cup of drinks like this one you have priced, as dots on one line in dollars, with the one you are typing on it and a
   sentence: "Your hojicha lattes: $3.54 to $11.00, middle $7.00. 5 of 19 cost more." Drinks are alike when
   rank.js chaserFam puts them in one family and both are, or are not, lattes (a hojicha tea is not a hojicha
   latte); a drink in no family matches its own name only. Under four priced cups there is nothing to compare, so
   nothing shows. Each dot names its drink and cafe on hover, a private spot as "a private spot", as Stats does. */
/** @param {string} n */
function _priceKey(n) {
  const f = chaserFam(n);
  return f ? f + (/latte/i.test(n || "") ? " latte" : "") : "=" + normDrink(n);
}
/** Every priced cup of drinks like `n`, in dollars, and what to call them.
    @param {string} n @returns {{label: string, pts: {p: number, t: string}[]}} */
/** What to call drinks like `n`: "hojicha lattes", "coffees"; "" for a drink in no family. @param {string} n */
function _priceLabel(n) {
  const f = chaserFam(n);
  return f
    ? /latte/i.test(n || "")
      ? f === "coffee"
        ? "lattes"
        : f + " lattes"
      : { coffee: "coffees", "milk tea": "milk teas", tea: "teas" }[f] || f + " drinks"
    : "";
}
function priceKin(n) {
  const want = _priceKey(n),
    label = _priceLabel(n);
  /** @type {{p: number, t: string}[]} */
  const pts = [];
  cafes.forEach(function (c) {
    if (c.wish) return;
    (c.drinks || []).forEach(function (d) {
      if (_priceKey(d.n) !== want) return;
      drinkOrders(d).forEach(function (o) {
        const p = ccyNum(o.p);
        if (p != null && p > 0) pts.push({ p: p, t: statMoney(p) + " · " + (d.n || "") + ", " + (c.custom ? "a private spot" : c.name) });
      });
    });
  });
  return { label: label, pts: pts };
}
/* Under the price is one line that never changes size while you type (v123: the box and Save jumped as the guess's
   note came and went and the strip grew a row). With the box empty and a guess, it says where the guess comes from;
   with a price, where that price sits among like cups. The strip keeps its height either way, and the line keeps two
   lines' room whenever this drink has either to say. What fills the area depends on the drink, never on the typing. */
function qcPriceCtx() {
  const host = $("qc-ctx"),
    pin = /** @type {HTMLInputElement|null} */ ($("qc-price"));
  const c = cafes.find(x => x.id === curId);
  if (!host || !pin || !c || !_qc || !_qc.n.trim()) return;
  const kin = priceKin(_qc.n),
    known = kin.pts.length >= 4;
  /* while the box still holds what the receipt said, the line says where it came from */
  const fromScan = _qc.scan && _qc.scan.say && (_qc.scan.other || _qc.scan.price == null ? !pin.value.trim() : ccyNum(pin.value) === _qc.scan.price) ? _qc.scan.say : "";
  if (!known && !pin.dataset.ghost && !fromScan) {
    host.innerHTML = "";
    return;
  }
  const src = _qcSource(c, _qc.n),
    code = String(src.pc || ccyFor(c)).toUpperCase(),
    typed = ccyNum(pin.value),
    rate = fxRateAt(code, localToday()).rate,
    usd = typed != null && typed > 0 && rate > 0 ? typed / rate : null;
  let say = "",
    strip = "";
  if (pin.dataset.ghost && !pin.value.trim())
    say = "≈ " + fmtLocal(+pin.dataset.ghost, code) + ", " + (pin.dataset.why || "") + ". " + GHOST_HOW;
  if (fromScan) say = fromScan;
  if (known) {
    const ps = kin.pts.map(x => x.p).sort((a, b) => a - b),
      n = ps.length,
      mid = n % 2 ? ps[(n - 1) / 2] : (ps[n / 2 - 1] + ps[n / 2]) / 2;
    const more = usd == null ? 0 : ps.filter(p => p > usd + 0.004).length;
    const who = kin.label ? "Your " + kin.label : "“" + _qc.n.trim() + "”";
    strip = _priceStrip(kin.pts, usd, mid);
    if (!say)
      say =
        who + ": " + statMoney(ps[0]) + " to " + statMoney(ps[n - 1]) + ", middle " + statMoney(mid) + "." +
        (usd == null ? "" : " " + (more === 0 ? "None of " + n : more === n ? "All " + n : more + " of " + n) + " cost more.");
  }
  host.innerHTML = strip + '<p id="qc-say">' + esc(say) + "</p>";
}
/* ---------- a ghost price (v122) ----------
   Typing a price at the counter was the chore (owner, 2 Nov). An empty price box now shows a guess in grey, and
   under it where the guess comes from. Swipe across the box and the guess becomes the price, with no keyboard; a tap
   still opens the keyboard to type another (the owner's call: a tap that filled the box read as the wrong gesture).
   With a keyboard, the right arrow in the empty box takes it. Leave it and the cup saves with no price, as before:
   every saved price is one you confirmed, so guesses never feed later guesses or any average.
   The guess is the middle of real prices only (a free cup is not one), in the cup's own currency, from the first of:
   like drinks at this cafe; at least two within NEAR_MI of it; at least three anywhere. Alike is price in context's
   rule (_priceKey). It is rounded the way prices are printed: to 25¢, or to 5 in a currency without cents. A drink
   already priced here needs no guess: the quick cup brings its last price. */
/** @param {string} n a drink name @param {{id?: string, code?: string, at?: {lat: number, lng: number}|null}} ctx this
    cafe, the cup's currency, and where the cafe is @returns {{amount: number, why: string}|null} */
function guessPrice(n, ctx) {
  n = (n || "").trim();
  if (!n) return null;
  const want = _priceKey(n),
    code = (ctx.code || "USD").toUpperCase();
  /** @type {number[]} */ const here = [];
  /** @type {number[]} */ const near = [];
  /** @type {number[]} */ const far = [];
  cafes.forEach(function (c) {
    if (c.wish) return;
    const isHere = !!ctx.id && c.id === ctx.id,
      la = latOf(c),
      ln = lngOf(c);
    const isNear = !isHere && !!ctx.at && la != null && ln != null && distKm(ctx.at.lat, ctx.at.lng, la, ln) <= NEAR_MI * 1.609;
    (c.drinks || []).forEach(function (d) {
      if (_priceKey(d.n) !== want) return;
      drinkOrders(d).forEach(function (o) {
        if (String(o.pc || "USD").toUpperCase() !== code) return;
        const v = ccyNum(code === "USD" ? o.p : o.pl);
        if (v != null && v > 0) (isHere ? here : isNear ? near : far).push(v);
      });
    });
  });
  const label = _priceLabel(n) || "“" + n + "”";
  /** @param {number[]} vs */
  const mid = vs => {
    const s = vs.slice().sort((a, b) => a - b),
      k = s.length;
    return k % 2 ? s[(k - 1) / 2] : (s[k / 2 - 1] + s[k / 2]) / 2;
  };
  const step = ccyMeta(code).dec > 0 ? 0.25 : 5;
  /** @param {number[]} vs @param {string} why */
  const out = (vs, why) => ({ amount: Math.max(step, Math.round(mid(vs) / step) * step), why: why });
  if (here.length) return out(here, "like your " + label + " here");
  if (near.length >= 2) return out(near, "like your " + label + " near here");
  const all = here.concat(near, far);
  return all.length >= 3 ? out(all, "like your " + label) : null;
}
/** Show `g` as the box's ghost, and its reason in the note the box is described by; nothing when there is no guess.
    @param {HTMLInputElement|null} inp @param {{amount: number, why: string}|null} g @param {string} code */
function _setGhost(inp, g, code) {
  if (!inp) return;
  const note = $(inp.getAttribute("aria-describedby") || "");
  if (!inp.dataset.ph) inp.dataset.ph = inp.placeholder;
  if (g) {
    inp.dataset.ghost = g.amount.toFixed(ccyMeta(code).dec);
    inp.placeholder = inp.dataset.ghost;
  } else {
    delete inp.dataset.ghost;
    inp.placeholder = inp.dataset.ph;
  }
  if (note) note.textContent = g ? "≈ " + fmtLocal(g.amount, code) + ", " + g.why + ". " + GHOST_HOW : "";
  _ghostNote(inp);
}
/** A form row's note is read while the box is empty and has a guess. (The quick cup's line is qcPriceCtx's.)
    @param {HTMLInputElement} inp */
function _ghostNote(inp) {
  const note = $(inp.getAttribute("aria-describedby") || "");
  if (note && note.classList.contains("ghostnote")) note.hidden = !inp.dataset.ghost || !!inp.value.trim();
}
/** A form drink row's ghost, from its name, its currency and where the form's place is. @param {Element|null} dr */
function formGhost(dr) {
  if (!dr) return;
  const inp = /** @type {HTMLInputElement|null} */ (dr.querySelector(".dp")),
    name = /** @type {HTMLInputElement|null} */ (dr.querySelector(".dn")),
    sel = /** @type {HTMLSelectElement|null} */ (dr.querySelector(".dpc"));
  if (!inp || !name) return;
  /* The form's rows are compact (name, price, nothing else), so the reason is for a screen reader only: a line
     appearing under the price as the name was typed moved the whole form (v123). The grey guess is what shows. */
  if (!inp.getAttribute("aria-describedby")) {
    const note = document.createElement("p");
    note.className = "ghostnote sr-only";
    note.id = "gh-" + uid();
    note.hidden = true;
    (dr.querySelector(".priceline") || dr).appendChild(note);
    inp.setAttribute("aria-describedby", note.id);
  }
  const code = sel ? sel.value : ccyFor({ cc: formCC, ccy: formCcy });
  _setGhost(inp, guessPrice(name.value, { id: editId || "", code: code, at: picked }), code);
}
function formGhosts() {
  document.querySelectorAll("#f-drinks .dr").forEach(formGhost);
}
const GHOST_HOW = "Swipe across the price to use it.";
/* how far a finger travels across the box, mostly sideways, before it counts as a swipe rather than a tap */
const GHOST_SWIPE_PX = 40;
/** @param {any} el @returns {el is HTMLInputElement} an empty box with a guess in it */
function _ghostBox(el) {
  return el instanceof HTMLInputElement && !!el.dataset.ghost && !el.value.trim();
}
/** The guess becomes the box's price, as if typed, so the rate, the note and price in context follow. @param {HTMLInputElement} el */
function _takeGhost(el) {
  el.value = el.dataset.ghost || "";
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
/** @type {{el: HTMLInputElement, x: number, y: number, id: number}|null} */
let _ghostSwipe = null;
document.addEventListener("pointerdown", function (e) {
  if (!_ghostBox(e.target)) return;
  const el = /** @type {HTMLInputElement} */ (e.target);
  _ghostSwipe = { el: el, x: e.clientX, y: e.clientY, id: e.pointerId };
  /* the finger may leave the box on the way; the end of the swipe still belongs to it */
  try {
    el.setPointerCapture(e.pointerId);
  } catch (err) {
    warn("form.js ghost capture", err);
  }
});
document.addEventListener("pointerup", function (e) {
  const s = _ghostSwipe;
  _ghostSwipe = null;
  if (!s || e.pointerId !== s.id || !_ghostBox(s.el)) return;
  const dx = e.clientX - s.x,
    dy = e.clientY - s.y;
  if (Math.abs(dx) >= GHOST_SWIPE_PX && Math.abs(dy) <= Math.abs(dx) / 2) _takeGhost(s.el);
});
document.addEventListener("pointercancel", function () {
  _ghostSwipe = null;
});
document.addEventListener("keydown", function (e) {
  if (e.key === "ArrowRight" && _ghostBox(e.target)) {
    e.preventDefault();
    _takeGhost(/** @type {HTMLInputElement} */ (e.target));
  }
});
document.addEventListener("input", function (e) {
  const el = e.target;
  if (!(el instanceof HTMLInputElement)) return;
  if (el.dataset.ghost !== undefined || el.dataset.ph !== undefined) _ghostNote(el);
  if (el.classList.contains("dn") && el.closest("#f-drinks")) formGhost(el.closest(".dr"));
});
/** One line of dots, one per priced cup, and the price being typed as an orange dot with its amount above it. The
    sentence under it carries the range and the middle, so the strip needs no axis labels of its own.
    @param {{p: number, t: string}[]} pts @param {number|null} usd @param {number} mid */
function _priceStrip(pts, usd, mid) {
  const W = 300,
    l = 8,
    r = 8;
  const all = pts.map(x => x.p).concat(usd != null ? [usd] : []);
  const lo = Math.floor(Math.min.apply(null, all)),
    hi = Math.max(lo + 1, Math.ceil(Math.max.apply(null, all)));
  const X = p => l + ((p - lo) / (hi - lo)) * (W - l - r);
  /* equal prices (within 6px) stack upward, 9px apart, so every cup stays a dot of its own; the strip is as tall as
     its tallest stack, and the amount being typed sits under the line */
  const seen = {};
  const dots = pts
    .slice()
    .sort((a, b) => a.p - b.p)
    .map(function (x) {
      const cx = X(x.p),
        k = Math.round(cx / 6);
      /* five high at most: a twelfth Flat White at $5.00 sits on the fifth, and its title still names it */
      return { cx: cx, o: Math.min(4, (seen[k] = (seen[k] || 0) + 1) - 1), t: x.t };
    });
  const y = 10 + 9 * Math.max.apply(null, dots.map(d => d.o)),
    H = y + 24; /* room for the amount under the line whether or not one is typed, so typing never grows the strip */
  let s =
    '<line class="qcs-axis" x1="' + l + '" x2="' + (W - r) + '" y1="' + y + '" y2="' + y + '"/>' +
    '<line class="qcs-mid" x1="' + X(mid).toFixed(1) + '" x2="' + X(mid).toFixed(1) + '" y1="2" y2="' + (y + 6) + '"/>';
  dots.forEach(function (d) {
    s += '<circle class="qcs-dot" cx="' + d.cx.toFixed(1) + '" cy="' + (y - d.o * 9) + '" r="4"><title>' + esc(d.t) + "</title></circle>";
  });
  if (usd != null) {
    const ux = X(usd);
    s +=
      '<circle class="qcs-me" cx="' + ux.toFixed(1) + '" cy="' + y + '" r="5.5"><title>This cup: ' + statMoney(usd) + "</title></circle>" +
      '<text class="qcs-me-t" x="' + Math.max(22, Math.min(W - 22, ux)).toFixed(1) + '" y="' + (y + 20) + '">' + statMoney(usd) + "</text>";
  }
  return '<svg class="qcs" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + pts.length + " priced cups on a line from " +
    statMoney(lo) + " to " + statMoney(hi) + (usd != null ? ", this one at " + statMoney(usd) : "") + '">' + s + "</svg>";
}
/** @param {string} n */
function qcPick(n) {
  if (!_qc) return;
  _qc.n = n;
  _qc.other = false;
  _qc.same = true;
  _qc.keepPrice = false;
  _qcRedraw();
  _qcFocus();
}
/** Your usual, again: logged in one tap as you last had it, at what it last cost (v144). @param {string} n */
function qcUsual(n) {
  if (!_qc || !String(n || "").trim()) return;
  _qc.n = n;
  _qc.other = false;
  _qc.same = true;
  _qc.keepPrice = false;
  /* drawn once with the drink picked, so its price is in the box as Save reads it */
  _qcRedraw();
  qcSave();
}
function qcOther() {
  if (!_qc) return;
  _qc.other = true;
  _qc.n = "";
  _qc.keepPrice = false;
  _qcRedraw();
  _qcFocus();
}
/* typing a name redraws what depends on it (the usual, the Save button) without taking the cursor out of the box */
let _qcT = 0;
/** @param {string} v */
function qcName(v) {
  if (!_qc) return;
  _qc.n = v;
  clearTimeout(_qcT);
  _qcT = setTimeout(function () {
    if (!_qc) return;
    const box = /** @type {HTMLInputElement|null} */ ($("qc-other"));
    const pos = box ? box.selectionStart : null;
    _qc.keepPrice = false;
    _qcRedraw();
    const nb = /** @type {HTMLInputElement|null} */ ($("qc-other"));
    if (nb) {
      nb.focus({ preventScroll: true });
      if (pos != null) nb.setSelectionRange(pos, pos);
    }
  }, 250);
}
function qcSame() {
  if (!_qc) return;
  _qc.same = !_qc.same;
  _qc.keepPrice = true;
  _qcRedraw();
  const b = /** @type {HTMLElement|null} */ (document.querySelector(".qcsame"));
  if (b) b.focus();
}
/** @param {string} v */
function qcVerdict(v) {
  if (!_qc) return;
  _qc.rv = _qc.rv === v ? "" : v;
  _qc.keepPrice = true;
  _qcRedraw();
  const b = /** @type {HTMLElement|null} */ ($("dns-panel").querySelector(".dnv." + v));
  if (b) b.focus();
}
/** One cup put on a cafe's record, under its drink or as a new one, and the cafe taken off the wishlist: logging a
    drink is the visit. Not saved: the caller saves once (qcSave here; scan.js for a receipt finished later).
    @param {Cafe} c @param {string} n @param {any} o the cup */
function qcPut(c, n, o) {
  let d = (c.drinks || []).find(x => (x.n || "").trim().toLowerCase() === n.toLowerCase());
  if (d) {
    const orders = drinkOrders(d);
    orders.forEach(function (x) {
      if (!x.id) x.id = uid();
    });
    orders.push(o);
    d.orders = orders;
  } else {
    d = { n: n, orders: [o] };
    c.drinks = (c.drinks || []).concat([d]);
  }
  syncDrinkSummary(d);
  if (c.wish) c.wish = false;
  c.updated = new Date().toISOString();
}
function qcSave() {
  const c = cafes.find(x => x.id === curId);
  if (!c || !_qc || !_qc.n.trim()) return;
  const n = _qc.n.trim();
  const scan = _qc.scan;
  const today = (scan && scan.date) || localToday();
  const src = _qcSpec(c, n, _qc);
  const code = String(src.pc || ccyFor(c)).toUpperCase();
  const price = /** @type {HTMLInputElement|null} */ ($("qc-price"));
  /** @type {any} */
  const o = Object.assign({ id: uid(), date: today }, priceFields(price ? price.value : "", code, 0, today));
  if (!o.p) delete o.p;
  if (_qc.same)
    ["size", "sweet", "ice", "milk"].forEach(function (k) {
      if (src[k]) o[k] = src[k];
    });
  if (_qc.rv) o.reorder = _qc.rv;
  qcPut(c, n, o);
  saveCafe(c.id);
  const nextCup = scan && scan.i + 1 < scan.rows.length;
  /* with more of the receipt to come its picture goes on to the next cup, so this sheet's closing does not let it go
     (scan.js, v140) */
  const pic = nextCup && typeof _scanPicAside === "function" ? _scanPicAside() : null;
  closeSheet();
  if (pic) _scanPicBack(pic);
  try {
    renderMarkers();
    renderList();
  } catch (e) {
    warn("form.js quick cup", e);
  }
  toast("Logged " + n);
  /* the comparison waits for the last cup of a receipt */
  try {
    if (!nextCup) chaserArm(c.id);
  } catch (e) {
    _chaser = null;
    warn("form.js chaserArm", e);
  }
  openDetail(c.id);
  if (nextCup) _scanCups(scan.rows, scan.i + 1, scan.date, scan.other);
}
/* the whole form, with this cup already in it, for anything the sheet does not have */
function qcMore() {
  const c = cafes.find(x => x.id === curId);
  if (!c) return;
  const n = _qc ? _qc.n.trim() : "";
  const scan = _qc && _qc.scan;
  const src = n ? _qcSpec(c, n, _qc) : {};
  const price = /** @type {HTMLInputElement|null} */ ($("qc-price"));
  const amt = price ? price.value : "";
  const rv = _qc ? _qc.rv : "";
  const day = (scan && scan.date) || localToday();
  const ccy = String(src.pc || ccyFor(c)).toUpperCase();
  const asLocal = /** @param {string} a */ a => (src.pc ? { pc: src.pc, pl: a } : scan && ccy !== "USD" ? { pc: ccy, pl: a } : null);
  /* a cup from a receipt takes the receipt's picture on to the form with it (scan.js, v140) */
  const pic = scan && n && typeof _scanPicAside === "function" ? _scanPicAside() : null;
  closeSheet();
  if (!n) {
    logDrinkHere();
    return;
  }
  openForm(c.id);
  if (pic) {
    _scanPicBack(pic);
    _scanPicShow();
  }
  if ($("f-wish") && $("f-wish").checked) {
    $("f-wish").checked = false;
    syncWishMode();
    syncMore(false);
  }
  setTimeout(function () {
    const row = addDrinkRow(n, amt, day, src.sweet, src.ice, src.size, rv, false, src.milk, 1, asLocal(amt));
    /* the rest of the receipt comes along, so leaving the sheet does not lose those cups */
    if (scan)
      scan.rows.slice(scan.i + 1).forEach(function (x) {
        const a = x.price != null && !scan.other ? x.price.toFixed(ccyMeta(ccy).dec) : "";
        addDrinkRow(x.n, a, day, x.sweet, x.ice, x.size, "", false, x.milk, 1, a ? asLocal(a) : null);
      });
    activateDrinkRow(row);
    row.scrollIntoView({ block: "start" });
  }, 140);
}

/* ---------- Tidy up ----------
   Seventeen visited cafes had no drink, sixteen no verdict, thirty-two no price and twenty no date, and each gap makes
   a cafe page or a stat thinner. Settings counts them, and each count opens a sheet that walks the gaps one cafe at
   a time: answer, Skip (asks again next time) or I don't remember (never asks about that one again, on this
   device). */
const TIDY_SKIP_KEY = "cafemap.tidyskip";
const TIDY_KINDS = [
  ["drink", "no drink"],
  ["rating", "no verdict"],
  ["price", "no price"],
  ["date", "no date"],
];
/** @returns {Record<string, string[]>} */
function _tidySkips() {
  try {
    return JSON.parse(localStorage.getItem(TIDY_SKIP_KEY) || "{}") || {};
  } catch (e) {
    return {};
  }
}
/** @param {Cafe} c @param {string} k */
function tidyNeeds(c, k) {
  if (c.wish) return false;
  const ds = c.drinks || [];
  if (k === "drink") return !ds.length;
  if (k === "rating") return !c.rating;
  if (k === "price")
    return (
      ds.length > 0 &&
      ds.every(function (d) {
        return !_priceGiven(latestDrinkOrder(d));
      })
    );
  if (k === "date")
    return (
      ds.length > 0 &&
      ds.every(function (d) {
        return drinkOrders(d).every(function (o) {
          return !o.date;
        });
      })
    );
  return false;
}
/** @param {string} k */
function tidyQueue(k) {
  const never = _tidySkips()[k] || [];
  return cafes.filter(function (c) {
    return tidyNeeds(c, k) && never.indexOf(c.id) < 0;
  });
}
function renderTidyCard() {
  const g = $("tidy-grid");
  if (!g) return;
  const counts = TIDY_KINDS.map(function (t) {
    return [t[0], t[1], tidyQueue(t[0]).length];
  });
  const any = counts.some(function (x) {
    return x[2];
  });
  g.innerHTML = any
    ? counts
        .map(function (x) {
          return (
            '<button type="button" class="tidyb"' + (x[2] ? "" : " disabled") + act("openTidy", [x[0]]) + "><b>" + x[2] + "</b><span>" + x[1] + "</span></button>"
          );
        })
        .join("")
    : '<p class="setnote">Nothing missing. Every visited cafe has a drink, a verdict, a price and a date.</p>';
}
/** @type {{k:string, skipped:string[], done:number}|null} */
let _tidy = null;
/** @param {string} k */
function openTidy(k) {
  if (!isAdmin) return;
  const opener = document.activeElement;
  openSheet("", opener, function () {
    _tidy = null;
    renderTidyCard();
  });
  _tidy = { k: k, skipped: [], done: 0 };
  _tidyRedraw();
}
function _tidyNext() {
  if (!_tidy) return null;
  const sk = _tidy.skipped;
  return (
    tidyQueue(_tidy.k).filter(function (c) {
      return sk.indexOf(c.id) < 0;
    })[0] || null
  );
}
function _tidyHTML() {
  if (!_tidy) return "";
  const t = _tidy,
    k = t.k,
    label = (TIDY_KINDS.filter(x => x[0] === k)[0] || ["", ""])[1];
  const c = _tidyNext();
  if (!c)
    return (
      '<span class="dngrab" aria-hidden="true"></span><div class="dnhead"><h2 id="dns-title">All done</h2><p>' +
      (t.done ? t.done + " filled in. " : "") + "Nothing left with " + label + ".</p></div>" +
      '<button type="button" class="btn"' + act("closeSheet") + '>Close</button>'
    );
  const left = tidyQueue(k).filter(function (x) {
    return t.skipped.indexOf(x.id) < 0;
  }).length;
  /** @type {string} */
  let q;
  /** @type {string} */
  let body;
  if (k === "drink") {
    q = "What did you have?";
    body =
      '<span class="dntags">' +
      topUsuals(drinkIndex(), 4)
        .map(function (e) {
          return '<button type="button" class="dntag" data-n="' + esc(e.n) + '"' + act("tidyDrink", ["$data.n"]) + '>' + esc(e.n) + "</button>";
        })
        .join("") +
      "</span>" +
      '<label class="dnlab" for="tidy-other">Something else</label><input id="tidy-other" class="dntext qcin" type="text" autocomplete="off" placeholder="Drink name">' +
      '<button type="button" class="btn"' + act("tidyDrinkOther") + ">Add drink</button>";
  } else if (k === "rating") {
    q = "How was it?";
    body =
      '<span class="dnvs big">' +
      BUCKETS.map(function (b) {
        return '<button type="button" class="dnv"' + act("tidyRate", [b[0]]) + "><span>" + esc(b[2]) + "</span></button>";
      }).join("") +
      "</span>";
  } else if (k === "price") {
    q = "What did it cost?";
    const code = ccyFor(c);
    body =
      (c.drinks || [])
        .slice(0, 3)
        .map(function (d, i) {
          return (
            '<label class="dnlab" for="tidy-p' + i + '">' + esc(d.n) + '</label><input id="tidy-p' + i + '" class="dntext qcin" data-n="' + esc(d.n) +
            '" type="text" inputmode="decimal" autocomplete="off" placeholder="' + esc(ccyMeta(code).sym || "") + '0.00">'
          );
        })
        .join("") + '<button type="button" class="btn"' + act("tidyPrices") + '>Save prices</button>';
  } else {
    q = "When did you go?";
    body =
      '<input id="tidy-date" class="dntext qcin" type="date" max="' + localToday() + '" aria-label="Visit date">' +
      '<button type="button" class="btn"' + act("tidyDate") + '>Save date</button>';
  }
  return (
    '<span class="dngrab" aria-hidden="true"></span>' +
    '<div class="dnhead"><p>Tidy up · ' + left + " with " + label + '</p><h2 id="dns-title">' + esc(c.name) + "</h2><p>" + esc(c.area || "") + "</p></div>" +
    '<span class="dnlab">' + q + "</span>" +
    body +
    '<div class="dnact"><button type="button" class="btn ghost"' + act("tidySkip", [false]) + '>Skip</button><button type="button" class="btn ghost"' + act("tidySkip", [true]) + '>I don’t remember</button></div>'
  );
}
function _tidyRedraw() {
  $("dns-panel").innerHTML = _tidyHTML();
  const f = /** @type {HTMLElement|null} */ ($("dns-panel").querySelector("input, button"));
  if (f) f.focus({ preventScroll: true });
}
/** @param {(c: Cafe) => boolean} change returns false when nothing was written */
function _tidyWrite(change) {
  const c = _tidyNext();
  if (!c || !_tidy) return;
  if (change(c) === false) return;
  c.updated = new Date().toISOString();
  saveCafe(c.id);
  _tidy.done++;
  _tidyRedraw();
}
/* "Add drink" with the name typed in Something else */
function tidyDrinkOther() {
  const el = /** @type {HTMLInputElement|null} */ ($("tidy-other"));
  tidyDrink(el ? el.value : "");
}
/** @param {string} n */
function tidyDrink(n) {
  n = String(n || "").trim();
  if (!n) return;
  _tidyWrite(function (c) {
    /** @type {Drink} */
    const d = { n: n, orders: [{ id: uid() }] };
    syncDrinkSummary(d);
    c.drinks = (c.drinks || []).concat([d]);
    return true;
  });
}
/** @param {string} k loved | fine | meh */
function tidyRate(k) {
  _tidyWrite(function (c) {
    c.rating = bucketRating(k);
    return true;
  });
}
function tidyPrices() {
  _tidyWrite(function (c) {
    const code = ccyFor(c);
    let any = false;
    [].slice.call(document.querySelectorAll("#dns-panel input[data-n]")).forEach(function (/** @type {HTMLInputElement} */ inp) {
      const v = inp.value.trim();
      if (!v) return;
      const d = (c.drinks || []).find(x => x.n === inp.dataset.n);
      if (!d) return;
      const orders = drinkOrders(d).sort(function (a, b) {
        return (a.date || "").localeCompare(b.date || "");
      });
      orders.forEach(function (x) {
        if (!x.id) x.id = uid();
      });
      const o = orders[orders.length - 1];
      Object.assign(o, priceFields(v, code, 0, o.date || localToday()));
      d.orders = orders;
      syncDrinkSummary(d);
      any = true;
    });
    return any;
  });
}
function tidyDate() {
  const inp = /** @type {HTMLInputElement|null} */ ($("tidy-date"));
  const v = inp ? inp.value : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
  _tidyWrite(function (c) {
    (c.drinks || []).forEach(function (d) {
      const orders = drinkOrders(d);
      orders.forEach(function (o) {
        if (!o.id) o.id = uid();
        if (!o.date) o.date = v;
      });
      d.orders = orders;
      syncDrinkSummary(d);
    });
    return true;
  });
}
/** @param {boolean} forever */
function tidySkip(forever) {
  const c = _tidyNext();
  if (!c || !_tidy) return;
  if (forever) {
    const s = _tidySkips();
    (s[_tidy.k] = s[_tidy.k] || []).push(c.id);
    try {
      localStorage.setItem(TIDY_SKIP_KEY, JSON.stringify(s));
    } catch (e) {
      warn("form.js tidy", e);
    }
  } else _tidy.skipped.push(c.id);
  _tidyRedraw();
}
