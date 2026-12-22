import { site, stats, projects, categories, capabilities, toolbelt, timeline, lines } from "./data.js";
import { paintSkin, faceColors, OUTFITS } from "./avatar/skin.js";

const { gsap, ScrollTrigger, SplitText, Lenis } = window;
const animated = !!(gsap && ScrollTrigger && SplitText); // false if the CDN scripts were blocked
if (animated) gsap.registerPlugin(ScrollTrigger, SplitText);

const root = document.documentElement;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

if (new URLSearchParams(location.search).has("slots")) root.classList.add("debug-slots");
root.classList.add("is-loading");
// Always open at the top (a reload would otherwise land mid-page behind the
// loader). Tell ScrollTrigger too: it saved the browser's setting when it
// loaded and puts that back after every refresh.
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
if (animated) ScrollTrigger.clearScrollMemory("manual");
// the browser jumps to #hash on load; start at the top and fly there after the intro instead
const deepLink = location.hash.length > 1 ? location.hash : "";
scrollTo(0, 0);

/* =========================================================== render -- */

const featured = projects.filter((p) => p.featured);
const rest = projects.filter((p) => !p.featured);

$("#navStatus").textContent = site.status;
$("#year").textContent = new Date().getFullYear();

$("#marquee").innerHTML = (() => {
  const words = ["Edge AI", "Embedded C", "ESP32", "STM32", "Computer vision", "Robotics", "PyTorch", "Firmware", "Swift", "TypeScript", "three.js", "Physical AI"];
  const one = `<span>${words.map((w) => `${esc(w)}<i>✺</i>`).join("")}</span>`;
  return one + one;
})();

$("#stats").innerHTML = stats
  .map((s) => `<div class="stat"><b data-count="${esc(s.value)}">${esc(s.value)}</b><span>${esc(s.label)}</span></div>`)
  .join("");

function cover(p, { lazy = true } = {}) {
  if (typeof p.cover === "string") return `<img src="${esc(p.cover)}" alt="" loading="${lazy ? "lazy" : "eager"}" decoding="async" />`;
  return `<div class="cover">${coverSVG(p)}</div>`;
}

function coverSVG(p) {
  const c = p.cover;
  const grid = `<defs><pattern id="g-${p.id}" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="rgba(236,233,226,.07)"/></pattern></defs>`;
  const frame = `<rect width="800" height="500" fill="url(#g-${p.id})"/><path d="M24 44V24h20M776 44V24h-20M24 456v20h20M776 456v20h-20" stroke="rgba(236,233,226,.4)" fill="none" stroke-width="2"/>`;
  if (c.kind === "terminal") {
    const rows = c.lines
      .map((l, i) => {
        const fill = l.startsWith("[FAIL]") ? "#ff5a1f" : l.startsWith("$") ? "#ece9e2" : l.includes("Fix") || l.startsWith("  GET") ? "#c9c4b8" : "#9e9a91";
        return `<text x="70" y="${140 + i * 38}" fill="${fill}">${esc(l).replace(/ /g, "&#160;")}</text>`;
      })
      .join("");
    return `<svg viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${grid}<rect width="800" height="500" fill="#0d0d0c"/>${frame}
      <rect x="44" y="64" width="712" height="380" rx="10" fill="#151514" stroke="rgba(236,233,226,.14)"/>
      <circle cx="72" cy="90" r="6" fill="#ff5a1f"/><circle cx="92" cy="90" r="6" fill="#56534d"/><circle cx="112" cy="90" r="6" fill="#56534d"/>
      <g font-family="JetBrains Mono, monospace" font-size="24">${rows}</g></svg>`;
  }
  if (c.kind === "pinout") {
    const left = c.pins.slice(0, 4), right = c.pins.slice(4);
    const pin = (side, [name, label], i) => {
      const y = 170 + i * 52;
      const x0 = side ? 520 : 280, x1 = side ? 640 : 160;
      return `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="#c9a35a" stroke-width="3"/><rect x="${x0 - (side ? 0 : 14)}" y="${y - 7}" width="14" height="14" fill="#d9d6cf"/>
        <text x="${side ? x1 + 14 : x1 - 14}" y="${y + 7}" text-anchor="${side ? "start" : "end"}" fill="#ece9e2">${esc(label)}</text>
        <text x="${side ? x0 - 12 : x0 + 12}" y="${y + 7}" text-anchor="${side ? "end" : "start"}" fill="#ff5a1f">${esc(name)}</text>`;
    };
    return `<svg viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${grid}<rect width="800" height="500" fill="#163a2c"/>${frame}
      <g font-family="JetBrains Mono, monospace" font-size="19" font-weight="600">
      <rect x="280" y="130" width="240" height="250" rx="6" fill="#121214" stroke="#2b2b30"/>
      <circle cx="304" cy="154" r="7" fill="#3a3a40"/>
      <text x="400" y="420" text-anchor="middle" fill="#e8e4da" font-size="16" letter-spacing="2">${esc(c.title)}</text>
      ${left.map((p, i) => pin(0, p, i)).join("")}${right.map((p, i) => pin(1, p, i)).join("")}</g></svg>`;
  }
  if (c.kind === "wave") {
    const paths = [0, 1, 2, 3]
      .map((k) => {
        let d = "";
        for (let x = 40; x <= 760; x += 8) {
          const t = x / 760;
          const y = 250 + Math.sin(t * (10 + k * 4) + k) * (90 - k * 18) * Math.sin(t * Math.PI) + Math.sin(t * 61 + k) * 6;
          d += (x === 40 ? "M" : "L") + x + " " + y.toFixed(1);
        }
        return `<path d="${d}" fill="none" stroke="${k === 0 ? "#ff5a1f" : `rgba(236,233,226,${0.5 - k * 0.1})`}" stroke-width="${k === 0 ? 3 : 2}"/>`;
      })
      .join("");
    return `<svg viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${grid}<rect width="800" height="500" fill="#0d0d0c"/>${frame}${paths}
      <text x="52" y="446" fill="#ece9e2" font-family="JetBrains Mono, monospace" font-size="18" letter-spacing="2">${esc(c.label)}</text></svg>`;
  }
  // glyph
  return `<svg viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${grid}<rect width="800" height="500" fill="#0d0d0c"/>${frame}
    <text x="400" y="300" text-anchor="middle" fill="#ece9e2" font-family="Archivo, sans-serif" font-weight="800" font-size="${c.glyph.length > 3 ? 150 : 210}" letter-spacing="-6">${esc(c.glyph)}</text>
    <text x="52" y="446" fill="#ff5a1f" font-family="JetBrains Mono, monospace" font-size="18" letter-spacing="2">${esc(c.label)}</text>
    <text x="748" y="446" text-anchor="end" fill="rgba(236,233,226,.5)" font-family="JetBrains Mono, monospace" font-size="18">${esc(p.year)}</text></svg>`;
}

