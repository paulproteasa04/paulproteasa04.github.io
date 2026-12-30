"use strict";

const $ = (selector, root = document) => root.querySelector(selector);
const clamp = v => Math.min(1, Math.max(0, v));
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const mix = (a, b, t) => a + (b - a) * t;

// Make the car photo awkward to save (no right-click menu, no dragging)
for (const type of ["contextmenu", "dragstart"]) {
  document.addEventListener(type, event => {
    if (event.target.closest(".protected")) event.preventDefault();
  });
}

const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const phone = matchMedia("(max-width: 800px)");

// Theme
addEventListener("pageshow", () => {
  // "Back" restores the old page: apply the theme chosen since then.
  try { document.documentElement.dataset.theme = localStorage.getItem("theme") || "light"; } catch { /* keep */ }
});
$("[data-theme-toggle]").addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("theme", next); } catch { /* private window */ }
});

// Contact overlay and photo lightbox
const contact = $(".contact");
const lightbox = $(".lightbox");
document.addEventListener("click", event => {
  const video = event.target.closest("[data-video]");
  if (video) {
    // The YouTube player is only loaded when somebody asks for it.
    const player = document.createElement("iframe");
    Object.assign(player, { className: "yt", title: "Project video", allowFullscreen: true,
      allow: "autoplay; encrypted-media; picture-in-picture",
      src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.dataset.video)}?autoplay=1` });
    video.replaceWith(player);
  }
  else if (event.target.closest("[data-contact]")) contact.showModal();
  else if (event.target.closest("[data-close]") || event.target === contact) contact.close();
  else if (lightbox.open) lightbox.close();
  else {
    const zoom = event.target.closest(".zoom");
    if (!zoom) return;
    const source = $("img", zoom);
    const big = $("img", lightbox);
    const wide = source.getAttribute("width"), high = source.getAttribute("height");
    // Show the thumbnail at the final size at once; swap in the large file when it arrives.
    big.style.width = wide ? `min(94vw, ${wide}px, ${90 * wide / high}vh)` : "";
    big.removeAttribute("src");
    big.src = source.currentSrc || source.src;
    big.alt = source.alt;
    const large = new URL(source.getAttribute("src"), location.href).href;
    lightbox.classList.toggle("loading", big.src !== large);
    if (big.src !== large) {
      const loader = new Image();
      lightbox.wanted = large;
      loader.onload = loader.onerror = () => {
        if (lightbox.wanted !== large) return;
        if (loader.naturalWidth) big.src = large;
        lightbox.classList.remove("loading");
      };
      loader.src = large;
    }
    lightbox.showModal();
    // Grow the large picture out of the thumbnail that was clicked.
    const from = source.getBoundingClientRect();
    requestAnimationFrame(() => {
      const to = big.getBoundingClientRect();
      if (!to.width) return;
      big.animate([
        { transform: `translate(${from.left + from.width / 2 - to.left - to.width / 2}px, ${from.top + from.height / 2 - to.top - to.height / 2}px) scale(${from.width / to.width})` },
        { transform: "none" },
      ], { duration: 500, easing: "cubic-bezier(.22,1,.36,1)" });
    });
  }
});

// Cursor dot that turns into a label
if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
  const cursor = $(".cursor");
  const text = $("span", cursor);
  let x = -100, y = -100, cx = x, cy = y;
  // What the dot looks like depends on what is under it.
  const dress = target => {
    const labelled = target?.closest("[data-cursor]");
    cursor.classList.toggle("label", !!labelled);
    cursor.classList.toggle("hover", !labelled && !!target?.closest("a, button"));
    if (labelled) {
      text.textContent = labelled.dataset.cursor;
      cursor.style.setProperty("--w", `${labelled.dataset.cursor.length * 7.6 + 34}px`);
    }
  };
  // The page can move under a still pointer, so look again after scrolls and clicks.
  const look = () => dress(document.elementFromPoint(x, y));
  addEventListener("scroll", look, { passive: true });
  addEventListener("click", () => setTimeout(look, 60));
  addEventListener("pointermove", e => {
    if (!document.documentElement.classList.contains("has-cursor")) {
      document.documentElement.classList.add("has-cursor");
      cx = e.clientX; cy = e.clientY;
    }
    x = e.clientX; y = e.clientY;
    dress(e.target);
  });
  // Inside a demo window the system pointer takes over, so the dot steps out.
  document.addEventListener("pointerover", e => cursor.classList.toggle("gone", e.target.tagName === "IFRAME"));
  // A modal dialog sits above the page, so the dot moves into it while open.
  for (const dialog of [contact, lightbox]) {
    new MutationObserver(() => (dialog.open ? dialog : document.body).append(cursor))
      .observe(dialog, { attributes: true, attributeFilter: ["open"] });
  }
  let last = 0;
  requestAnimationFrame(function follow(time) {
    // The dot trails the pointer a little (about 100 ms behind).
    const k = still ? 1 : 1 - Math.pow(1 - .17, Math.min(4, (time - last) / 16.7));
    last = time;
    if (Math.abs(x - cx) > .1 || Math.abs(y - cy) > .1) {
      cx = mix(cx, x, k); cy = mix(cy, y, k);
      cursor.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
    }
    requestAnimationFrame(follow);
  });
}

// Home: drawing to photo while pinned, then the photo shrinks into the feed
const frame = $(".frame");
if (frame) {
  const photo = $(".photo", frame);
  const edge = $(".edge", frame);
  const slot = $(".slot");
  const fade = [$(".name"), $(".lede"), $(".hint")];
  const pixels = $(".pixels");
  const columns = [...document.querySelectorAll(".feed .column")];
  const projectsLink = $('[data-nav="projects"]'), homeLink = $('[data-nav="home"]');

  const drift = from => {
    let offset = 0;
    if (!phone.matches && !still) {
      const spare = columns[1].offsetHeight - Math.max(columns[0].offsetHeight, columns[2].offsetHeight);
      offset = Math.min(Math.max(0, spare), Math.max(0, scrollY - from) * .22);
    }
    columns[1].style.transform = offset ? `translate3d(0, ${-offset}px, 0)` : "";
  };

  const paint = () => {
    const vw = document.documentElement.clientWidth, vh = innerHeight;
    const wipeEnd = vh * .95, shrinkStart = vh * 1.15, shrinkEnd = vh * 2.2;

    const wipe = clamp((scrollY - vh * .08) / (wipeEnd - vh * .08));
    photo.style.clipPath = `inset(0 ${100 - wipe * 100}% 0 0)`;
    edge.style.left = `${wipe * 100}%`;
    edge.style.opacity = wipe > 0 && wipe < 1 ? 1 : 0;

    // Starting box: the whole car visible, under the name.
    const top = vw > 800 ? vw * .105 : vh * .2;
    let w = vw * .96, h = w * 9 / 16;
    const room = vh - top - 165;
    if (h > room) { h = room; w = h * 16 / 9; }
    const start = { x: (vw - w) / 2, y: top + Math.max(0, (room - h) / 2), w, h };

    const t = ease(clamp((scrollY - shrinkStart) / (shrinkEnd - shrinkStart)));
    // The middle column runs ahead of the others, never past their end.
    drift(shrinkEnd);
    pixels.style.opacity = clamp((scrollY - shrinkStart) / (vh * .8));

    // Aim at where the slot will be when the shrink ends, so the car settles
    // there while the other tiles scroll up to meet it.
    const rect = $("img", slot).getBoundingClientRect();
    const end = scrollY < shrinkEnd
      ? { left: rect.left, top: rect.top + scrollY - shrinkEnd, width: rect.width, height: rect.height }
      : rect;
    frame.style.left = `${mix(start.x, end.left, t)}px`;
    frame.style.top = `${mix(start.y, end.top, t)}px`;
    frame.style.width = `${mix(start.w, end.width, t)}px`;
    frame.style.height = `${mix(start.h, end.height, t)}px`;
    frame.style.borderRadius = `${8 * t}px`;

    const inFeed = scrollY > shrinkStart;
    for (const [link, on] of [[projectsLink, inFeed], [homeLink, !inFeed]]) {
      link.classList.toggle("current", on);
      if (on) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    }

    const landed = t >= 1;
    frame.classList.toggle("landed", landed);
    slot.classList.toggle("filled", landed);

    const visible = 1 - clamp((scrollY - shrinkStart) / (vh * .35));
    for (const el of fade) {
      el.style.opacity = visible;
      el.style.visibility = visible ? "visible" : "hidden";
    }
  };
  let queued = false;
  const request = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; paint(); });
  };
  addEventListener("scroll", request, { passive: true });
  addEventListener("resize", request);
  addEventListener("load", paint);
  paint();
}

// Endless feed: append more copies of the tiles near the bottom. The middle
// column gets one extra, so it has something to run ahead with.
const feed = $("[data-infinite]");
if (feed) {
  const columns = [...feed.querySelectorAll(".column")];
  const originals = columns.map(c => [...c.children].filter(el => !el.classList.contains("slot")));
  const limit = [2, 3, 2], copies = [0, 0, 0];
  const grow = () => {
    if (phone.matches) return; // phones swipe sideways instead
    columns.forEach((column, i) => {
      if (copies[i] >= limit[i] || column.getBoundingClientRect().bottom > innerHeight * 2.5) return;
      copies[i]++;
      column.append(...originals[i].map(el => {
        const clone = el.cloneNode(true);
        clone.setAttribute("tabindex", "-1");
        clone.setAttribute("aria-hidden", "true");
        return clone;
      }));
    });
  };
  addEventListener("scroll", grow, { passive: true });
  grow();
}

// About: the photo rows move right to left as the page scrolls
const rows = [...document.querySelectorAll(".strip-row")];
if (rows.length) {
  const speed = [1, .7, .85];
  let queued = false;
  const slide = () => {
    queued = false;
    const box = rows[0].parentElement.getBoundingClientRect();
    const progress = clamp((innerHeight - box.top) / (innerHeight + box.height));
    rows.forEach((row, i) => { row.scrollLeft = progress * (row.scrollWidth - row.clientWidth) * speed[i % 3]; });
  };
  if (!still) {
    addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(slide); } }, { passive: true });
    addEventListener("resize", slide);
    slide();
  }
}

// Live demo: render the app at desktop width, scaled to fit, and open it on the chosen section
for (const screen of document.querySelectorAll(".screen")) {
  const frame = $("iframe", screen);
  const design = +screen.dataset.width || 0;
  let section = screen.dataset.section;

  const fit = () => {
    const scale = design && !phone.matches ? Math.min(1, screen.clientWidth / design) : 1;
    frame.style.width = scale < 1 ? `${design}px` : "";
    frame.style.height = scale < 1 ? `${screen.clientHeight / scale}px` : "";
    frame.style.transform = scale < 1 ? `scale(${scale})` : "";
  };
  const show = () => {
    const page = frame.contentWindow, doc = frame.contentDocument;
    const target = section && doc?.getElementById(section);
    if (!target) return;
    const top = section === "top" ? 0 : target.getBoundingClientRect().top + page.scrollY;
    page.scrollTo({ top, behavior: "instant" });
  };
  frame.addEventListener("load", () => {
    screen.classList.add("ready");
    show();
    setTimeout(show, 600); // the app moves things while it starts
  });
  screen.closest(".demo").addEventListener("click", event => {
    const tab = event.target.closest("[data-section]");
    if (!tab || tab === screen) return;
    section = tab.dataset.section;
    for (const other of tab.parentElement.children) other.classList.toggle("current", other === tab);
    show();
  });
  addEventListener("resize", fit);
  fit();
}

// A thin bar at the top while the next page is on its way
const progress = $(".progress");
document.addEventListener("click", event => {
  const link = event.target.closest("a[href]");
  if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (link.target === "_blank" || link.hasAttribute("download") || link.protocol === "mailto:") return;
  if (link.origin === location.origin && link.pathname !== location.pathname) progress.classList.add("on");
});
addEventListener("pageshow", () => progress.classList.remove("on"));
