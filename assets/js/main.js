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
  else if (lightbox.open) closePhoto();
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
    lightbox.classList.remove("closing");
    lightbox.source = source;
    $(".close", lightbox).classList.remove("near");
    lightbox.showModal();
    lightbox.focus(); // otherwise the X takes the focus and shows at once
    // Grow the large picture out of the thumbnail that was clicked.
    const from = source.getBoundingClientRect();
    requestAnimationFrame(() => {
      if (still || !big.getBoundingClientRect().width) return;
      big.animate([{ transform: towards(from, big) }, { transform: "none" }],
        { duration: 800, easing: "cubic-bezier(.4,0,.15,1)" });
    });
  }
});

// Where the large picture has to go to sit exactly on the thumbnail
function towards(rect, big) {
  const to = big.getBoundingClientRect();
  return `translate(${rect.left + rect.width / 2 - to.left - to.width / 2}px, ${rect.top + rect.height / 2 - to.top - to.height / 2}px) scale(${rect.width / to.width})`;
}

// Shrink the picture back into its place, then close.
function closePhoto() {
  if (lightbox.classList.contains("closing")) return;
  const big = $("img", lightbox);
  const rect = lightbox.source?.getBoundingClientRect();
  if (still || !rect?.width) return lightbox.close();
  lightbox.classList.add("closing");
  const onScreen = rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth;
  const shrink = big.animate(
    [{ transform: "none", opacity: 1 }, { transform: onScreen ? towards(rect, big) : "scale(.6)", opacity: onScreen ? 1 : 0 }],
    { duration: 700, easing: "cubic-bezier(.4,0,.15,1)", fill: "forwards" });
  shrink.onfinish = () => {
    lightbox.close();
    lightbox.classList.remove("closing");
    shrink.cancel();
  };
}
lightbox.addEventListener("cancel", event => { event.preventDefault(); closePhoto(); });
lightbox.tabIndex = -1;
// The X appears within 250px of the pointer and stays out of the way otherwise.
lightbox.addEventListener("pointermove", event => {
  const close = $(".close", lightbox), box = close.getBoundingClientRect();
  const away = Math.hypot(event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2);
  close.classList.toggle("near", away <= 250);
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

// Music names keep moving until they are back at rest
for (const chip of document.querySelectorAll(".music a")) {
  if (still) break;
  let held = false;
  const start = () => { held = true; chip.classList.add("grooving"); };
  const stop = () => { held = false; };
  chip.addEventListener("pointerenter", start);
  chip.addEventListener("focus", start);
  chip.addEventListener("pointerleave", stop);
  chip.addEventListener("blur", stop);
  chip.addEventListener("animationiteration", () => { if (!held) chip.classList.remove("grooving"); });
}

if (still) for (const clip of document.querySelectorAll("video[autoplay]")) { clip.autoplay = false; clip.pause(); }

// A thin bar at the top while the next page is on its way
const progress = $(".progress");
document.addEventListener("click", event => {
  const link = event.target.closest("a[href]");
  if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (link.target === "_blank" || link.hasAttribute("download") || link.protocol === "mailto:") return;
  if (link.origin === location.origin && link.pathname !== location.pathname) progress.classList.add("on");
});
addEventListener("pageshow", () => progress.classList.remove("on"));

// Gallery: the columns drift up and down at their own pace as you scroll, and
// each picture fades back in every time it returns to the screen.
const masonry = $(".masonry");
if (masonry && !still) {
  const tiles = [...masonry.children];
  let waiting = 0;
  const float = () => {
    waiting = 0;
    const columns = [...new Set(tiles.map(tile => tile.offsetLeft))].sort((a, b) => a - b);
    const strength = phone.matches ? .4 : 1;
    for (const tile of tiles) {
      // Further from the middle of the screen, further from its place: the
      // pictures of one column spread apart, so they never overlap.
      const off = tile.offsetTop + tile.offsetHeight / 2 - scrollY - innerHeight / 2;
      // The outer columns rise faster than the ones between them (with two
      // columns, the left one is the fast one).
      const column = columns.indexOf(tile.offsetLeft);
      const outer = column === 0 || (column === columns.length - 1 && columns.length > 2);
      const speed = (outer ? .24 : .03) * strength;
      tile.style.translate = `0 ${Math.max(-innerHeight, Math.min(innerHeight, off)) * speed}px`;
    }
  };
  const request = () => { waiting ||= requestAnimationFrame(float); };
  addEventListener("scroll", request, { passive: true });
  addEventListener("resize", request);
  addEventListener("load", request);
  float();
  const seen = new IntersectionObserver(entries => {
    for (const entry of entries) entry.target.classList.toggle("away", !entry.isIntersecting);
  }, { rootMargin: "0px 0px -4% 0px" });
  tiles.forEach(tile => seen.observe(tile));
}
