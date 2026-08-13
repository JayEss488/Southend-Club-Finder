/**
 * Smart search for the Southend Club Finder homepage.
 *
 * Asks /api/search (a Netlify Function that holds the Gemini key server-side)
 * to interpret a plain-English request. If that is unavailable - key not set
 * yet, function cold-failing, user offline - it silently falls back to local
 * keyword matching so the box always does something useful.
 *
 * The page's interactive grid is React-rendered and may re-render over this
 * section, so we re-mount if our container is emptied.
 */
(function () {
  "use strict";

  // Whether the Gemini-backed /api/search call is used. Off by default (slow
  // round-trip, and the local matcher handles most queries), but the reader can
  // switch it on from the search box - worth having now the list is long enough
  // that keyword matching starts to miss things. The choice is remembered.
  var AI_DEFAULT = false;
  var AI_KEY = "scf-ai-mode";

  function aiOn() {
    try {
      var v = localStorage.getItem(AI_KEY);
      if (v === "1") return true;
      if (v === "0") return false;
    } catch (e) {}
    return AI_DEFAULT;
  }

  function setAi(on) {
    try { localStorage.setItem(AI_KEY, on ? "1" : "0"); } catch (e) {}
  }

  var API = "/api/search";
  var state = { q: "", status: "idle", results: [], note: "", mode: "", fellBack: false };
  var clubs = null;
  var clubsPromise = null;

  // ---------------------------------------------------------------- data

  function loadClubs() {
    if (clubs) return Promise.resolve(clubs);
    if (!clubsPromise) {
      clubsPromise = fetch("/clubs.json")
        .then(function (r) { return r.ok ? r.json() : []; })
        .then(function (d) { clubs = d || []; return clubs; })
        .catch(function () { clubs = []; return clubs; });
    }
    return clubsPromise;
  }

  function clubUrl(c) {
    return c.link || "https://www.facebook.com/search/top?q=" + encodeURIComponent(c.search || c.name);
  }

  // ------------------------------------------------------- local fallback

  var STOP = {
    a:1, an:1, the:1, for:1, my:1, me:1, i:1, we:1, to:1, in:1, on:1, at:1, of:1,
    and:1, or:1, with:1, is:1, are:1, want:1, looking:1, look:1, something:1,
    somewhere:1, find:1, would:1, like:1, get:1, do:1, can:1, any:1, some:1,
    that:1, this:1, near:1, southend:1, club:1, clubs:1, group:1, groups:1,
    place:1, places:1, thing:1, things:1, somewhere:1, someone:1, sort:1,
    kind:1, need:1, needs:1, help:1, really:1, just:1, also:1, been:1, have:1,
    has:1, his:1, her:1, their:1, they:1, she:1, out:1, into:1, about:1,
    after:1, before:1, when:1, where:1, what:1, who:1, how:1, but:1, not:1,
    finds:1, going:1, take:1, taking:1, join:1, joining:1, new:1, good:1
  };

  var SYNONYMS = {
    toddler: ["0-18", "kids", "family", "children", "child", "play"],
    baby: ["0-18", "kids", "family", "parent", "feeding"],
    kid: ["0-18", "kids", "family", "children"],
    kids: ["0-18", "family", "children"],
    child: ["0-18", "kids", "family"],
    children: ["0-18", "kids", "family"],
    teen: ["0-18", "kids"],
    elderly: ["60+", "older"],
    retired: ["60+", "u3a", "older"],
    pensioner: ["60+", "older"],
    old: ["60+", "older"],
    older: ["60+"],
    lonely: ["social", "friendship", "friends", "meet"],
    friends: ["social", "friendship", "meet"],
    friendship: ["social", "friends", "meet"],
    meet: ["social", "friendship", "friends"],
    fitness: ["sport", "active", "walking", "running"],
    exercise: ["sport", "active", "walking", "running", "cycling"],
    active: ["sport", "walking", "running"],
    run: ["running", "parkrun", "sport", "active"],
    running: ["parkrun", "sport", "active"],
    walk: ["walking", "ramblers", "sport", "active"],
    walking: ["ramblers", "walks", "sport"],
    bike: ["cycling", "wheelers", "sport"],
    cycle: ["cycling", "wheelers", "sport"],
    cheap: ["free", "donation"],
    budget: ["free", "donation"],
    autism: ["neurodiverse", "support", "waves"],
    autistic: ["neurodiverse", "support"],
    adhd: ["neurodiverse", "support"],
    neurodivergent: ["neurodiverse", "support"],
    anxiety: ["anxious", "support", "gentle", "relaxed"],
    anxious: ["support", "gentle", "relaxed", "low-pressure"],
    mum: ["mums", "parent", "family", "women"],
    mums: ["parent", "family", "women"],
    dad: ["parent", "family"],
    parent: ["family", "kids", "mums"],
    women: ["womens", "gals", "mums"],
    sing: ["choir", "vox", "singing"],
    singing: ["choir", "vox"],
    music: ["choir", "live", "jazz", "bands"],
    craft: ["crafts", "lego", "making"],
    lego: ["legoclub", "crafts", "kids"],
    tech: ["techmeet", "software", "coding", "it"],
    computer: ["techmeet", "coding", "software"],
    coding: ["techmeet", "software"],
    football: ["fc", "manor", "walking football"],
    rugby: ["saxons"],
    bowls: ["bowling", "croquet", "prittlewell"],
    holiday: ["holidays", "summer", "school"],
    summer: ["holiday", "holidays"],
    weekend: ["saturday", "sunday", "sundays", "saturdays"],
    saturday: ["saturdays", "weekend"],
    sunday: ["sundays", "weekend"]
  };

  // Terms the person actually typed score higher than ones we inferred.
  function tokenise(s) {
    var lower = String(s).toLowerCase();
    var raw = lower.replace(/[^a-z0-9+\- ]/g, " ").split(/\s+/);
    var out = [];
    var seen = {};
    function add(t, weight) {
      if (!t || t.length < 3) return;
      if (seen[t] >= weight) return;
      seen[t] = weight;
      out.push({ t: t, w: weight });
    }
    raw.forEach(function (w) {
      if (!w || w.length < 3 || STOP[w]) return;
      add(w, 3);
      if (SYNONYMS[w]) SYNONYMS[w].forEach(function (s2) { add(s2, 2); });
      if (w.length > 4 && w.slice(-1) === "s") add(w.slice(0, -1), 3);
    });
    // age hints: "4 year old", "3yo"
    var m = lower.match(/\b(\d{1,2})\s*(?:year|yr|yo)\b/);
    if (m) {
      var age = parseInt(m[1], 10);
      if (age < 18) ["0-18", "kids", "family", "children"].forEach(function (t) { add(t, 2); });
      else if (age >= 60) ["60+", "older"].forEach(function (t) { add(t, 2); });
      else add("35-60", 2);
    }
    if (/\bfree\b/.test(lower)) add("free", 2);
    return out;
  }

  // Whole-word match, so "support" doesn't score against "Supporters Club"
  function wordRe(t) {
    var esc = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp("(^|[^a-z0-9])" + esc + "([^a-z0-9]|$)", "i");
  }

  function localSearch(q, list) {
    var toks = tokenise(q);
    if (!toks.length) return [];
    toks.forEach(function (tk) { tk.re = wordRe(tk.t); });

    var scored = list.map(function (c) {
      var name = c.name;
      var rest = c.desc + " " + c.cat + " " + c.area + " " +
                 c.ages.join(" ") + " " + (c.cost || "") + " " + c.day;
      var score = 0;
      var hitDirect = 0;
      toks.forEach(function (tk) {
        var inName = tk.re.test(name);
        var inRest = tk.re.test(rest);
        if (!inName && !inRest) return;
        score += tk.w * (inName ? 3 : 1);
        if (tk.w === 3) hitDirect += 1;
      });
      // Reward breadth: matching several distinct things the person said
      score += hitDirect * 2;
      return { c: c, score: score };
    });

    return scored
      .filter(function (x) { return x.score >= 3; })
      .sort(function (a, b) { return b.score - a.score; })
      .slice(0, 6)
      .map(function (x) { return { name: x.c.name, why: "" }; });
  }

  // ------------------------------------------------------------- render

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function byName(name) {
    if (!clubs) return null;
    for (var i = 0; i < clubs.length; i++) if (clubs[i].name === name) return clubs[i];
    return null;
  }

  function resultsHtml() {
    if (state.status === "loading") {
      return '<p class="text-muted" style="font-size:14px;margin:var(--space-3) 0 0">Looking through the clubs&hellip;</p>';
    }
    if (state.status === "error") {
      return '<p class="text-muted" style="font-size:14px;margin:var(--space-3) 0 0">' +
             "Search isn't working just now &ndash; the filters below still do the job." +
             "</p>";
    }
    if (state.status !== "done") return "";

    if (!state.results.length) {
      return '<p style="font-size:14px;margin:var(--space-3) 0 0">' +
             esc(state.note || "Nothing matched that one. Try describing it differently, or browse the categories below.") +
             "</p>";
    }

    var lead = state.mode === "local"
      ? (state.fellBack
          ? "AI search wasn't available just now, so these are keyword matches:"
          : "Here's what looks like a good fit:")
      : (state.note || "Here's what looks like a good fit:");

    var head = '<p class="text-muted" style="font-size:13px;margin:var(--space-3) 0 var(--space-2)">' +
               esc(lead) + "</p>";

    var cards = state.results.map(function (r) {
      var c = byName(r.name);
      if (!c) return "";
      var bits = [c.cat, c.area, c.day];
      if (c.cost) bits.push(c.cost);
      return '<li style="background:var(--color-bg);border:1px solid var(--color-divider);' +
        'border-radius:var(--radius-md);padding:var(--space-3);margin-bottom:8px">' +
        '<a href="' + esc(clubUrl(c)) + '" target="_blank" rel="noopener" style="font-weight:700;font-size:16px">' +
        esc(c.name) + "</a>" +
        '<div class="text-muted" style="font-size:12px;margin:2px 0 4px">' + esc(bits.join(" · ")) + "</div>" +
        (r.why ? '<div style="font-size:14px">' + esc(r.why) + "</div>"
               : '<div style="font-size:14px">' + esc(c.desc) + "</div>") +
        "</li>";
    }).join("");

    return head + '<ul style="list-style:none;padding:0;margin:0">' + cards + "</ul>";
  }

  function modeBtnHtml() {
    var on = aiOn();
    return '<button id="scf-ai-mode" type="button" aria-pressed="' + (on ? "true" : "false") + '" ' +
      'class="tag" style="cursor:pointer;font-size:13px;padding:6px 13px;border:1px solid ' +
      (on ? "var(--color-accent);background:var(--color-accent);color:var(--color-bg)"
          : "var(--color-divider);background:var(--color-bg);color:var(--color-text)") + '">' +
      (on ? "AI search: on" : "AI search: off") +
      "</button>";
  }

  function modeHintHtml() {
    return aiOn()
      ? "Your description is read by AI &ndash; slower, but better at roundabout requests."
      : "Quick keyword matching. Turn on AI search if you'd rather describe it in your own words.";
  }

  function html() {
    var hasQ = String(state.q || "").length > 0;
    return '' +
      '<label for="scf-ai-q" style="display:block;font-size:15px;font-weight:600;margin-bottom:var(--space-2)">' +
        "Looking to try something new?" +
      "</label>" +
      '<form id="scf-ai-form" style="display:flex;flex-wrap:wrap;gap:8px">' +
        '<div style="position:relative;flex:1 1 260px;min-width:0;display:flex">' +
          '<input id="scf-ai-q" class="input" type="text" autocomplete="off" ' +
            'placeholder="Describe what you&rsquo;re after&hellip;" value="' + esc(state.q) + '" ' +
            'style="flex:1;min-width:0;background:var(--color-bg);padding-right:40px">' +
          '<button id="scf-ai-clear" type="button" aria-label="Clear search" title="Clear search" ' +
            'style="position:absolute;right:8px;top:50%;transform:translateY(-50%);' +
            "display:" + (hasQ ? "inline-flex" : "none") + ";align-items:center;justify-content:center;" +
            'width:24px;height:24px;padding:0;border:0;border-radius:50%;cursor:pointer;' +
            'background:var(--color-accent-200);color:var(--color-accent-800);line-height:0">' +
            '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
              'stroke-width="3" stroke-linecap="round" aria-hidden="true">' +
              '<path d="M6 6l12 12M18 6L6 18"></path></svg>' +
          "</button>" +
        "</div>" +
        '<button class="btn btn-primary" type="submit"' +
          (state.status === "loading" ? " disabled" : "") + ">" +
          (state.status === "loading" ? "Searching&hellip;" : "Find clubs") +
        "</button>" +
      "</form>" +
      '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:var(--space-2)">' +
        modeBtnHtml() +
        '<span id="scf-ai-hint" class="text-muted" style="font-size:12.5px">' + modeHintHtml() + "</span>" +
      "</div>" +
      '<div id="scf-ai-out" aria-live="polite">' + resultsHtml() + "</div>";
  }

  // ---------------------------------------------------------------- wire

  function mount(host) {
    var focus = document.activeElement && document.activeElement.id === "scf-ai-q";
    var caret = focus ? document.activeElement.selectionStart : null;

    host.innerHTML = html();
    host.setAttribute("data-scf-mounted", "1");

    var form = host.querySelector("#scf-ai-form");
    var input = host.querySelector("#scf-ai-q");
    var clear = host.querySelector("#scf-ai-clear");
    var mode = host.querySelector("#scf-ai-mode");

    function syncClear() {
      if (clear) clear.style.display = input.value.length ? "inline-flex" : "none";
    }

    input.addEventListener("input", function () {
      state.q = input.value;
      syncClear();
    });

    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      run(input.value, host);
    });

    if (clear) {
      clear.addEventListener("click", function () {
        input.value = "";
        state.q = "";
        state.status = "idle";
        state.results = [];
        state.note = "";
        state.fellBack = false;
        syncClear();
        render(host);
        input.focus();
      });
    }

    if (mode) {
      mode.addEventListener("click", function () {
        setAi(!aiOn());
        state.fellBack = false;
        mount(host);                              // redraws the pill, hint and box
        if (state.q) run(state.q, host);          // re-answer the same question
      });
    }

    if (focus) {
      input.focus();
      if (caret != null) { try { input.setSelectionRange(caret, caret); } catch (e) {} }
    }
  }

  function render(host) {
    var out = host.querySelector("#scf-ai-out");
    var btn = host.querySelector('#scf-ai-form button[type="submit"]');
    if (!out) { mount(host); return; }
    out.innerHTML = resultsHtml();
    if (btn) {
      btn.disabled = state.status === "loading";
      btn.innerHTML = state.status === "loading" ? "Searching&hellip;" : "Find clubs";
    }
  }

  function run(q, host) {
    q = String(q || "").trim();
    state.q = q;
    if (q.length < 3) return;

    state.status = "loading";
    state.results = [];
    state.note = "";
    state.fellBack = false;
    render(host);

    loadClubs().then(function (list) {
      if (!aiOn()) {
        state.mode = "local";
        state.results = localSearch(q, list);
        state.note = "";
        state.status = "done";
        render(host);
        return;
      }

      var ctrl = new AbortController();
      var timer = setTimeout(function () { ctrl.abort(); }, 20000);

      return fetch(API, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ q: q }),
        signal: ctrl.signal
      })
        .then(function (r) {
          clearTimeout(timer);
          if (!r.ok) throw new Error("http " + r.status);
          return r.json();
        })
        .then(function (data) {
          state.mode = "ai";
          state.results = data.matches || [];
          state.note = data.note || "";
          state.status = "done";
        })
        .catch(function () {
          // Fall back to keyword matching - never leave the user with nothing
          state.mode = "local";
          state.results = localSearch(q, list);
          state.note = "";
          state.fellBack = true;
          state.status = "done";
        })
        .then(function () { render(host); });
    });
  }

  // ---------------------------------------------------------- lifecycle

  function tick() {
    var host = document.querySelector("[data-scf-ai]");
    if (host && host.getAttribute("data-scf-mounted") !== "1") {
      mount(host);
      loadClubs();
    }
  }

  function start() {
    tick();
    // The app hydrates asynchronously and can re-render over our container,
    // so watch for it appearing or being wiped and re-mount as needed.
    new MutationObserver(tick).observe(document.body, { childList: true, subtree: true });
    var n = 0;
    var poll = setInterval(function () {
      tick();
      if (++n > 40) clearInterval(poll); // give up after ~20s
    }, 500);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