$("#workCount").textContent = `(${String(featured.length).padStart(2, "0")})`;
$("#workTrack").innerHTML =
  featured
    .map(
      (p, i) => `
  <article class="card" data-open="${p.id}" tabindex="0" data-cursor="Open" aria-label="${esc(p.title)} — open case study">
    <div class="card__media">
      <span class="card__index">${String(i + 1).padStart(2, "0")} / ${String(featured.length).padStart(2, "0")}</span>
      ${cover(p, { lazy: false }) /* sideways-scrolled cards: lazy images would pop in (and decode) mid-scroll */}
      ${p.award ? `<span class="card__award">${esc(p.award)}</span>` : ""}
    </div>
    <div class="card__info">
      <p class="card__cat"><span>${esc(p.category)}</span><span>${esc(p.year)}</span></p>
      <h3 class="card__title">${esc(p.title)}</h3>
      <p class="card__hook">${esc(p.hook)}</p>
      <ul class="card__metrics">${p.metrics.map((m) => `<li>${esc(m)}</li>`).join("")}</ul>
      <ul class="chips">${p.stack.slice(0, 5).map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
      <p class="card__more">Case study <span aria-hidden="true">→</span></p>
    </div>
  </article>`
    )
    .join("") +
  `<a class="card card--end" href="#archive" data-cursor="More"><h3>${rest.length} more in the archive</h3><p>Keep scrolling ↓</p></a>`;

/* archive */
$("#filters").innerHTML = categories
  .map((c, i) => {
    const n = c === "All" ? rest.length : rest.filter((p) => p.category === c).length;
    return `<button aria-pressed="${i === 0}" data-filter="${esc(c)}">${esc(c)}<sup>${n}</sup></button>`;
  })
  .join("");

$("#archiveList").innerHTML = rest
  .map(
    (p, i) => `
  <li class="row" data-open="${p.id}" data-cat="${esc(p.category)}" tabindex="0" data-cursor="Open">
    <span class="row__n">${String(i + 1).padStart(2, "0")}</span>
    <span class="row__title"><b>${esc(p.title)}</b><span>${esc(p.hook)}</span></span>
    <span class="row__cat">${esc(p.category)}</span>
    <span class="row__year">${esc(p.year)}</span>
    <span class="row__go" aria-hidden="true">→</span>
  </li>`
  )
  .join("");

$("#caps").innerHTML = capabilities
  .map((c) => `<div class="cap"><h3><span>${c.n}</span>${esc(c.title)}</h3><ul>${c.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul></div>`)
  .join("");

$("#toolbelt").innerHTML = toolbelt.map((t) => `<li>${esc(t)}</li>`).join("");

$("#timeline").innerHTML = timeline
  .map(
    (t) => `<li class="tl"><p class="tl__when"><span>${esc(t.when)}</span><span class="tl__tag" data-tag="${esc(t.tag)}">${esc(t.tag)}</span></p>
    <p class="tl__what">${esc(t.what)}</p><p class="tl__where">${esc(t.where)}</p></li>`
  )
  .join("");

$("#socials").innerHTML = site.socials
  .map((s) => `<li><a href="${esc(s.url)}" ${s.url.startsWith("http") ? 'target="_blank" rel="noopener"' : ""}>${esc(s.label)} <span aria-hidden="true">↗</span></a></li>`)
  .join("");

/* ======================================================== skin + face -- */

const baseSkin = paintSkin("casual");
const face = faceColors(baseSkin);

