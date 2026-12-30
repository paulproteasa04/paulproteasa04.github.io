"use strict";
// After a minute without a click or a scroll, a photo drifts across the screen
// and paints its own trail (after jasonbergh.com). It all stays in this tab:
// nothing is recorded or sent anywhere.
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const IDLE = 60000, VX = 165, VY = 286; // ms, px per second on a wide screen
  const script = document.currentScript.src;
  const photos = [ // my own landscape photos
    "../img/p-budapest-parliament-at-night.webp", "../img/p-buda-castle.webp", "../img/p-schloss-belvedere.webp",
    "../img/strip-0-2.webp", "../img/p-budapest-green-building.webp", "../img/p-schonbrunn-fountains.webp",
    "../img/strip-1-7.webp", "../img/p-hofburg-at-night.webp", "../img/p-budapest-buildings.webp",
  ].map(path => new URL(path, script).href);

  let last = Date.now(), saver = null;
  const awake = () => { last = Date.now(); };
  const ACTIVITY = ["click", "scroll", "wheel", "keydown", "pointerdown", "touchstart"];
  const watch = target => {
    for (const type of ACTIVITY) target.addEventListener(type, awake, { capture: true, passive: true });
  };
  watch(document);
  // The live demos are windows of their own: what happens there counts too.
  for (const frame of document.querySelectorAll("iframe")) {
    const inside = () => { try { if (frame.contentDocument) watch(frame.contentDocument); } catch { /* not ours */ } };
    frame.addEventListener("load", inside);
    inside();
  }
  document.addEventListener("visibilitychange", awake);

  // Not over an open photo, nor over something being watched.
  const busy = () => document.hidden || document.querySelector("dialog[open], iframe.yt")
    || [...document.querySelectorAll("video")].some(v => !v.paused && !v.muted);

  function start() {
    const screen = document.createElement("div");
    screen.className = "saver";
    screen.setAttribute("aria-hidden", "true");
    const canvas = document.createElement("canvas");
    screen.append(canvas);
    document.body.append(screen);
    const pen = canvas.getContext("2d");
    const images = photos.map(src => { const image = new Image(); image.src = src; return image; });

    let width, height, w, h, x, y, dx = VX, dy = VY, now = 0, before = 0, frame = 0;
    const size = () => {
      const ratio = Math.min(1.5, devicePixelRatio || 1);
      width = innerWidth; height = innerHeight;
      canvas.width = width * ratio; canvas.height = height * ratio;
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      pen.fillStyle = "#000";
      pen.fillRect(0, 0, width, height);
      w = Math.min(400, width * .55); h = w * 2 / 3;
      x = Math.random() * (width - w); y = Math.random() * (height - h);
    };
    const move = time => {
      frame = requestAnimationFrame(move);
      const step = before ? Math.min(.04, (time - before) / 1000) : 0;
      before = time;
      const pace = Math.max(.6, w / 400);
      x += dx * pace * step; y += dy * pace * step;
      let hit = false;
      if (x <= 0 || x >= width - w) { x = Math.min(width - w, Math.max(0, x)); dx = -dx; hit = true; }
      if (y <= 0 || y >= height - h) { y = Math.min(height - h, Math.max(0, y)); dy = -dy; hit = true; }
      if (hit) now = (now + 1) % images.length;
      const picture = images[now];
      if (!picture.naturalWidth) return;
      const crop = Math.min(picture.naturalWidth / w, picture.naturalHeight / h);
      pen.drawImage(picture, (picture.naturalWidth - w * crop) / 2, (picture.naturalHeight - h * crop) / 2,
        w * crop, h * crop, x, y, w, h); // never cleared: that is the trail
    };

    size();
    frame = requestAnimationFrame(move);
    addEventListener("resize", size);

    // Any sign of life closes it. It stays in place while fading, so the click
    // that woke the page does not also press something underneath.
    let from = null;
    const stop = event => {
      if (event.type === "pointermove") {
        from ??= [event.clientX, event.clientY];
        if (Math.hypot(event.clientX - from[0], event.clientY - from[1]) < 6) return;
      }
      if (event.type === "keydown") event.preventDefault();
      for (const type of WAKE) removeEventListener(type, stop, true);
      removeEventListener("resize", size);
      awake();
      screen.classList.add("out");
      setTimeout(() => { cancelAnimationFrame(frame); screen.remove(); saver = null; }, 450);
    };
    const WAKE = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"];
    for (const type of WAKE) addEventListener(type, stop, { capture: true });
    saver = screen;
  }

  setInterval(() => {
    if (busy()) return awake();
    if (!saver && Date.now() - last >= IDLE) start();
  }, 1000);
})();
