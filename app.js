(() => {
  "use strict";
  const BID = window.BOOK_ID, BK = window.BOOKS[BID];   // web/books.js
  const D = BK.data();
  const OV = D.o;            // [adhyay/भाग, shloka/अभंग, ovi/चरण, text, page]
  const WORDS = D.w;         // [word, [oviIdx...]]
  const $ = (id) => document.getElementById(id);
  const DIG = "०१२३४५६७८९";
  const dev = (s) => String(s).replace(/\d/g, (d) => DIG[d]);
  const refOf = (o) => dev(BK.ref(o));
  const NSEC = BK.secNames.length - 1;                  // 18 अध्याय / 5 भाग
  const SK = (k) => (BK.store === "dny" ? "dny-" : BK.store + "-") + k;   // localStorage key per book

  // ---------- book: titles, labels, selector ----------
  document.body.dataset.book = BID;
  document.title = `${BK.title} ${BK.suchi}`;
  $("btitle").textContent = BK.title;
  $("secTab").textContent = BK.sec;
  $("adhNo").placeholder = BK.jump;
  $("adhQ").placeholder = `${BK.sec}ात शोधा…`;
  const SN = D.sn || {}, SHL = D.shl || {};            // दासबोध: समास names, श्लोक printed after an ओवी
  const BYS = D.by || {}, GL = D.gl || {};             // भजनसंग्रह: अभंग → saint, अभंग → "tukaram:1.1531"
  const subLabel = (o) => `${BK.sub} ${dev(o[1])}` + (SN[`${o[0]}.${o[1]}`] ? ` · ${SN[`${o[0]}.${o[1]}`]}` : "") +
    (BYS[o[1]] ? ` · ${BYS[o[1]]}` : "");
  if (BK.byAbhang) {
    const L = BK.labels || { chips: "या चरणातील शब्द", inAdh: "अभंग पहा", inAdhT: "हा चरण त्याच्या अभंगासह पहा",
      copy: "चरण व संदर्भ कॉपी करा" };
    $("chipsHead").textContent = L.chips; $("inAdhL").textContent = L.inAdh;
    $("inAdh").title = L.inAdhT; $("emptyU").textContent = BK.unit;
    $("copy").title = L.copy;
  }
  $("samples").innerHTML = "उदा. " + BK.sample.map((w) => `<a href="#w=${w}">${w}</a>`).join(" · ");
  $("bookSel").innerHTML = Object.entries(window.BOOKS).map(([id, b]) =>
    `<option value="${id}"${id === BID ? " selected" : ""}>${b.title}</option>`).join("");
  $("bookSel").onchange = (e) => { location.hash = "b=" + e.target.value; location.reload(); };

  // ---------- lookups ----------
  const wIndex = new Map(WORDS.map((w, i) => [w[0], i]));
  const oviWords = OV.map(() => []);
  WORDS.forEach((w, i) => w[1].forEach((o) => oviWords[o].push(i)));

  // loose roman key for each word (lossy, for "atma"-style search)
  const V = { "अ":"a","आ":"a","इ":"i","ई":"i","उ":"u","ऊ":"u","ऋ":"ru","ए":"e","ऐ":"ai","ओ":"o","औ":"au",
    "ा":"a","ि":"i","ी":"i","ु":"u","ू":"u","ृ":"ru","े":"e","ै":"ai","ो":"o","ौ":"au","ं":"n","ः":"h","ॐ":"om" };
  const C = { "क":"k","ख":"kh","ग":"g","घ":"gh","ङ":"n","च":"ch","छ":"chh","ज":"j","झ":"jh","ञ":"n",
    "ट":"t","ठ":"th","ड":"d","ढ":"dh","ण":"n","त":"t","थ":"th","द":"d","ध":"dh","न":"n","प":"p","फ":"ph",
    "ब":"b","भ":"bh","म":"m","य":"y","र":"r","ल":"l","व":"v","श":"sh","ष":"sh","स":"s","ह":"h","ळ":"l" };
  function roman(w) {
    let out = "";
    for (let i = 0; i < w.length; i++) {
      const ch = w[i], nx = w[i + 1];
      if (C[ch]) { out += C[ch]; if (nx !== "्" && !V[nx] ) out += "a"; }
      else if (V[ch]) out += V[ch];
    }
    return loose(out);
  }
  function loose(s) {
    return s.toLowerCase().replace(/w/g, "v").replace(/ee/g, "i").replace(/oo/g, "u")
      .replace(/([aeiou])\1+/g, "$1").replace(/a(?=$)/, "").replace(/[^a-z]/g, "");
  }
  let romanKeys = null;
  const isRoman = (s) => /^[a-z\s]+$/i.test(s);

  // ---------- state ----------
  let view = WORDS.map((_, i) => i);     // word indices currently listed
  let curWord = -1, curOvi = -1;
  let bookmarks = [];
  try { bookmarks = JSON.parse(localStorage.getItem(SK("bm")) || "[]"); } catch (e) {}
  const saveBm = () => { try { localStorage.setItem(SK("bm"), JSON.stringify(bookmarks)); } catch (e) {} };

  const nAbh = BK.byAbhang ? ` · ${new Set(OV.map((o) => o[0] + "." + o[1])).size.toLocaleString("mr-IN")} ${BK.subs || BK.sub}` : "";
  $("stats").textContent = $("setStats").textContent = `${D.entries.toLocaleString("mr-IN")} नोंदी · ${WORDS.length.toLocaleString("mr-IN")} शब्द${nAbh} · ${OV.length.toLocaleString("mr-IN")} ${BK.units}`;

  // ---------- virtual word list ----------
  const ROW = 38, list = $("wlist"), spacer = $("wspacer");
  const pool = [];
  function renderList() {
    spacer.style.height = view.length * ROW + "px";
    const top = list.scrollTop, h = list.clientHeight;
    const first = Math.max(0, Math.floor(top / ROW) - 5);
    const last = Math.min(view.length, Math.ceil((top + h) / ROW) + 5);
    let k = 0;
    for (let i = first; i < last; i++, k++) {
      let el = pool[k];
      if (!el) {
        el = document.createElement("div"); el.className = "wrow";
        el.innerHTML = '<span class="w"></span><span class="c"></span>';
        list.appendChild(el); pool.push(el);
      }
      const wi = view[i], w = WORDS[wi];
      el.style.top = i * ROW + "px"; el.style.display = "";
      el.dataset.wi = wi;
      el.firstChild.textContent = w[0];
      el.lastChild.textContent = dev(w[1].length);
      el.classList.toggle("on", wi === curWord);
    }
    for (; k < pool.length; k++) pool[k].style.display = "none";
    $("listInfo").textContent = `${dev(view.length)} शब्द`;
  }
  list.addEventListener("scroll", () => requestAnimationFrame(renderList));
  window.addEventListener("resize", renderList);
  list.addEventListener("click", (e) => {
    const r = e.target.closest(".wrow"); if (!r) return;
    if (isNarrow()) setSide(true, false);              // phone: fold the list, the ओवी gets the screen
    openWord(+r.dataset.wi);
  });

  // ---------- search ----------
  function filter(q) {
    q = q.trim();
    const contains = $("mode").checked;
    if (!q) view = WORDS.map((_, i) => i);
    else if (isRoman(q)) {
      romanKeys = romanKeys || WORDS.map((w) => roman(w[0]));
      const k = loose(q);
      view = [];
      romanKeys.forEach((r, i) => { if (contains ? r.includes(k) : r.startsWith(k)) view.push(i); });
    } else {
      view = [];
      WORDS.forEach((w, i) => { if (contains ? w[0].includes(q) : w[0].startsWith(q)) view.push(i); });
    }
    list.scrollTop = 0; renderList();
  }
  let t;
  $("q").addEventListener("input", (e) => { clearTimeout(t); t = setTimeout(() => filter(e.target.value), 120); });
  $("mode").addEventListener("change", () => filter($("q").value));
  $("q").addEventListener("keydown", (e) => { if (e.key === "Enter" && view.length) openWord(view[0]); });

  // ---------- text search (header box): every unit that has all the words typed ----------
  // Spelling-tolerant: ं ँ ़ ऽ and the virama are dropped, ी→ि, ू→ु (तें/ते, विठ्ठल/विठठल, जीव/जिव).
  // With "सर्व ग्रंथ" ticked it searches every book: their data files are loaded on first use.
  const fold = (x) => x.replace(/[\u200c\u200d]/g, "").replace(/[ंँ़ऽ्]/g, "").replace(/ी/g, "ि").replace(/ू/g, "ु")
    .replace(/[।॥|,.!?;:'"“”‘’()\[\]\-–—]/g, " ").replace(/\s+/g, " ").trim();
  const BIDS = Object.keys(window.BOOKS), BORDER = [BID, ...BIDS.filter((x) => x !== BID)];
  const FOLDS = {}, ROMS = {};
  let curSearch = null, showAll = false, allLoaded = false;
  // the searched words, marked where an ओवी opens (reader, ग्रंथ वाचन) until a word is chosen or the box is emptied
  let hlSearch = null, bookStale = false;
  const setHl = (x) => { hlSearch = x; bookStale = true; };
  function searchToks(q) {
    const rom = isRoman(q);
    return { rom, toks: rom ? q.split(/\s+/).map(loose).filter(Boolean) : fold(q).split(" ").filter(Boolean) };
  }
  const bookOV = (id) => (id === BID ? OV : ((window.BOOKS[id].data() || {}).o || null));
  const refIn = (id, o) => (id === BID ? refOf(o) : dev(window.BOOKS[id].ref(o)));
  function loadAllBooks() {                          // the data file of every other book (no meanings)
    const need = BIDS.filter((id) => id !== BID && !bookOV(id));
    return Promise.all(need.map((id) => new Promise((done) => {
      const sc = document.createElement("script");
      sc.src = window.BOOKS[id].files[0]; sc.onload = sc.onerror = done;
      document.head.appendChild(sc);
    })));
  }
  function searchBook(id, toks, rom) {               // → [rank, position, oi]
    const ov = bookOV(id); if (!ov) return [];
    const hay = rom ? (ROMS[id] = ROMS[id] || ov.map((o) => o[3].split(/\s+/).map(roman).join(" ")))
      : (FOLDS[id] = FOLDS[id] || ov.map((o) => fold(o[3])));
    const phrase = toks.join(" "), inOrder = new RegExp(toks.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*"));
    const hits = [];
    for (let i = 0; i < hay.length; i++) {
      const h = hay[i];
      if (!toks.every((t) => h.includes(t))) continue;
      hits.push([h.includes(phrase) ? 0 : inOrder.test(h) ? 1 : 2, id === BID ? POS.get(i) : i, i]);   // phrase, in order, any order
    }
    return hits;
  }
  async function textSearch(q, { popup = true, all = $("tsAll").checked } = {}) {
    q = q.trim(); if (!q) return;
    const { rom, toks } = searchToks(q);
    if (!toks.length) return;
    setHl({ toks, rom });
    curWord = -1; showAll = false; renderList();
    $("pword").textContent = `“${q}”`; popText(true);
    if (document.activeElement !== $("pq")) $("pq").value = q;
    $("pother").hidden = true;
    if (all && !allLoaded) {
      $("pinfo").textContent = "सर्व ग्रंथ उघडत आहे…"; $("plist").innerHTML = ""; $("adh").innerHTML = "";
      $("saint").hidden = true; $("pmore").hidden = true;
      if (popup && !pop.open) pop.showModal();
      await loadAllBooks(); allLoaded = true;
    }
    const hits = [];
    for (const id of all ? BORDER : [BID])
      for (const [r, pos, oi] of searchBook(id, toks, rom)) hits.push([r, BORDER.indexOf(id), pos, id, oi]);
    hits.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    curSearch = { q, toks, rom, all, res: hits.map((h) => [h[3], h[4]]) };
    const res = curSearch.res;
    if (all) {                                        // the filter lists books
      const per = {}; res.forEach(([b]) => (per[b] = (per[b] || 0) + 1));
      const bs = BORDER.filter((b) => per[b]);
      $("pinfo").textContent = res.length ? `${dev(res.length)} ठिकाणी · ${dev(bs.length)} ग्रंथांत`
        : "काही सापडले नाही — शब्दांचे स्पेलिंग किंवा कमी शब्द वापरून पहा.";
      $("adh").innerHTML = `<option value="">सर्व ग्रंथ</option>` +
        bs.map((b) => `<option value="${b}">${window.BOOKS[b].title} (${dev(per[b])})</option>`).join("");
      $("saint").hidden = true; $("saint").value = "";
    } else {
      const ois = res.map((x) => x[1]), secs = [...new Set(ois.map((o) => OV[o][0]))].sort((a, b) => a - b);
      $("pinfo").textContent = res.length ? `${dev(res.length)} ${BK.units} · ${dev(secs.length)} ${BK.secs}`
        : "काही सापडले नाही — शब्दांचे स्पेलिंग किंवा कमी शब्द वापरून पहा.";
      $("adh").innerHTML = `<option value="">सर्व ${BK.sec}</option>` +
        secs.map((a) => `<option value="${a}">${BK.sec} ${dev(a)}${BK.byAbhang ? " · " + BK.secNames[a] : ""}</option>`).join("");
      const saints = [...new Set(ois.map((o) => BYS[OV[o][1]]).filter(Boolean))];
      const nOf = (x) => ois.filter((o) => BYS[OV[o][1]] === x).length;
      saints.sort((x, y) => (x === "इतर") - (y === "इतर") || nOf(y) - nOf(x));
      $("saint").hidden = !saints.length;
      $("saint").innerHTML = `<option value="">सर्व संत</option>` + saints.map((x) => `<option value="${x}">${x} (${dev(nOf(x))})</option>`).join("");
    }
    fillPop();
    if (popup && !pop.open) pop.showModal();
    setHash();
  }
  // mark every word of the text that holds one of the searched words
  function highlightAll(text, { toks, rom }) {
    return text.split(/(\s+)/).map((p) => {
      const k = rom ? roman(p) : fold(p);
      return p.trim() && k && toks.some((t) => k.includes(t)) ? `<mark>${esc(p)}</mark>` : esc(p);
    }).join("");
  }
  $("tsForm").addEventListener("submit", (e) => { e.preventDefault(); clearTimeout(liveT); textSearch($("ts").value); });
  // search while typing: in the top box, then (once the results open) in the box at the top of the results
  let liveT;
  function popText(on) { $("pword").hidden = on; $("pq").hidden = !on; }
  function liveSearch(v) {
    clearTimeout(liveT);
    liveT = setTimeout(async () => {
      const q = v.trim();
      if (!q) { setHl(null); if (curSearch && pop.open) { $("plist").innerHTML = ""; $("pinfo").textContent = ""; $("pmore").hidden = true; } return; }
      if ([...q.replace(/\s/g, "")].length < 2) return;
      const fromTop = document.activeElement === $("ts");
      await textSearch(v);
      if (fromTop && pop.open) {                       // carry on typing in the results' own box
        const pq = $("pq"); pq.value = v; pq.focus(); pq.setSelectionRange(v.length, v.length);
      }
    }, 300);
  }
  // phone शब्दसूची: the top box is the only box — typing filters the word list, Enter / 📜 searches the ओव्या
  $("ts").addEventListener("input", (e) => {
    const m = boxFor(), v = e.target.value;
    if (!m) return liveSearch(v);
    clearTimeout(liveT);
    if (m === "adhyay") {                              // phone अध्याय: filter the open अध्याय
      $("adhQ").value = v;
      clearTimeout(at); at = setTimeout(() => { renderAdhyay(); syncAdhyay(curOvi); }, 150);
      return;
    }
    setSide(false, false); $("q").value = v;
    clearTimeout(t); t = setTimeout(() => filter(v), 120);
  });
  $("ts").addEventListener("focus", () => { if (boxFor() === "words") setSide(false, false); });
  const wholeBook = () => { const v = $("ts").value; if (v.trim()) textSearch(v); else $("ts").focus(); };
  $("tsBook").onclick = wholeBook;
  $("pq").addEventListener("input", (e) => { $("ts").value = e.target.value; liveSearch(e.target.value); });
  $("pq").addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); clearTimeout(liveT); textSearch($("pq").value); }
    if (e.key === "Escape") { e.preventDefault(); clearTimeout(liveT); pop.close(); }   // close, rather than only empty the box
  });
  try { $("tsAll").checked = localStorage.getItem("dny-tsall") === "1"; } catch (e) {}
  $("tsAll").addEventListener("change", () => {
    try { localStorage.setItem("dny-tsall", $("tsAll").checked ? "1" : "0"); } catch (e) {}
  });

  // alphabet bar
  const LETTERS = "अ आ इ ई उ ऊ ऋ ए ऐ ओ औ क ख ग घ च छ ज झ ट ठ ड ढ ण त थ द ध न प फ ब भ म य र ल व श ष स ह ळ क्ष ज्ञ".split(" ");
  LETTERS.forEach((L) => {
    const b = document.createElement("button"); b.textContent = L;
    b.onclick = () => {
      $("q").value = ""; $("mode").checked = false; view = WORDS.map((_, i) => i);
      if (boxFor() === "words") $("ts").value = "";
      setSide(false, !isNarrow());                         // a letter brings the list back (desktop: saved)
      const i = WORDS.findIndex((w) => w[0].startsWith(L));
      document.querySelectorAll(".alpha button").forEach((x) => x.classList.toggle("on", x === b));
      renderList(); if (i >= 0) { list.scrollTop = i * ROW; renderList(); }
    };
    $("alpha").appendChild(b);
  });

  // ---------- highlighting ----------
  const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  // Marks whole words only: a mark that ends inside a word (ज्ञान|ेंसींचि) leaves the vowel sign
  // without its letter, and the browser draws it on a dotted circle.
  // exact: mark words equal to `word` (word popup), else words that contain it (search).
  function highlight(text, word, exact = true) {
    if (!word) return esc(text);
    if (typeof word === "object") return highlightAll(text, word);   // a search: every word holding a searched one
    const parts = text.split(/(\s+)/);
    const hit = (p) => (exact ? p === word || p === word + "-" : p.includes(word));
    const any = parts.some(hit);
    return parts.map((p) => (any ? hit(p) : p.includes(word)) && p.trim() ? `<mark>${esc(p)}</mark>` : esc(p)).join("");
  }

  // Sanskrit Gita shloka block (data: tools/fetch_gita.py → DNY.sh)
  const SH = D.sh || {};
  function shlokaHTML(a, s, cls) {
    const x = s && SH[`${a}.${s}`];
    if (!x) return "";
    const [u, l] = x;
    return `<div class="shl ${cls}" data-s="${a}.${s}" lang="sa">` + (u ? `<div class="shu">${esc(u)}</div>` : "") +
      l.map((t, i) => `<span class="shline">${esc(t)}${i < l.length - 1 ? "\u00a0।" : `\u00a0॥ ${dev(s)} ॥`}</span>`).join("") + `</div>`;
  }

  // two padas per line: "p1 । p2 ।" / "p3 । p4 ॥"; a गाथा चरण ends with its number: "… ॥२॥"
  function oviHTML(text, word, num = 0) {
    // a pada ends at । or (एकनाथ गाथा, as printed) a spaced " ॥ ": keep the mark, so a long चरण can wrap between
    // padas ("॥ध्रु०॥" and "॥॥" are not split)
    const parts = text.split(/\s*(।)\s*|\s+(॥)\s+/).filter((x) => x !== undefined), padas = [], seps = [];
    for (let i = 0; i < parts.length; i += 2) if (parts[i]) { padas.push(parts[i]); seps.push(parts[i + 1] || "।"); }
    const last = num ? ` ॥${dev(num)}॥` : " ॥";
    const pada = (p, i) => `<span class="pada">${highlight(p, word)}${i < padas.length - 1 ? " " + seps[i] : last}</span>`;
    const lines = [];
    for (let i = 0; i < padas.length; i += 2)
      lines.push(`<span class="line">${padas.slice(i, i + 2).map((p, j) => pada(p, i + j)).join(" ")}</span>`);
    return lines.join("");
  }

  // a Sanskrit श्लोक the book prints after this ओवी (दासबोध)
  const shlHTML = (oi, cls) => (SHL[oi] || []).map(([n, t]) => `<div class="${cls}" lang="sa">` +
    t.split(/\s*।\s*/).filter(Boolean).map((l, i, a) => `<span class="line">${esc(l)}${i < a.length - 1 ? " ।" : ` ॥ श्लोक ${dev(n)} ॥`}</span>`).join("") +
    `</div>`).join("");

  // ---------- popup: word → ovis ----------
  const pop = $("pop");
  function openWord(wi, { popup = true } = {}) {
    curWord = wi; curSearch = null; setHl(null); renderList();
    const [word, ovis] = WORDS[wi];
    $("pword").textContent = word; popText(false);
    const adh = [...new Set(ovis.map((o) => OV[o][0]))].sort((a, b) => a - b);
    $("pinfo").textContent = `${dev(ovis.length)} ${BK.units} · ${dev(adh.length)} ${BK.secs}`;
    $("adh").innerHTML = `<option value="">सर्व ${BK.sec}</option>` +
      adh.map((a) => `<option value="${a}">${BK.sec} ${dev(a)}${BK.byAbhang ? " · " + BK.secNames[a] : ""}</option>`).join("");
    const saints = [...new Set(ovis.map((o) => BYS[OV[o][1]]).filter(Boolean))];
    const nOf = (x) => ovis.filter((o) => BYS[OV[o][1]] === x).length;
    saints.sort((x, y) => (x === "इतर") - (y === "इतर") || nOf(y) - nOf(x));
    $("saint").hidden = !saints.length;
    $("saint").innerHTML = `<option value="">सर्व संत</option>` + saints.map((x) =>
      `<option value="${x}">${x} (${dev(nOf(x))})</option>`).join("");
    const other = Object.entries((window.DNY_WORDS || {})[word] || {}).filter(([b]) => b !== BID && window.BOOKS[b]);
    $("pother").hidden = !other.length;
    $("pother").innerHTML = "इतर ग्रंथांत: " + other.map(([b, n]) =>
      `<a href="#b=${b}&w=${encodeURIComponent(word)}" data-b="${b}">${window.BOOKS[b].title} (${dev(n)})</a>`).join("");
    fillPop();
    if (popup && !pop.open) pop.showModal();
    setHash();
  }
  function fillPop() {
    const a = $("adh").value, sv = $("saint").value;
    const keep = (o) => (!a || OV[o][0] == a) && (!sv || BYS[OV[o][1]] === sv);
    if (curSearch) {                                   // text search: first 500, then "आणखी …"
      const all = curSearch.res.filter(([b, o]) => (curSearch.all ? !a || b === a : keep(o)));
      const shown = showAll ? all : all.slice(0, 500);
      $("plist").innerHTML = shown.map(([b, o]) => {
        const u = bookOV(b)[o];
        return `<li tabindex="0" data-o="${o}"${b !== BID ? ` data-ob="${b}" title="${window.BOOKS[b].title} उघडा"` : ""}>` +
          `<span class="r">${refIn(b, u)}</span><span>${highlightAll(u[3], curSearch)}</span></li>`;
      }).join("");
      $("pmore").hidden = shown.length === all.length;
      $("pmore").textContent = `आणखी ${dev(all.length - shown.length)} ${curSearch.all ? "" : BK.units + " "}दाखवा…`;
      return;
    }
    $("pmore").hidden = true;
    const [word, ovis] = WORDS[curWord];
    $("plist").innerHTML = ovis.filter(keep)
      .map((o) => `<li tabindex="0" data-o="${o}"><span class="r">${refOf(OV[o])}</span><span>${highlight(OV[o][3], word)}</span></li>`)
      .join("");
  }
  $("pmore").onclick = () => { showAll = true; fillPop(); };
  $("adh").addEventListener("change", fillPop);
  $("saint").addEventListener("change", fillPop);
  $("pclose").onclick = () => pop.close();
  pop.addEventListener("click", (e) => {
    if (e.target === pop) return pop.close();
    const ob = e.target.closest("a[data-b]");            // another book: reload with that book
    if (ob) { e.preventDefault(); location.hash = ob.getAttribute("href").slice(1); location.reload(); return; }
    const li = e.target.closest("li[data-o]"); if (li) { pop.close(); openRow(li); }
  });
  pop.addEventListener("keydown", (e) => {
    const li = e.target.closest("li[data-o]");
    if (li && e.key === "Enter") { pop.close(); openRow(li); }
  });
  function openRow(li) {                           // a row of another book (सर्व ग्रंथ search): reload into it
    const ob = li.dataset.ob, oi = +li.dataset.o;
    if (!ob) return goUnit(oi);
    const p = new URLSearchParams({ b: ob, o: window.BOOKS[ob].key(bookOV(ob)[oi]), s: curSearch.q, a: "1" });
    location.hash = p.toString(); location.reload();
  }
  const goUnit = (oi) => (vmode === "book" ? bookGoto(oi) : showOvi(oi));   // ग्रंथ वाचन: turn to that page

  // ---------- reader ----------
  function showOvi(oi) {
    curOvi = oi;
    const o = OV[oi], word = curWord >= 0 ? WORDS[curWord][0] : hlSearch || "";
    $("empty").hidden = true; $("ovi").hidden = false;
    $("oref").textContent = BK.byAbhang
      ? `${BK.title} · ${BK.secNames[o[0]]} · ${subLabel(o)} · ${BK.unit} ${dev(o[2])}`
      : `ज्ञानेश्वरी · अध्याय ${dev(o[0])}${o[1] ? " · श्लोक " + dev(o[1]) : ""} · ओवी ${dev(o[2])}` +
        (o[5] ? ` (गूढार्थदीपिकेत ${dev(o[5])})` : "");
    $("oshl").innerHTML = shlokaHTML(o[0], o[1], "ctx");
    $("otext").innerHTML = oviHTML(o[3], word, BK.byAbhang ? o[2] : 0);
    $("prev").disabled = oi === 0; $("next").disabled = oi === OV.length - 1;
    $("star").textContent = bookmarks.includes(oi) ? "★ जतन केले" : "☆ जतन";
    $("back").hidden = curWord < 0;
    const ws = [...new Set(oviWords[oi])].sort((a, b) => a - b);
    $("chips").innerHTML = ws.map((wi) =>
      `<button data-wi="${wi}" ${wi === curWord ? "disabled" : ""}>${esc(WORDS[wi][0])} <small>${dev(WORDS[wi][1].length)}</small></button>`).join("");
    $("reader").scrollTop = 0;
    showTika(o);
    if (vmode === "adhyay") syncAdhyay(oi);
    setHash();
  }

  // ---------- Gudarth Dipika commentary page ----------
  const VOLS = {};   // mobile copy: no page scans
  const M = window.DNYM || { arth: {}, tika: [], ovitika: {}, shloka: {} };
  try { $("gitabox").open = localStorage.getItem("dny-gitaopen") === "1"; } catch (e) {}   // folded unless opened before
  $("gitabox").addEventListener("toggle", () => { try { localStorage.setItem("dny-gitaopen", $("gitabox").open ? "1" : "0"); } catch (e) {} });
  let tVol = null, tPage = 0;
  function rangeLabel(r) {   // "15.214-221" → "ओवी २१४–२२१"
    const [, nums] = r.split(".");
    return "ओवी " + nums.split("-").map(dev).join("–");
  }
  // a गाथा's meaning is per अभंग (e.g. हरिपाठ रहस्य): window.DNYM_BOOKS[id] = { src, dir, pages, abh: { N: {arth, prat, viv, pg} } }
  const MB = BK.byAbhang ? (window.DNYM_BOOKS || {})[BID] : null;
  if (MB) {
    VOLS[MB.dir] = MB.pages;
    $("ocrNote").hidden = MB.ocr === false;           // मनाचे श्लोक: the meaning is the PDF's own text
    $("arthHead").textContent = MB.head || "सरळ अर्थ"; $("arthSrc").textContent = "— " + MB.src;
    $("tikaHead").textContent = MB.vivHead || "विवरण";     // नित्यपाठ: शब्दार्थ / ज्ञानेश्वरीतील अर्थ
    $("anote").addEventListener("click", (e) => {           // links into another book reload into it
      const ob = e.target.closest("a[data-b]");
      if (ob) { e.preventDefault(); location.hash = ob.getAttribute("href").slice(1); location.reload(); }
    });
  }
  const GB = { tukaram: "तुकाराम गाथेत", gatha: "ज्ञानदेव गाथेत", namdev: "नामदेव गाथेत", haripath: "हरिपाठात", eknath: "एकनाथ गाथेत" };
  if (MB && MB.info) {
    $("arthHead").textContent = "संत"; $("arthSrc").textContent = "";
  }
  function showAbhangMeaning(o) {
    if (MB.info) {                                    // भजनसंग्रह: no meaning, the saint, the गाथा, the scan
      const m = MB.abh[o[1]] || {}, g = GL[o[1]];
      $("tika").hidden = false; $("reader").classList.add("has-tika");
      $("arth").textContent = BYS[o[1]] || "—"; $("arth").classList.remove("muted");
      $("anote").hidden = !g;
      if (g) {
        const [b, pa] = g.split(":"), [p, a] = pa.split("."), bk = window.BOOKS[b];
        const r = bk ? bk.ref([+p, a, "1"]).replace(/\.1$/, "") : pa;
        $("anote").innerHTML = `हा अभंग ${GB[b] || b}: <a href="#b=${b}&o=${p}.${a}.1" data-b="${b}">${dev(r)} ↗</a>`;
      }
      $("tikabox").hidden = true; $("shlokabox").hidden = true; $("gitabox").hidden = true;
      tVol = m.pg ? MB.dir : null; tPage = tVol ? m.pg : 0;
      $("openpage").hidden = !tVol;
      $("tlabel").textContent = tVol ? `(पान ${dev(m.pp || tPage - (MB.pgOff || 0))})` : "";   // pp: the printed page
      return;
    }
    const m = MB.abh[o[1]];
    $("tika").hidden = false; $("reader").classList.add("has-tika");
    $("arth").textContent = m && m.arth ? m.arth : MB.head ? "या ओवीत शब्दटीप नाही." : "अर्थ उपलब्ध नाही.";
    $("arth").classList.toggle("muted", !(m && m.arth));
    $("anote").hidden = !(m && (m.prat || m.dn));
    if (m && m.dn)                                    // नित्यपाठ: the same ओवी in ज्ञानेश्वरी
      $("anote").innerHTML = `ज्ञानेश्वरीत: <a href="#b=dnyaneshwari&o=${m.dn}" data-b="dnyaneshwari">ज्ञाने. ${dev(m.dn)} ↗</a>`;
    else $("anote").textContent = m && m.prat ? "प्रतिज्ञा — " + m.prat : "";
    $("tikabox").hidden = !(m && m.viv);
    if (m && m.viv) { $("tikarange").textContent = m.dn ? `· ज्ञाने. ${dev(m.dn)}` : `· ${BK.sub} ${dev(o[1])}`; $("tikatext").textContent = m.viv; }
    $("shlokabox").hidden = true; $("gitabox").hidden = true;
    tVol = m && m.pg ? MB.dir : null; tPage = tVol ? m.pg : 0;
    $("openpage").hidden = !tVol;
    $("tlabel").textContent = tVol ? `(पान ${dev(tPage)})` : "";
  }
  function showTika(o) {
    if (MB) return showAbhangMeaning(o);
    const has = !BK.byAbhang && (Object.keys(M.arth).length > 0 || Object.keys(VOLS).length > 0);
    $("tika").hidden = !has;
    $("reader").classList.toggle("has-tika", has);
    if (!has) return;
    const key = `${o[0]}.${String(o[2]).split("-")[0]}`;
    const arth = M.arth[key];
    $("arth").textContent = arth || "अर्थ उपलब्ध नाही.";
    $("arth").classList.toggle("muted", !arth);
    const note = (M.note || {})[key];
    $("anote").hidden = !note;
    $("anote").textContent = note || "";
    const ti = M.ovitika[key];
    $("tikabox").hidden = ti === undefined;
    if (ti !== undefined) {
      $("tikarange").textContent = "· " + rangeLabel(M.tika[ti][0]);
      $("tikatext").textContent = M.tika[ti][1];
    }
    const sh = o[1] && M.shloka[`${o[0]}.${o[1]}`];
    const gh = shlokaHTML(o[0], o[1], "ctx");          // phone: the Sanskrit shloka, folded, at the bottom
    $("gitabox").hidden = !gh; $("gitatext").innerHTML = gh;
    $("gitaref").textContent = gh ? `· श्लोक ${dev(o[1])}` : "";
    $("shlokabox").hidden = !sh;
    if (sh) { $("shlokaref").textContent = `· श्लोक ${dev(o[1])}`; $("shlokatext").textContent = sh; }
    const g = o[4];
    tVol = g && VOLS[g[0]] ? g[0] : null; tPage = tVol ? g[1] : 0;
    $("openpage").hidden = !tVol;
    $("tlabel").textContent = tVol ? `(खंड ${tVol} · पान ${dev(tPage)}${o[5] ? " · तेथे ओवी " + dev(o[5]) : ""})` : "";
  }
  function renderPage() {
    const src = MB ? `${MB.dir}/p${String(tPage).padStart(3, "0")}.jpg` : `gudarth/${tVol}/p${String(tPage).padStart(3, "0")}.jpg`;
    $("timg").src = src; $("tfull").href = src;
    $("plabel").textContent = MB ? `${MB.src} · पान ${dev(tPage - (MB.pgOff || 0))}` : `गूढार्थदीपिका · खंड ${tVol} · पान ${dev(tPage)}`;
    $("tprev").disabled = tPage <= 1; $("tnext").disabled = tPage >= VOLS[tVol];
    $("tbody").scrollTop = 0;
  }
  const pagedlg = $("pagedlg");
  $("openpage").onclick = () => { if (tVol) { renderPage(); pagedlg.showModal(); } };
  $("tclose").onclick = () => pagedlg.close();
  pagedlg.addEventListener("click", (e) => { if (e.target === pagedlg) pagedlg.close(); });
  $("tprev").onclick = () => { if (tVol && tPage > 1) { tPage--; renderPage(); } };
  $("tnext").onclick = () => { if (tVol && tPage < VOLS[tVol]) { tPage++; renderPage(); } };
  $("tzoom").onclick = () => {
    const z = $("tbody").classList.toggle("zoom");
    $("tzoom").textContent = z ? "लहान" : "मोठे";
  };
  $("chips").addEventListener("click", (e) => { const b = e.target.closest("button[data-wi]"); if (b) { if (isNarrow()) setSide(true, false); openWord(+b.dataset.wi); } });
  $("prev").onclick = () => showOvi(curOvi - 1);
  $("next").onclick = () => showOvi(curOvi + 1);
  $("back").onclick = () => curWord >= 0 && openWord(curWord);
  $("copy").onclick = () => {
    const o = OV[curOvi];
    navigator.clipboard?.writeText(`${o[3]} ॥${BK.copyRef(o)}॥`);
    $("copy").textContent = "✓ कॉपी झाली"; setTimeout(() => ($("copy").textContent = "📋 कॉपी"), 1200);
  };
  $("star").onclick = () => {
    const i = bookmarks.indexOf(curOvi);
    i >= 0 ? bookmarks.splice(i, 1) : bookmarks.push(curOvi);
    saveBm(); updBm(); showOvi(curOvi);
  };
  function updBm() { $("bmCount").textContent = dev(bookmarks.length); }
  $("bmBtn").onclick = () => {
    if (!bookmarks.length) return;
    curWord = -1; curSearch = null; setHl(null); renderList(); $("pmore").hidden = true;
    popText(false); $("pword").textContent = `जतन केलेले ${BK.units}`.replace("जतन केलेले ओव्या", "जतन केलेल्या ओव्या");
    $("pinfo").textContent = `${dev(bookmarks.length)} ${BK.units}`;
    $("adh").innerHTML = ""; $("pother").hidden = true; $("saint").hidden = true;
    $("plist").innerHTML = bookmarks.map((o) =>
      `<li tabindex="0" data-o="${o}"><span class="r">${refOf(OV[o])}</span><span>${esc(OV[o][3])}</span></li>`).join("");
    pop.showModal();
  };

  document.addEventListener("keydown", (e) => {
    if (pop.open || pagedlg.open || e.target.tagName === "INPUT") return;
    if (e.target.tagName === "SELECT") return;
    if (vmode === "adhyay") {
      if (e.key === "ArrowLeft" && curA > 1) { e.preventDefault(); openAdhyay(curA - 1, true); }
      if (e.key === "ArrowRight" && curA < NSEC) { e.preventDefault(); openAdhyay(curA + 1, true); }
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        const list = BY_A[curA], k = list.indexOf(curOvi) + (e.key === "ArrowDown" ? 1 : -1);
        if (k >= 0 && k < list.length) showOvi(list[k]);
      }
    } else if (vmode === "book") {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const space = e.key === " " && !e.target.closest("button,a");   // Space on a focused button presses it
      const d = e.key === "ArrowRight" || e.key === "PageDown" || (space && !e.shiftKey) ? 1
        : e.key === "ArrowLeft" || e.key === "PageUp" || space ? -1 : 0;
      if (d) { e.preventDefault(); turn(d); }
    } else if (vmode === "words") {
      if (e.key === "ArrowLeft" && curOvi > 0) showOvi(curOvi - 1);
      if (e.key === "ArrowRight" && curOvi >= 0 && curOvi < OV.length - 1) showOvi(curOvi + 1);
      if (e.key === "/") { e.preventDefault(); setView("words"); (boxFor() ? $("ts") : $("q")).focus(); }
    }
    if (e.key === "[") toggleSide();
  });

  // ---------- deep links: #w=आत्मा&o=10.215 ----------
  let hashLock = false, reloaded = false;
  function setHash() {
    const p = new URLSearchParams();
    if (BID !== "dnyaneshwari") p.set("b", BID);
    if (vmode !== "words") p.set("v", vmode);
    if (vmode === "book") { if (readPos >= 0) p.set("o", BK.key(OV[readPos])); }
    else {
      if (curWord >= 0) p.set("w", WORDS[curWord][0]);
      if (curOvi >= 0) p.set("o", BK.key(OV[curOvi]));
    }
    if (curSearch && curWord < 0) { p.set("s", curSearch.q); if (curSearch.all) p.set("a", "1"); }
    hashLock = true; history.replaceState(null, "", "#" + p.toString()); hashLock = false;
  }
  function fromHash() {
    if (hashLock) return;
    const p = new URLSearchParams(location.hash.slice(1));
    const pb = p.get("b") || "dnyaneshwari";
    if (pb !== BID && window.BOOKS[pb] && !reloaded) { reloaded = true; return location.reload(); }   // link to another book
    const w = p.get("w"), o = p.get("o"), v = p.get("v") || "words", sq = p.get("s"), sa = p.get("a") === "1";
    if (sq) { $("ts").value = sq; if (sa) $("tsAll").checked = true; if (o) setHl(searchToks(sq)); }
    const oiOf = (s) => OV.findIndex((x) => BK.key(x) === s);
    if (v === "book") { setView("book", { target: o ? oiOf(o) : -1 }); return; }
    setView(v === "adhyay" ? "adhyay" : "words", { quiet: true });
    if (w && wIndex.has(w)) {
      const wi = wIndex.get(w);
      list.scrollTop = Math.max(0, view.indexOf(wi) * ROW - 100);
      openWord(wi, { popup: !o });
    }
    if (sq && !w && !o) textSearch(sq, { all: sa });          // with o: the box is filled, no search (and no load)
    if (o) {
      const oi = oiOf(o);
      if (oi >= 0) { showOvi(oi); if (isNarrow() && v !== "book") setSide(true, false); }
    }
  }
  window.addEventListener("hashchange", fromHash);

  // ---------- collapsible word list ----------
  // save = false: a phone's automatic fold, not the user's own choice (kept for the desktop)
  function setSide(hide, save = true) {
    document.querySelector(".layout").classList.toggle("side-hidden", hide);
    $("sideBtn").classList.toggle("on", !hide);
    if (save) try { localStorage.setItem("dny-side", hide ? "1" : "0"); } catch (e) {}   // shared by all books
    if (!hide) requestAnimationFrame(renderList);
  }
  const isNarrow = () => matchMedia("(max-width:720px)").matches;
  // phone: in शब्दसूची and अध्याय the top box is the only box (it filters that view; Enter searches the book)
  const boxFor = () => { const v = document.body.dataset.view; return isNarrow() && (v === "words" || v === "adhyay") ? v : null; };
  const TS_PH = $("ts").placeholder;
  const setPh = () => {
    const m = boxFor();
    $("ts").placeholder = m === "words" ? "शब्द / ओवी शोधा…" : m === "adhyay" ? `${BK.sec}ात शोधा…` : TS_PH;
    $("tsBook").hidden = !m;                           // 📜 = whole-book search, where typing only filters
    $("adhNo").placeholder = isNarrow() ? "क्र." : BK.jump;
  };
  window.addEventListener("resize", setPh);
  const toggleSide = () => setSide(!document.querySelector(".layout").classList.contains("side-hidden"));
  $("sideBtn").onclick = toggleSide;
  document.querySelectorAll(".sideClose").forEach((b) => (b.onclick = () => setSide(true)));
  // focusing the search box brings the list back
  $("q").addEventListener("focus", () => setSide(false, !isNarrow()));
  $("q").addEventListener("input", () => { if (isNarrow()) setSide(false, false); });
  let sideInit = false;
  try { sideInit = localStorage.getItem("dny-side") === "1"; } catch (e) {}
  if (isNarrow()) setSide(false, false); else setSide(sideInit);   // phone: start with the list shown

  // =====================================================================
  //  Views: शब्दसूची (words) · अध्याय (adhyay) · ग्रंथ वाचन (book)
  // =====================================================================
  const ANAME = BK.secNames;
  const BY_A = Array.from({ length: NSEC + 1 }, () => []);
  OV.forEach((o, i) => BY_A[o[0]].push(i));
  const onum = (i) => parseInt(OV[i][2], 10) || 0;
  if (!BK.byAbhang)    // a गाथा's data is already in reading order (भाग, अभंग, चरण)
    BY_A.forEach((l) => l.sort((x, y) => onum(x) - onum(y) || String(OV[x][2]).localeCompare(String(OV[y][2]))));
  const ORDER = BY_A.flat();                       // whole book in reading order
  const POS = new Map(ORDER.map((oi, k) => [oi, k]));
  const store = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const load = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const keyOf = (oi) => BK.key(OV[oi]);
  const arthOf = (oi) => M.arth[`${OV[oi][0]}.${String(OV[oi][2]).split("-")[0]}`] || "";

  let vmode = "words", curA = 0, readPos = -1;
  const VTITLE = { words: BK.suchi, adhyay: `${BK.sec}ानुसार`, book: "ग्रंथ वाचन" };

  function setView(v, { quiet = false, target = -1 } = {}) {
    vmode = v;
    document.body.dataset.view = v;
    if (isNarrow() && v !== "book") $("ts").value = v === "words" ? $("q").value : $("adhQ").value;
    setPh();
    if (isNarrow() && v !== "words") setSide(true, false);   // contents opens as a drawer on phones
    document.querySelectorAll(".views button").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
    $("vtitle").textContent = VTITLE[v];
    store(SK("view"), v);
    updAdhItems();
    if (v === "words") { requestAnimationFrame(renderList); }
    if (v === "adhyay") {
      const a = curOvi >= 0 ? OV[curOvi][0] : (curA || 1);
      if (curOvi < 0) showOvi(BY_A[a][0]); else { openAdhyay(a); syncAdhyay(curOvi); }
    }
    if (v === "book") openBook(target);
    if (!quiet) setHash();
  }
  document.querySelectorAll(".views button").forEach((b) => (b.onclick = () => setView(b.dataset.v)));
  $("inAdh").onclick = () => setView("adhyay");
  $("inBook").onclick = () => setView("book", { target: curOvi });

  // ---------- adhyay list (left panel, shared by adhyay & book views) ----------
  $("adhItems").innerHTML = BY_A.slice(1).map((l, i) =>
    `<button data-a="${i + 1}"><span class="an">${dev(i + 1)}</span><span class="am">${ANAME[i + 1]}</span><span class="c">${dev(l.length)}</span></button>`).join("");
  function updAdhItems() {
    const a = vmode === "book" ? (readPos >= 0 ? OV[readPos][0] : 0) : curA;
    $("adhItems").querySelectorAll("button").forEach((b) => b.classList.toggle("on", +b.dataset.a === a));
    const saved = load(SK("read")), si = saved ? ORDER.find((oi) => keyOf(oi) === saved) : undefined;
    $("resumeBtn").hidden = !(vmode === "book" && si !== undefined);
    if (si !== undefined) {
      const o = OV[si];
      $("resumeBtn").textContent = `▶ पुढे वाचा · ` + (BK.byAbhang ? `${BK.sec} ${dev(o[0])} · ${BK.sub} ${dev(o[1])}` : `ओवी ${dev(saved)}`);
      $("resumeBtn").dataset.o = si;
    }
  }
  $("adhItems").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-a]"); if (!b) return;
    const a = +b.dataset.a;
    if (vmode === "book") bookGoto(BY_A[a][0]); else openAdhyay(a, true);
    if (isNarrow()) setSide(true);
  });
  $("resumeBtn").onclick = () => { bookGoto(+$("resumeBtn").dataset.o); if (isNarrow()) setSide(true); };

  // ---------- अध्याय view ----------
  let adhRomanCache = null;
  function openAdhyay(a, selectFirst = false) {
    if (a !== curA) {
      curA = a; adhRomanCache = null;
      $("adhQ").value = ""; $("adhNo").value = "";
      if (boxFor() === "adhyay") $("ts").value = "";
      $("adhName").textContent = `${BK.sec} ${dev(a)} · ${ANAME[a]}`;
      $("adhInfo").textContent = `· ${dev(BY_A[a].length)} ${BK.units}`;
      $("adhPrev").disabled = a <= 1; $("adhNext").disabled = a >= NSEC;
      renderAdhyay();
    }
    updAdhItems();
    if (selectFirst) showOvi(BY_A[a][0]);
  }
  function renderAdhyay() {
    const q = $("adhQ").value.trim();
    let match = () => true;
    if (q) {
      if (isRoman(q)) {
        adhRomanCache = adhRomanCache || new Map(BY_A[curA].map((oi) => [oi, roman(OV[oi][3])]));
        const k = loose(q); match = (oi) => adhRomanCache.get(oi).includes(k);
      } else match = (oi) => OV[oi][3].includes(q);
    }
    let lastS = null, html = "", n = 0;
    for (const oi of BY_A[curA]) {
      const o = OV[oi];
      if (!match(oi)) continue;
      if (o[1] && o[1] !== lastS && !q) {
        const sm = M.shloka[`${curA}.${o[1]}`];
        html += `<div class="asep">${BK.byAbhang ? subLabel(o) : `${BK.sub} ${dev(o[1])}`}</div>` + shlokaHTML(curA, o[1], "compact") +
          (sm ? `<p class="asm" hidden>${esc(sm)}</p>` : "");
      }
      if (o[1]) lastS = o[1];
      html += `<div class="arow${oi === curOvi ? " on" : ""}" data-o="${oi}"><span class="n">${dev(o[2])}</span>` +
        `<span class="t">${highlight(o[3], q && !isRoman(q) ? q : "", false)}</span></div>` + (q ? "" : shlHTML(oi, "ashl"));
      n++;
    }
    $("adhOvis").innerHTML = html || `<p class="muted pad">काही सापडले नाही.</p>`;
    $("adhInfo").textContent = q ? `· ${dev(n)} / ${dev(BY_A[curA].length)} ${BK.units}` : `· ${dev(BY_A[curA].length)} ${BK.units}`;
  }
  function syncAdhyay(oi) {
    if (OV[oi][0] !== curA) openAdhyay(OV[oi][0]);
    const box = $("adhOvis");
    box.querySelectorAll(".arow.on").forEach((r) => r.classList.remove("on"));
    const row = box.querySelector(`.arow[data-o="${oi}"]`);
    if (row) {
      row.classList.add("on");
      const top = row.offsetTop, h = box.clientHeight;
      if (top < box.scrollTop || top + row.offsetHeight > box.scrollTop + h) box.scrollTop = top - h / 3;
    }
  }
  $("adhOvis").addEventListener("click", (e) => {
    const sb = e.target.closest(".shl.compact");       // tap a shloka → toggle its श्लोकार्थ
    if (sb) { const m = sb.nextElementSibling; if (m && m.classList.contains("asm")) m.hidden = !m.hidden; return; }
    const r = e.target.closest(".arow"); if (r) showOvi(+r.dataset.o);
  });
  $("adhPrev").onclick = () => curA > 1 && openAdhyay(curA - 1, true);
  $("adhNext").onclick = () => curA < NSEC && openAdhyay(curA + 1, true);
  let at;
  $("adhQ").addEventListener("input", () => { clearTimeout(at); at = setTimeout(() => { renderAdhyay(); syncAdhyay(curOvi); }, 150); });
  const jumpNo = () => {
    const n = $("adhNo").value.trim(); if (!n) return;
    const oi = BK.byAbhang ? (BY_A[curA].find((x) => +OV[x][1] === +n) ?? ORDER.find((x) => +OV[x][1] === +n))  // गाथा: अभंग n
      : BY_A[curA].find((x) => String(OV[x][2]) === n || onum(x) === +n);
    if (oi !== undefined) { if ($("adhQ").value) { $("adhQ").value = ""; renderAdhyay(); } showOvi(oi); }
  };
  $("adhNo").addEventListener("keydown", (e) => { if (e.key === "Enter") jumpNo(); });
  $("adhNo").addEventListener("change", jumpNo);

  // ---------- ग्रंथ वाचन view: an open book, split into pages by CSS columns ----------
  // Laying out a long adhyay in one go takes seconds, so the book is rendered in parts of
  // about 150-250 ovis, cut where a new shloka begins if possible.
  const PARTS = [], PART_OF = new Map();            // [{ a, ois, s: shloka already shown }], ovi → part index
  for (let a = 1; a <= NSEC; a++) {
    const l = BY_A[a];
    for (let i = 0, from = 0; i <= l.length; i++) {
      const n = i - from, left = l.length - i;
      const cut = n >= 150 && left >= 60 && (n >= 250 || (OV[l[i]][1] && OV[l[i]][1] !== OV[l[i - 1]][1]));
      if (!cut && left) continue;
      const ois = l.slice(from, i);
      ois.forEach((oi) => PART_OF.set(oi, PARTS.length));
      PARTS.push({ a, ois, s: from ? OV[l[from - 1]][1] : null });
      from = i;
    }
  }
  const bview = $("bookView"), bbody = $("bookBody");
  let bookP = -1, bEls = [], bPages = [];           // rendered part, its .bovi elements and the page each starts on
  let spread = 0, spreads = 1, perSpread = 2, pageStep = 0, bSize = "";
  // phone (narrow, or landscape with a short screen): one page that scrolls downward;
  // parts sP0..sP1 are shown one under the other, more are added as the reader scrolls
  let smode = false, sP0 = -1, sP1 = -1;
  const wantScroll = () => bview.clientWidth <= 800 || matchMedia("(pointer:coarse) and (max-height:500px)").matches;
  function setMode() {
    const sm = wantScroll();
    if (sm === smode) return false;
    smode = sm; bookP = -1;
    bview.classList.toggle("scroll", sm);
    bbody.classList.remove("anim"); bbody.style.transform = ""; bview.scrollTop = 0;
    return true;
  }
  function sRender(k) {
    bookP = sP0 = sP1 = k;
    bbody.replaceChildren(partSection(PARTS[k]));
  }
  function sScrollTo(oi) {
    let el = bbody.querySelector(`.bovi[data-o="${oi}"]`);
    if (!el) return;
    if (PARTS[PART_OF.get(oi)].ois[0] === oi) el = el.closest(".badh");   // a part's first ovi: show its heading too
    bview.scrollTop = el.offsetTop - 8;
  }
  // keep a screen and a half of text above and below; at most 3 parts in the page
  function sFill() {
    const h = bview.clientHeight;
    if (bview.scrollHeight - bview.scrollTop - h < 1.5 * h && PARTS[sP1 + 1]) {
      bbody.append(partSection(PARTS[++sP1]));
      if (sP1 - sP0 > 2) {
        const before = bview.scrollHeight;
        bbody.firstElementChild.remove(); sP0++;
        bview.scrollTop -= before - bview.scrollHeight;
      }
    }
    if (bview.scrollTop < h && PARTS[sP0 - 1]) {
      const before = bview.scrollHeight;
      bbody.prepend(partSection(PARTS[--sP0]));
      bview.scrollTop += bview.scrollHeight - before;
      if (sP1 - sP0 > 2) { bbody.lastElementChild.remove(); sP1--; }
    }
  }
  // the reading place = the first ovi not yet scrolled past
  function sTrack() {
    const els = bbody.querySelectorAll(".bovi"), top = bview.getBoundingClientRect().top + 4;
    if (!els.length) return;
    let lo = 0, hi = els.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (els[m].getBoundingClientRect().bottom > top) hi = m; else lo = m + 1; }
    readPos = +els[lo].dataset.o; bookP = PART_OF.get(readPos);
    trackPos();
  }
  let sRaf = 0;
  bview.addEventListener("scroll", () => {
    if (!smode || sRaf) return;
    sRaf = requestAnimationFrame(() => { sRaf = 0; sFill(); sTrack(); });
  }, { passive: true });
  function partSection({ a, ois, s: shown }) {
    const sec = document.createElement("section");
    sec.className = "badh"; sec.dataset.a = a;
    const end = (n) => ` <span class="bend">॥ ${dev(n)} ॥</span>`;
    const mean = (t) => esc(t.trim()).replace(/--/g, "—");
    let h = ois[0] === BY_A[a][0] ? `<header class="bhead"><p class="bord">${dev(BK.secHead(a))}</p><h2>${ANAME[a]}</h2></header>` : "";
    let lastS = shown;
    for (const oi of ois) {
      const o = OV[oi], s = o[1];
      if (BK.byAbhang) {                 // गाथा: an अभंग heading, then its चरण close together, each ending ॥n॥
        const head = s !== lastS        // inside the first चरण's block, so a page never ends on a heading
          ? `<div class="bnum babh"><button class="bn" data-o="${oi}" title="${BK.sec} दृश्यात उघडा">${BK.subHead ? BK.subHead(+s) : BK.sub + " " + dev(s)}</button>` +
            (SN[`${a}.${s}`] || BYS[s] ? `<span class="bsn">${SN[`${a}.${s}`] || BYS[s]}</span>` : "") + `</div>` : "";
        lastS = s;
        h += `<div class="bovi bcar" data-o="${oi}">${head}<div class="bt">${oviHTML(o[3], hlSearch || "", o[2])}</div></div>` + shlHTML(oi, "bshk");
        continue;
      }
      if (s && s !== lastS) {
        const sm = M.shloka[`${a}.${s}`], x = SH[`${a}.${s}`];
        h += `<div class="bshl${x ? "" : " noverse"}">` +
          (x ? `<div class="bt bsa" lang="sa">` + (x[0] ? `<span class="line">${esc(x[0])}</span>` : "") +
            x[1].map((t, i) => `<span class="line">${esc(t)}${i < x[1].length - 1 ? " ।" : " ॥"}</span>`).join("") + `</div>` : "") +
          `<div class="bnum"><span class="bn"><span class="bsl">${BK.sub} </span>${dev(s)}</span></div>` +
          (sm ? `<p class="bm"><b>अर्थ—</b>${mean(sm)}${end(s)}</p>` : "") + `</div>`;
      }
      if (s) lastS = s;
      const ar = arthOf(oi);
      h += `<div class="bovi" data-o="${oi}"><div class="bt">${oviHTML(o[3], hlSearch || "")}</div>` +
        `<div class="bnum"><button class="bn" title="${BK.sec} दृश्यात उघडा">${dev(o[2])}</button></div>` +
        (ar ? `<p class="bm">${mean(ar)}${end(o[2])}</p>` : "") + `</div>`;
    }
    if (ois.at(-1) === ORDER.at(-1)) h += `<p class="bfin">${BK.finale}</p>`;
    sec.innerHTML = h;
    return sec;
  }
  function renderBook(k) {
    if (bookP === k) return;
    bookP = k;
    bbody.replaceChildren(partSection(PARTS[k]));
    bEls = [...bbody.querySelectorAll(".bovi")];
    measureBook();
  }
  // page on which an element starts (or ends)
  function pageOf(el, last) {
    const r = el.getClientRects();
    return r.length ? Math.round((r[last ? r.length - 1 : 0].left - bbody.getBoundingClientRect().left) / pageStep) : 0;
  }
  function measureBook() {
    if (bookP < 0 || !bview.clientWidth) return;
    bSize = bview.clientWidth + "x" + bview.clientHeight;
    if (smode) return;
    perSpread = bview.clientWidth > 800 ? 2 : 1;
    bview.classList.toggle("one", perSpread === 1);
    const gap = parseFloat(getComputedStyle(bbody).columnGap);
    pageStep = (bbody.getBoundingClientRect().width + gap) / perSpread;
    bPages = bEls.map((el) => pageOf(el));
    spreads = spreadOf(pageOf(bbody.firstElementChild, true)) + 1;
  }
  const spreadOf = (page) => Math.floor(page / perSpread);
  function goSpread(s, animate) {
    spread = Math.max(0, Math.min(spreads - 1, s));
    bbody.classList.toggle("anim", !!animate);
    bbody.style.transform = `translateX(${-spread * perSpread * pageStep}px)`;
    trackPos();
  }
  // the first ovi starting on this spread, else the one still running on from before
  function readFromSpread() {
    let i = bPages.findIndex((p) => spreadOf(p) >= spread);
    if (i < 0) i = bPages.length - 1;
    else if (spreadOf(bPages[i]) > spread && i > 0) i--;
    readPos = PARTS[bookP].ois[i];
  }
  // re-split the pages after a size or setting change, staying at the same ovi
  function layoutBook() {
    if (!bview.clientWidth) return;
    if (setMode() || smode) {
      bSize = bview.clientWidth + "x" + bview.clientHeight;
      if (readPos < 0) return;
      if (bookP < 0) return bookGoto(readPos);
      sScrollTo(readPos); return sFill();
    }
    if (bookP < 0) return;
    const i = PARTS[bookP].ois.indexOf(readPos);
    const carry = i > 0 && bPages.length ? Math.max(0, spread - spreadOf(bPages[i])) : 0;
    measureBook();
    goSpread(i > 0 ? Math.min(spreadOf(bPages[i]) + carry, spreadOf(pageOf(bEls[i], true))) : 0);
  }
  function bookGoto(oi) {
    if (bookStale) { bookStale = false; bookP = -1; sP0 = sP1 = -1; }      // search marks changed: build the pages again
    if (smode) {
      const k = PART_OF.get(oi);
      if (bookP < 0 || k < sP0 || k > sP1) sRender(k);
      readPos = oi; bookP = k;
      sScrollTo(oi); sFill(); sScrollTo(oi);
      return trackPos();
    }
    renderBook(PART_OF.get(oi));
    const i = PARTS[bookP].ois.indexOf(oi);
    readPos = oi;
    goSpread(i > 0 ? spreadOf(bPages[i]) : 0);
  }
  function turn(d) {
    if (smode) return bview.scrollBy({ top: d * 0.9 * bview.clientHeight, behavior: "smooth" });
    const s = spread + d;
    if (s >= 0 && s < spreads) { spread = s; readFromSpread(); return goSpread(s, true); }
    if (!PARTS[bookP + d]) return;
    renderBook(bookP + d);
    spread = d > 0 ? 0 : spreads - 1;
    readFromSpread(); goSpread(spread);
  }
  function openBook(target) {
    if (bview.clientWidth) setMode();
    if (target >= 0) { measureBook(); return bookGoto(target); }
    if (bookP >= 0) return layoutBook();                  // keep the current place
    const saved = load(SK("read")), si = saved ? ORDER.find((oi) => keyOf(oi) === saved) : undefined;
    bookGoto(si !== undefined ? si : ORDER[0]);
  }
  $("bPrev").onclick = () => turn(-1);
  $("bNext").onclick = () => turn(1);
  bbody.addEventListener("click", (e) => {
    const ab = e.target.closest(".babh .bn");          // गाथा: अभंग heading → भाग view
    if (ab) { curWord = -1; showOvi(+ab.dataset.o); setView("adhyay"); return; }
    const bo = e.target.closest(".bovi"); if (!bo) return;
    if (BK.byAbhang) return;
    if (e.target.closest(".bn")) { curWord = -1; showOvi(+bo.dataset.o); setView("adhyay"); return; }
    if (!document.body.classList.contains("showarth") && !getSelection().toString()) {
      bo.classList.toggle("open");
      readPos = +bo.dataset.o; if (!smode) layoutBook();
    }
  });
  // mouse wheel / trackpad: one page turn per gesture
  let wheelT = 0;
  bview.addEventListener("wheel", (e) => {
    if (e.ctrlKey || smode) return;
    e.preventDefault();
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY, fresh = e.timeStamp - wheelT > 150;
    if (!d) return;
    wheelT = e.timeStamp;
    if (fresh) turn(d > 0 ? 1 : -1);
  }, { passive: false });
  // swipe
  let touch0 = null;
  bview.addEventListener("touchstart", (e) => { touch0 = e.touches.length === 1 ? e.touches[0] : null; }, { passive: true });
  bview.addEventListener("touchend", (e) => {
    if (!touch0 || smode || getSelection().toString()) return;
    const t = e.changedTouches[0], dx = t.clientX - touch0.clientX, dy = t.clientY - touch0.clientY;
    touch0 = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > 1.5 * Math.abs(dy)) turn(dx < 0 ? 1 : -1);
  });
  // window resize, contents list shown / hidden
  new ResizeObserver(() => {
    if (vmode !== "book" || bSize === bview.clientWidth + "x" + bview.clientHeight) return;
    // phone address bar showing / hiding changes only the height: nothing to re-lay
    if (smode && wantScroll() && bSize.startsWith(bview.clientWidth + "x")) { bSize = bview.clientWidth + "x" + bview.clientHeight; return; }
    layoutBook();
  }).observe(bview);
  let saveT;
  function trackPos() {
    if (readPos < 0) return;
    const o = OV[readPos], k = POS.get(readPos);
    $("bposText").textContent = BK.byAbhang
      ? `${BK.sec} ${dev(o[0])} · ${BK.sub} ${dev(o[1])} · ${BK.unit} ${dev(o[2])}`
      : `अध्याय ${dev(o[0])} · ओवी ${dev(o[2])} / ${dev(BY_A[o[0]].length)}`;
    if (smode) {
      $("bPrev").disabled = sP0 === 0 && bview.scrollTop <= 30;
      $("bNext").disabled = sP1 === PARTS.length - 1 && bview.scrollTop + bview.clientHeight >= bview.scrollHeight - 2;
    } else {
      $("bPrev").disabled = bookP === 0 && spread === 0;
      $("bNext").disabled = bookP === PARTS.length - 1 && spread === spreads - 1;
    }
    $("bprogBar").style.width = ((k + 1) / ORDER.length * 100).toFixed(2) + "%";
    clearTimeout(saveT);
    saveT = setTimeout(() => { store(SK("read"), keyOf(readPos)); updAdhItems(); setHash(); }, 400);
  }

  // ---------- settings: font size, meanings in book, theme ----------
  let fs = parseFloat(load("dny-fs")) || 1;
  const setFs = (v) => {
    fs = Math.min(1.8, Math.max(0.8, Math.round(v * 10) / 10));
    document.documentElement.style.setProperty("--rs", fs); store("dny-fs", fs);
    layoutBook();
  };
  setFs(fs);
  [["fsDown", -0.1], ["fsUp", 0.1], ["bfsDown", -0.1], ["bfsUp", 0.1]].forEach(([id, d]) => ($(id).onclick = () => setFs(fs + d)));
  const setArth = (on) => { document.body.classList.toggle("showarth", on); $("showArth").checked = on; store("dny-arth2", on ? "1" : "0"); layoutBook(); };
  setArth(load("dny-arth2") !== "0");              // on by default (new key: the old one was always stored)
  $("showArth").onchange = (e) => setArth(e.target.checked);
  const setShl = (on) => { document.body.classList.toggle("noshl", !on); $("showShl").checked = on; store("dny-shl", on ? "1" : "0"); layoutBook(); };
  setShl(load("dny-shl") !== "0");
  $("showShl").onchange = (e) => setShl(e.target.checked);
  const setTheme = (t) => { if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; $("theme").value = t; store("dny-theme", t); };
  setTheme(load("dny-theme") || "");
  $("theme").onchange = (e) => setTheme(e.target.value);
  // share the app (mobile copy, on http/https): the phone's share menu, the link, a QR code made at build time
  if (/^https?:/.test(location.protocol)) {
    const url = location.origin + location.pathname.replace(/index\.html$/, ""), sd = $("sharedlg"), qr = $("shareQr");
    $("shareRow").hidden = false;
    $("shareUrl").textContent = url;
    $("shareGo").hidden = !navigator.share;
    // the QR holds the link it was built for (make_mobile.py --url): show it only when that is this page's link
    const qrOk = () => { qr.hidden = !(qr.naturalWidth && qr.dataset.url === url); };
    qr.onload = qrOk; qr.onerror = () => { qr.hidden = true; };
    if (qr.complete) qrOk();
    $("shareBtn").onclick = () => { $("setPop").hidden = true; sd.showModal(); };
    $("shareClose").onclick = () => sd.close();
    sd.addEventListener("click", (e) => { if (e.target === sd) sd.close(); });
    $("shareGo").onclick = () => navigator.share({ title: "अभंग शब्दसूची", text: "संतसाहित्य शब्दसूची — इंटरनेटशिवाय चालणारे ॲप", url }).catch(() => {});
    $("shareCopy").onclick = async () => {
      try { await navigator.clipboard.writeText(url); $("shareCopy").textContent = "कॉपी झाली ✓"; }
      catch (e) { getSelection().selectAllChildren($("shareUrl")); }
    };
  }
  $("setBtn").onclick = (e) => { e.stopPropagation(); $("setPop").hidden = !$("setPop").hidden; };
  document.addEventListener("click", (e) => { if (!e.target.closest(".setwrap")) $("setPop").hidden = true; });

  updBm(); renderList();
  if (location.hash.length > 1) fromHash();
  else setView(["adhyay", "book"].includes(load(SK("view"))) ? load(SK("view")) : "words", { quiet: true });
})();