(() => {
  const c = document.createElement("canvas");
  c.width = c.height = 8;
  const g = c.getContext("2d");
  face.forEach((col, i) => {
    g.fillStyle = col;
    g.fillRect(i % 8, Math.floor(i / 8), 1, 1);
  });
  $(".nav__mark").style.backgroundImage = `url(${c.toDataURL()})`;
})();

const loaderFace = $("#loaderFace");
loaderFace.innerHTML = face.map((c) => `<i style="background:${c}"></i>`).join("");
const pixels = $$("i", loaderFace);
const order = pixels.map((_, i) => i).sort(() => Math.random() - 0.5);

if (!animated) {
  // GSAP never arrived (blocked or offline CDN). Everything above has rendered,
  // so drop the loader and leave a plain, scrollable page rather than a stuck one.
  $("#loader").remove();
  root.classList.remove("is-loading");
  fitHero();
  document.fonts.ready.then(fitHero);
  addEventListener("resize", fitHero);
  if (deepLink && hashTarget(deepLink)) hashTarget(deepLink).scrollIntoView();
  throw new Error("GSAP did not load; showing the static page.");
}

/* ============================================================ stage -- */

let stage = null;
try {
  const { Stage } = await import("./stage.js");
  // there is no hovering on a touch screen
  const said = finePointer ? lines : { ...lines, archive: "The full archive. Tap a row." };
  stage = new Stage({ canvas: $("#stage"), lines: said, reduced });
  window.blockShaan = stage; // try blockShaan.play("dance") in the console
} catch (err) {
  console.warn("3D stage unavailable:", err);
  root.classList.add("no-webgl");
  $("#stage").remove();
}

/* ============================================================ lenis -- */

let lenis = null;
if (!reduced && Lenis) {
  lenis = new Lenis({ lerp: 0.1, smoothWheel: true, wheelMultiplier: 1 });
  lenis.on("scroll", ScrollTrigger.update);
  lenis.stop();
}

gsap.ticker.add((time, delta) => {
  if (lenis) lenis.raf(time * 1000);
  if (stage) {
    stage.setVelocity(lenis ? lenis.velocity : 0);
    stage.tick(delta / 1000);
  }
});
gsap.ticker.lagSmoothing(0);

/** "#work" -> the element it names ("#top" is the very top), or null. */
function hashTarget(hash) {
  if (hash === "#top") return document.body;
  try {
    return document.getElementById(decodeURIComponent(hash.slice(1)));
  } catch {
    return null;
  }
}

function scrollToTarget(el, { focus = false } = {}) {
  if (!el) return;
  if (lenis) lenis.scrollTo(el, { duration: 1.6, easing: (t) => 1 - Math.pow(1 - t, 4) });
  else el.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  // keyboard users continue from where they landed, not from the link they left
  if (focus && el !== document.body) {
    if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
    el.focus({ preventScroll: true });
  }
}

document.addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const id = a.getAttribute("href");
  const el = id.length > 1 && hashTarget(id);
  if (!el) return;
  e.preventDefault();
  closeMenu();
  // e.detail is 0 for clicks made with the keyboard (Enter on a link)
  scrollToTarget(el, { focus: e.detail === 0 || a.classList.contains("skip") });
  history.replaceState(null, "", id === "#top" ? location.pathname + location.search : id);
});

/* ======================================================= fit-to-width -- */

function fitHero() {
  const spans = $$("[data-fit]");
  const width = $(".hero__name").clientWidth;
  const mobile = innerWidth <= 860;
  for (const s of spans) {
    s.style.fontSize = "100px";
    const w = s.scrollWidth;
    let fs = (100 * width) / w;
    if (!mobile) fs = Math.min(fs, innerHeight * 0.28);
    s.style.fontSize = fs.toFixed(2) + "px";
  }
}
fitHero();
// ScrollTrigger refreshes itself (debounced) after a resize, so only re-fit the
// name here. Mobile browsers fire resize whenever the address bar slides in or
// out; the mobile fit only depends on width, so skip those.
let fitW = innerWidth, fitQueued = false;
addEventListener("resize", () => {
  if (fitQueued || (innerWidth === fitW && innerWidth <= 860)) return;
  fitQueued = true;
  requestAnimationFrame(() => {
    fitQueued = false;
    fitW = innerWidth;
    fitHero();
  });
});

/* ============================================================ loader -- */

gsap.set(".hero__line > span", { yPercent: 110 });
gsap.set(".hero__bottom", { autoAlpha: 0, y: 24 });

const loadState = { v: 0 };
const count = $("#loaderCount");
const bar = $("#loaderBar");
let lit = 0;
const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();

await Promise.all([
  fontsReady,
  new Promise((res) =>
    gsap.to(loadState, {
      v: 100,
      duration: reduced ? 0.2 : 1.7,
      ease: "power2.inOut",
      onUpdate() {
        const v = Math.round(loadState.v);
        count.textContent = String(v).padStart(3, "0");
        bar.style.width = v + "%";
        const want = Math.round((v / 100) * order.length);
        while (lit < want) pixels[order[lit++]].classList.add("on");
      },
      onComplete: res,
    })
  ),
]);

fitHero();

const intro = gsap.timeline({ defaults: { ease: "expo.out" } });
intro
  .to(loaderFace, { scale: 1.08, duration: 0.25, ease: "power2.out" })
  .to(pixels, { scale: 0, duration: 0.35, stagger: { each: 0.004, from: "random" }, ease: "power2.in" }, ">")
  .to(".loader__meta, .loader__bar", { autoAlpha: 0, duration: 0.25 }, "<")
  .to("#loader", { yPercent: -100, duration: 0.9, ease: "expo.inOut" }, ">-0.05")
  .add(() => {
    root.classList.remove("is-loading");
    $("#loader").remove();
    if (lenis) lenis.start();
    if (stage) stage.start();
    // opened with a link like shaanahamedm.cv/#work: go there now
    const el = deepLink && hashTarget(deepLink);
    if (el) scrollToTarget(el);
  }, "-=0.35")
  .to(".hero__line > span", { yPercent: 0, duration: 1.3, stagger: 0.09 }, "-=0.55")
  .to(".hero__bottom", { autoAlpha: 1, y: 0, duration: 1, onComplete: () => (avoidBoxes = null) }, "-=0.9");
if (reduced) intro.timeScale(4);

/* ======================================================= hero bits -- */

const clock = $("#clock");
const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: site.timezone, hour: "2-digit", minute: "2-digit", hour12: false });
const tickClock = () => (clock.textContent = fmt.format(new Date()) + " IST");
tickClock();
setInterval(tickClock, 10_000);

const GLYPHS = "!<>-_\\/[]{}=+*^?#01";
function scramble(el, to, dur = 0.7) {
  const from = el.textContent;
  const len = Math.max(from.length, to.length);
  const q = Array.from({ length: len }, (_, i) => ({ s: Math.random() * 0.45 * dur, e: Math.random() * 0.45 * dur + 0.4 * dur, to: to[i] || "" }));
  const t0 = performance.now();
  return new Promise((res) => {
    const step = (now) => {
      const t = (now - t0) / 1000;
      let out = "", done = 0;
      for (let i = 0; i < len; i++) {
        const c = q[i];
        if (t >= c.e) (out += c.to), done++;
        else if (t >= c.s) out += GLYPHS[(Math.random() * GLYPHS.length) | 0];
        else out += from[i] || "";
      }
      el.textContent = out;
      if (done === len) res();
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

const phrases = ["machines that see", "robots that reach", "firmware that talks to phones", "tools that break apps first", "things that work offline"];
let pi = 0;
const rot = $("#rotator");
// skip while the tab is hidden: rAF is paused there, so scrambles would pile up and all run at once on return
if (!reduced) setInterval(() => document.hidden || scramble(rot, phrases[(pi = (pi + 1) % phrases.length)], 0.9), 3200);

$$("[data-scramble]").forEach((a) => {
  const label = a.textContent;
  a.addEventListener("mouseenter", () => scramble(a, label, 0.45));
});

/* ========================================================== callouts -- */

const callouts = $("#callouts");
const lineBox = $("#calloutLines");
// lines and dots are plain elements moved with transforms: no SVG re-layout per frame
const tags = $$(".callout", callouts).map((el) => {
  const line = document.createElement("i");
  const dot = document.createElement("i");
  line.className = "callouts__line";
  dot.className = "callouts__dot";
  lineBox.append(line, dot);
  return { el, line, dot, anchor: el.dataset.anchor, dx: +el.dataset.dx, dy: +el.dataset.dy, at: "", off: false };
});
let pageY = 0; // last scroll position, kept by the nav's scroll handler (reading scrollY forces layout)

// callouts must never sit on top of the hero's own text; these boxes are where
// that text is (page coordinates, padded), measured lazily after each resize
const avoidEls = [$(".hero__intro"), $(".spec")];
let avoidBoxes = null;
const hits = (x, y, w, h) =>
  avoidBoxes.some((b) => x < b.r && x + w > b.l && y < b.b - pageY && y + h > b.t - pageY);

addEventListener("resize", () => {
  tags.forEach((t) => (t.w = 0));
  avoidBoxes = null;
});

if (stage) {
  stage.on((ev) => {
    if (ev.type !== "frame") return;
    const show = stage.slotName === "hero" && !stage.travel && innerWidth > 860 && pageY < innerHeight * 0.35 && !root.classList.contains("is-loading");
    callouts.classList.toggle("is-on", show);
    if (!show) return;
    if (tags.length && !tags[0].w) for (const t of tags) (t.w = t.el.offsetWidth), (t.h = t.el.offsetHeight);
    if (!avoidBoxes)
      avoidBoxes = avoidEls.map((el) => {
        const r = el.getBoundingClientRect();
        return { l: r.left - 16, r: r.right + 16, t: r.top + pageY - 12, b: r.bottom + pageY + 12 };
      });
    const vw = stage.w; // the window minus its scrollbar
    for (const t of tags) {
      const p = stage.project(t.anchor);
      const { w, h } = t;
      let x = p.x + t.dx - (t.dx < 0 ? w : 0);
      let y = p.y + t.dy - h / 2;
      x = Math.max(12, Math.min(vw - w - 12, x));
      y = Math.max(70, Math.min(innerHeight - h - 12, y));
      const off = hits(x, y, w, h);
      if (off !== t.off) {
        t.off = off;
        for (const el of [t.el, t.line, t.dot]) el.classList.toggle("is-off", off);
      }
      const at = `${Math.round(p.x * 2)},${Math.round(p.y * 2)},${Math.round(x)},${Math.round(y)}`;
      if (at === t.at) continue; // nothing moved by half a pixel: leave the DOM alone
      t.at = at;
      t.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      const ex = t.dx < 0 ? x + w : x;
      const ly = y + h / 2 - p.y, lx = ex - p.x;
      t.line.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) rotate(${Math.atan2(ly, lx).toFixed(4)}rad)`;
      t.line.style.clipPath = `inset(0 ${Math.max(0, 2000 - Math.hypot(lx, ly)).toFixed(1)}px 0 0)`;
      t.dot.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
    }
  });
}

/* ============================================================ reveals -- */

const mm = gsap.matchMedia();

if (!reduced) {
  // about manifesto: words light up as you read
  SplitText.create("#manifesto", {
    type: "words",
    autoSplit: true,
    onSplit(self) {
      return gsap.fromTo(
        self.words,
        { opacity: 0.12 },
        { opacity: 1, stagger: 0.1, ease: "none", scrollTrigger: { trigger: "#manifesto", start: "top 80%", end: "bottom 45%", scrub: true } }
      );
    },
  });

  // section titles rise line by line (skip ones that hold a slot)
  $$(".title, .contact__title").forEach((el) => {
    if (el.querySelector(".slot")) {
      gsap.from(el, { y: 40, autoAlpha: 0, duration: 1.1, ease: "expo.out", scrollTrigger: { trigger: el, start: "top 85%" } });
      return;
    }
    SplitText.create(el, {
      type: "lines",
      mask: "lines",
      autoSplit: true,
      onSplit(self) {
        // 135%: the masks are taller than the lines (room for descenders), so start further down
        return gsap.from(self.lines, { yPercent: 135, duration: 1.2, stagger: 0.08, ease: "expo.out", scrollTrigger: { trigger: el, start: "top 85%" } });
      },
    });
  });

  const batched = ".stat, .cap, .tl, .toolbelt__grid li, .about__body";
  gsap.set(batched, { y: 36, autoAlpha: 0 });
  ScrollTrigger.batch(batched, {
    start: "top 90%",
    once: true,
    onEnter: (els) => gsap.to(els, { y: 0, autoAlpha: 1, duration: 1, stagger: 0.06, ease: "expo.out", overwrite: true }),
  });

  gsap.from(".refcard", { rotate: -12, y: 60, scrollTrigger: { trigger: ".about", start: "top 80%", end: "center center", scrub: true } });
}

// stat counters
$$("[data-count]").forEach((el) => {
  const m = el.dataset.count.match(/^(\d+)(.*)$/);
  // count "20+" up from 0, but not "2nd" (it would read 0nd, 1nd on the way)
  if (!m || reduced || /^[a-z]/i.test(m[2])) return;
  const n = +m[1], suffix = m[2], o = { v: 0 };
  ScrollTrigger.create({
    trigger: el,
    start: "top 90%",
    once: true,
    onEnter: () => gsap.to(o, { v: n, duration: 1.6, ease: "power3.out", onUpdate: () => (el.textContent = Math.round(o.v) + suffix) }),
  });
});

/* =================================================== horizontal work -- */

const track = $("#workTrack");
const runner = $("#railRunner");
const railFill = $("#railFill");

mm.add("(min-width: 861px)", () => {
  const pad = () => parseFloat(getComputedStyle(track).paddingLeft) || 0;
  const dist = () => {
    const last = track.lastElementChild;
    return Math.max(0, last.offsetLeft + last.offsetWidth + pad() - track.clientWidth);
  };
  let railW = 0;
  const place = (p) => {
    railFill.style.transform = `scaleX(${p})`;
    runner.style.transform = `translate3d(${(p * railW).toFixed(1)}px, 0, 0)`; // transform, not left: no layout per frame
  };
  const tween = gsap.to(track, {
    x: () => -dist(),
    ease: "none",
    scrollTrigger: {
      trigger: "#work",
      pin: true,
      start: "top top",
      end: () => "+=" + dist(),
      scrub: true,
      invalidateOnRefresh: true,
      onRefresh(self) {
        railW = runner.parentElement.clientWidth;
        place(self.progress);
      },
      onUpdate: (self) => place(self.progress),
    },
  });

  // Tabbing onto a card that is still off to the side: scroll the page to the
  // point where the sideways track shows it (the pin box itself can't scroll).
  const onFocus = (e) => {
    const card = e.target.closest(".card");
    const st = tween.scrollTrigger;
    // keyboard focus only: a mouse click focuses the card too, and must not move the page
    if (!card || !st || !card.matches(":focus-visible")) return;
    const d = dist();
    const span = st.end - st.start;
    // already in full view where the page is (or is heading, mid-scroll)? leave it
    const s = lenis ? lenis.targetScroll : scrollY;
    const left = card.offsetLeft - (span > 0 ? Math.min(1, Math.max(0, (s - st.start) / span)) : 0) * d;
    if (s >= st.start - 1 && s <= st.end + 1 && left >= 0 && left + card.offsetWidth <= track.clientWidth) return;
    const want = Math.min(d, Math.max(0, card.offsetLeft - pad()));
    const y = st.start + (d ? want / d : 0) * span;
    if (lenis) lenis.scrollTo(y, { duration: 0.8 });
    else scrollTo(0, y);
  };
  track.addEventListener("focusin", onFocus);

  return () => {
    track.removeEventListener("focusin", onFocus);
    runner.style.transform = "";
    if (tween.scrollTrigger) tween.scrollTrigger.kill();
  };
});

/* ============================================================ themes -- */

const themeMeta = $('meta[name="theme-color"]');
const sections = $$("main section[data-section]");
const navLinks = $$(".nav__links a");
let current = null;
function setTheme(t) {
  if (root.dataset.theme === t) return;
  root.dataset.theme = t;
  themeMeta.setAttribute("content", t === "dark" ? "#0f0f0e" : "#efede7");
}
// whichever section crosses the middle of the screen sets the theme and the active nav link
function syncSection() {
  const mid = innerHeight * 0.5;
  const sec = sections.find((s) => {
    const r = s.getBoundingClientRect();
    return r.top <= mid && r.bottom > mid;
  });
  if (!sec || sec === current) return;
  current = sec;
  setTheme(sec.dataset.theme === "dark" ? "dark" : "light");
  navLinks.forEach((a) => a.classList.toggle("is-active", a.getAttribute("href") === "#" + sec.id));
}
if (lenis) lenis.on("scroll", syncSection);
else addEventListener("scroll", syncSection, { passive: true });
ScrollTrigger.addEventListener("refresh", () => ((current = null), syncSection()));
syncSection();

/* ======================================================== journey -- */

const journeyFill = $("#journeyFill");
ScrollTrigger.create({
  trigger: ".journey__list",
  start: "top 60%",
  end: "bottom 60%",
  scrub: true,
  onUpdate: (self) => (journeyFill.style.transform = `scaleY(${self.progress})`),
});
$$(".tl").forEach((el) => ScrollTrigger.create({ trigger: el, start: "top 60%", toggleClass: "is-lit" }));

/* ======================================================== archive -- */

const preview = $("#preview");
const px = gsap.quickTo(preview, "x", { duration: 0.55, ease: "power3" });
const py = gsap.quickTo(preview, "y", { duration: 0.55, ease: "power3" });
let previewId = null;

const archiveRows = $$(".row");
$("#filters").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  $$("#filters button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  const f = b.dataset.filter;
  archiveRows.forEach((r) => r.classList.toggle("is-out", f !== "All" && r.dataset.cat !== f));
  const visible = archiveRows.filter((r) => !r.classList.contains("is-out"));
  visible.forEach((r, i) => (r.querySelector(".row__n").textContent = String(i + 1).padStart(2, "0")));
  // fromTo with fixed end values: a plain from() started mid-way through the
  // previous one would take the half-faded state as its end, and stick there
  gsap.killTweensOf(archiveRows);
  gsap.set(archiveRows, { clearProps: "transform,opacity,visibility" });
  if (!reduced) gsap.fromTo(visible, { y: 18, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.6, stagger: 0.035, ease: "expo.out" });
  ScrollTrigger.refresh();
  if (stage) stage.say(f === "All" ? "Everything. No filter." : `Only ${f.toLowerCase()}.`, 1800);
});

if (finePointer) {
  const list = $("#archiveList");
  let pt = null;
  const showPreview = (target) => {
    const row = target && target.closest ? target.closest("#archiveList .row") : null;
    const id = row ? row.dataset.open : null;
    if (id === previewId) return;
    previewId = id;
    if (id) {
      const p = projects.find((q) => q.id === id);
      preview.innerHTML = cover(p, { lazy: false });
      preview.classList.add("is-on");
      gsap.fromTo(preview, { scale: 0.85 }, { scale: 1, duration: 0.5, ease: "expo.out" });
    } else preview.classList.remove("is-on");
  };
  list.addEventListener("pointermove", (e) => {
    pt = [e.clientX, e.clientY];
    px(e.clientX);
    py(e.clientY);
    showPreview(e.target);
  });
  list.addEventListener("pointerleave", () => {
    pt = null;
    showPreview(null);
  });
  // scrolling with the wheel moves rows under a still pointer without any
  // pointer event, so look again at what is under it
  const recheck = () => pt && previewId && showPreview(document.elementFromPoint(pt[0], pt[1]));
  if (lenis) lenis.on("scroll", recheck);
  else addEventListener("scroll", recheck, { passive: true });
}

/* ========================================================= drawer -- */

const drawer = $("#drawer");
const drawerBody = $("#drawerBody");
let lastFocus = null;

function openCase(id) {
  const p = projects.find((q) => q.id === id);
  if (!p) return;
  lastFocus = document.activeElement;
  const media = (p.gallery || [p.cover]).map((m) => `<div>${cover({ ...p, cover: m })}</div>`).join("");
  drawerBody.innerHTML = `
    <div class="case">
      <div class="case__media">${media}</div>
      ${p.award ? `<span class="case__award">${esc(p.award)}</span>` : ""}
      <h2 id="drawerTitle">${esc(p.title)}</h2>
      <p class="case__hook">${esc(p.hook)}</p>
      <dl class="case__meta">
        <div><dt>Role</dt><dd>${esc(p.role || "—")}</dd></div>
        <div><dt>Year</dt><dd>${esc(p.year)}</dd></div>
        <div><dt>Field</dt><dd>${esc(p.category)}</dd></div>
      </dl>
      ${p.description.map((d) => `<p>${esc(d)}</p>`).join("")}
      <h3>Highlights</h3>
      <ul class="card__metrics">${p.metrics.map((m) => `<li>${esc(m)}</li>`).join("")}</ul>
      <h3>Built with</h3>
      <ul class="chips">${p.stack.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
      <div class="case__links">${p.links.map((l) => `<a class="btn btn--solid" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a>`).join("") || `<span class="dim">Source available on request.</span>`}</div>
    </div>`;
  drawer.classList.add("is-open");
  drawer.setAttribute("aria-hidden", "false");
  setPageInert(true); // keep Tab inside the drawer
  $(".drawer__panel").scrollTop = 0;
  if (lenis) lenis.stop();
  setTimeout(() => $(".drawer__close").focus({ preventScroll: true }), 50);
}

function closeCase() {
  if (!drawer.classList.contains("is-open")) return;
  drawer.classList.remove("is-open");
  drawer.setAttribute("aria-hidden", "true");
  setPageInert(false);
  if (lenis) lenis.start();
  if (lastFocus) lastFocus.focus({ preventScroll: true });
}

/** While an overlay is open, the page behind it can't be tabbed into or clicked. */
function setPageInert(on, { keepNav = false } = {}) {
  $("#main").inert = on;
  $("#nav").inert = on && !keepNav;
}

document.addEventListener("click", (e) => {
  if (e.target.closest("[data-close]")) return closeCase();
  const card = e.target.closest("[data-open]");
  if (card) openCase(card.dataset.open);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeCase();
    closeMenu();
  }
  // cards and rows are focusable divs, so give them a button's keys
  if ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-open]")) {
    e.preventDefault();
    openCase(e.target.dataset.open);
  }
});

/* =========================================================== nav -- */

const nav = $("#nav");
const menuEl = $("#menu");
let lastY = 0, navScrolled = false, navHidden = false;
const onScroll = () => {
  const y = (pageY = lenis ? lenis.scroll : scrollY);
  const scrolled = y > 30;
  let hidden = navHidden;
  if (y > lastY + 2 && y > innerHeight && menuEl.hidden) hidden = true;
  else if (y < lastY - 2 || y < innerHeight) hidden = false;
  if (scrolled !== navScrolled) nav.classList.toggle("is-scrolled", (navScrolled = scrolled));
  if (hidden !== navHidden) nav.classList.toggle("is-hidden", (navHidden = hidden));
  lastY = y;
};
if (lenis) lenis.on("scroll", onScroll);
else addEventListener("scroll", onScroll, { passive: true });

const menu = $("#menu");
const menuBtn = $("#menuBtn");
function closeMenu() {
  if (menu.hidden) return;
  menu.hidden = true;
  menuBtn.setAttribute("aria-expanded", "false");
  menuBtn.textContent = "Menu";
  setPageInert(false);
  if (lenis) lenis.start();
}
menuBtn.addEventListener("click", () => {
  if (!menu.hidden) return closeMenu();
  menu.hidden = false;
  menuBtn.setAttribute("aria-expanded", "true");
  menuBtn.textContent = "Close";
  setPageInert(true, { keepNav: true }); // the Close button lives in the nav
  if (lenis) lenis.stop();
  if (!reduced) gsap.from("#menu a", { yPercent: 60, autoAlpha: 0, duration: 0.7, stagger: 0.04, ease: "expo.out" });
});

/* ========================================================= marquee -- */

const mq = $("#marquee");
let mx = 0, dir = 1, mqHalf = 0, mqOn = true;
const measureMq = () => (mqHalf = mq.scrollWidth / 2);
measureMq();
addEventListener("resize", measureMq);
document.fonts.ready.then(measureMq);
new IntersectionObserver(([e]) => (mqOn = e.isIntersecting)).observe(mq);
gsap.ticker.add((_, delta) => {
  if (reduced || !mqOn) return;
  const v = lenis ? lenis.velocity : 0;
  if (Math.abs(v) > 0.5) dir = Math.sign(v);
  const half = mqHalf;
  mx -= dir * (0.045 + Math.min(Math.abs(v), 40) * 0.012) * delta;
  if (mx <= -half) mx += half;
  if (mx > 0) mx -= half;
  mq.style.transform = `translate3d(${mx.toFixed(2)}px,0,0)`;
});

/* ========================================================== cursor -- */

if (finePointer) {
  const cur = $("#cursor");
  const label = $("#cursorLabel");
  const cx = gsap.quickTo(cur, "x", { duration: 0.35, ease: "power3" });
  const cy = gsap.quickTo(cur, "y", { duration: 0.35, ease: "power3" });
  let seen = false; // it stays hidden (CSS) until the mouse first moves, then appears right there
  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    if (!seen) {
      seen = true;
      cx(e.clientX, e.clientX);
      cy(e.clientY, e.clientY);
      gsap.to(cur, { autoAlpha: 1, duration: 0.2 });
    }
    cx(e.clientX);
    cy(e.clientY);
  }, { passive: true });
  document.addEventListener("pointerover", (e) => {
    const big = e.target.closest("[data-cursor]");
    const link = e.target.closest("a, button");
    cur.classList.toggle("is-big", !!big);
    cur.classList.toggle("is-link", !big && !!link);
    label.textContent = big ? big.dataset.cursor : "";
  });
  // the mouse leaving and re-entering the window
  root.addEventListener("mouseleave", () => gsap.to(cur, { autoAlpha: 0, duration: 0.2 }));
  root.addEventListener("mouseenter", () => seen && gsap.to(cur, { autoAlpha: 1, duration: 0.2 }));

  // magnetic buttons
  $$("[data-magnetic]").forEach((el) => {
    const xTo = gsap.quickTo(el, "x", { duration: 0.6, ease: "elastic.out(1, 0.4)" });
    const yTo = gsap.quickTo(el, "y", { duration: 0.6, ease: "elastic.out(1, 0.4)" });
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * 0.28);
      yTo((e.clientY - (r.top + r.height / 2)) * 0.36);
    });
    el.addEventListener("pointerleave", () => {
      xTo(0);
      yTo(0);
    });
  });
}

/* ====================================================== playground -- */

let outfit = "casual";
const skinPreview = $("#skinPreview");
function drawSkin() {
  const g = skinPreview.getContext("2d");
  g.clearRect(0, 0, 64, 64);
  g.drawImage(stage ? stage.avatar.canvas : paintSkin(outfit), 0, 0);
}
drawSkin();

$("#outfits").innerHTML = OUTFITS.map((o, i) => {
  const swatch = { casual: "#eee6d4", formal: "#1d1d22", hackathon: "#24272e" }[o.id];
  return `<button aria-pressed="${i === 0}" data-outfit="${o.id}"><i style="background:${swatch}"></i><span>${esc(o.name)}</span><small>${esc(o.note)}</small></button>`;
}).join("");

if (!finePointer) $("#pokeVerb").textContent = "tap";

$("#outfits").addEventListener("click", (e) => {
  const b = e.target.closest("[data-outfit]");
  if (!b) return;
  outfit = b.dataset.outfit;
  $$("#outfits button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  if (stage) {
    stage.setOutfit(outfit);
    stage.play("spin");
    stage.say({ casual: "Back to the camp shirt.", formal: "Interview mode. Hire me?", hackathon: "36 hours. Zero sleep. Ship it." }[outfit]);
  }
  drawSkin();
});

$("#emotes").addEventListener("click", (e) => {
  const b = e.target.closest("[data-emote]");
  if (!b || !stage) return;
  stage.play(b.dataset.emote);
  if (b.dataset.emote === "facepalm") stage.say("Off-by-one. Again.", 1800);
  b.classList.add("is-pressed");
  setTimeout(() => b.classList.remove("is-pressed"), 160);
});

$("#downloadSkin").addEventListener("click", () => {
  const src = stage ? stage.avatar.canvas : paintSkin(outfit);
  src.toBlob((blob) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `block-shaan-${outfit}.png`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    if (stage) {
      stage.play("cheer");
      stage.say("Skin downloaded. I'm yours now.");
    }
  }, "image/png");
});

/* ========================================================= contact -- */

$("#copyMail").addEventListener("click", async (e) => {
  const btn = e.currentTarget;
  try {
    await navigator.clipboard.writeText(site.email);
    btn.textContent = "Copied ✓";
  } catch {
    btn.textContent = "Select it ↑";
  }
  btn.classList.add("is-done");
  if (stage) stage.say("Copied. Talk soon!", 2200);
  setTimeout(() => {
    btn.textContent = "Copy";
    btn.classList.remove("is-done");
  }, 2200);
});

/* ======================================================= extras -- */

// the classic cheat code
const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
let kpos = 0;
addEventListener("keydown", (e) => {
  kpos = e.key === KONAMI[kpos] || e.key.toLowerCase() === KONAMI[kpos] ? kpos + 1 : e.key === KONAMI[0] ? 1 : 0;
  if (kpos < KONAMI.length) return;
  kpos = 0;
  if (stage) {
    stage.play("dance");
    stage.say("Cheat code accepted. +30 respect.", 3600);
    const p = stage.project("head");
    for (let i = 0; i < 40; i++) {
      const d = document.createElement("i");
      d.style.cssText = `position:fixed;left:${p.x}px;top:${p.y}px;width:10px;height:10px;z-index:41;pointer-events:none;background:${["#ff5a1f", "#121211", "#eee6d4", "#47e08a"][i % 4]}`;
      document.body.append(d);
      gsap.to(d, {
        x: (Math.random() - 0.5) * 520,
        y: () => -120 - Math.random() * 260,
        rotate: Math.random() * 360,
        duration: 0.7,
        ease: "power2.out",
        onComplete: () => gsap.to(d, { y: "+=" + (500 + Math.random() * 300), autoAlpha: 0, duration: 1.2, ease: "power2.in", onComplete: () => d.remove() }),
      });
    }
  }
});

console.log(
  "%c▚ Shaan Ahamed M %c\nYou opened the console. We'd get along.\nSource: https://github.com/ShaanAhamedM/CV_Website · Say hi: " + site.email,
  "background:#ff5a1f;color:#111;font:700 14px monospace;padding:4px 8px",
  "font:12px monospace;color:inherit"
);

// settle layout once everything (images, fonts) is in
addEventListener("load", () => ScrollTrigger.refresh());
ScrollTrigger.refresh();
