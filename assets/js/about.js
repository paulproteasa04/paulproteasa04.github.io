"use strict";
// About page. 01-04: Mini Paul pushes each section off to the right and the next
// one follows 250px behind him. 05: the page holds still while the photos slide.
(() => {
  const walk = document.querySelector(".walk");
  const reel = document.querySelector(".reel");
  if (!walk || !reel) return;

  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const wideEnough = matchMedia("(min-width: 900px) and (min-height: 560px)");
  const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v));

  const view = walk.firstElementChild;
  const panels = [...view.querySelectorAll(":scope > .about-section")];
  const reelView = reel.firstElementChild;
  const rows = [...reel.querySelectorAll(".strip-row")];
  const speed = [1, .7, .85];
  const GAP = 250;      // px between the walker and the section behind him
  const PACE = 1.3;     // px of movement for each px scrolled
  const CYCLE = [2, 3, 4, 5, 6, 7];

  let walker = null, hurtUntil = 0, plan = null, shown = 0, frame = 0, reelSpan = 0, reelTop = 0;

  function measure() {
    // ---- the photo rows
    reel.classList.toggle("on", !still.matches);
    reel.style.height = "";
    reelView.style.top = "";
    reelSpan = 0;
    if (!still.matches) {
      const tall = reelView.offsetHeight;
      if (tall <= innerHeight) {
        reelTop = (innerHeight - tall) / 2;
        reelSpan = Math.max(600, ...rows.map(row => row.scrollWidth - row.clientWidth));
        reelView.style.top = `${reelTop}px`;
        reel.style.height = `${tall + reelSpan}px`;
      } else {
        reel.classList.remove("on");
      }
    }

    // ---- the walk
    const on = wideEnough.matches && !still.matches && walker !== null;
    walk.classList.toggle("on", on);
    walk.style.height = "";
    for (const panel of panels) { panel.style.transform = ""; panel.style.removeProperty("--fit"); }
    plan = null;
    if (on) {
      // Shrink a section that is taller than the screen.
      for (const panel of panels) {
        for (let fit = 1; fit > .62 && panel.scrollHeight > panel.clientHeight + 1; fit -= .04) {
          panel.style.setProperty("--fit", fit - .04);
        }
      }
      const width = panels[0].offsetWidth, left = panels[0].offsetLeft;
      const contact = walker.el.offsetHeight * BUDDY.wall / BUDDY.cell[1]; // his hands, from his left edge
      const hold = innerHeight * .4;
      const parts = [];
      let at = 0;
      panels.forEach((panel, i) => {
        const last = i === panels.length - 1;
        const push = last ? width * .8 : contact + GAP + width;
        const enter = left - contact + walker.el.offsetWidth; // from off screen to the wall
        parts.push({ start: at, hold, enter, push });
        at += hold + enter / PACE + push / PACE;
      });
      plan = { parts, width, left, contact, length: at };
      walk.style.height = `${at + innerHeight}px`;
    }
    shown = target();
    paint();
  }

  const target = () => plan ? clamp(-walk.getBoundingClientRect().top, 0, plan.length) : 0;

  function place() {
    const { parts, width, left, contact } = plan;
    let i = parts.length - 1;
    while (i > 0 && shown < parts[i].start) i--;
    const part = parts[i];
    const local = shown - part.start - part.hold;
    const enter = part.enter / PACE;
    const moved = clamp((local - enter) * PACE, 0, part.push);       // how far this section has gone
    const walked = clamp(local * PACE, 0, part.enter + part.push);   // how far he has walked
    const behind = -(width + GAP + contact);

    panels.forEach((panel, k) => {
      let x = -3 * innerWidth;                                       // waiting, well off screen
      if (k === i) x = moved;
      else if (k === i + 1) x = moved + behind;
      panel.style.transform = `translate3d(${x}px, 0, 0)`;
    });

    const away = local <= 0;
    walker.el.style.visibility = away ? "hidden" : "visible";
    const from = -walker.el.offsetWidth, wall = left - contact;
    const x = local < enter ? from + (wall - from) * clamp(local / enter) : wall + moved;
    walker.el.style.transform = `translate3d(${x}px, 0, 0)`;
    if (performance.now() < hurtUntil) walker.show("push", 0);
    else walker.show("push", CYCLE[Math.floor(walked / 34) % CYCLE.length]);
  }

  function paint() {
    frame = 0;
    if (plan) {
      const goal = target();
      shown += (goal - shown) * .16;                                  // a little glide
      if (Math.abs(goal - shown) < .6) shown = goal;
      place();
      if (shown !== goal) frame = requestAnimationFrame(paint);
    }
    if (reelSpan) {
      const progress = clamp((reelTop - reel.getBoundingClientRect().top) / reelSpan);
      rows.forEach((row, i) => { row.scrollLeft = progress * (row.scrollWidth - row.clientWidth) * speed[i % 3]; });
    }
  }

  const request = () => { if (!frame) frame = requestAnimationFrame(paint); };
  addEventListener("scroll", request, { passive: true });

  // Reaching a link with the keyboard brings its section to the middle.
  view.addEventListener("focusin", event => {
    const i = panels.findIndex(panel => panel.contains(event.target));
    if (!plan || i < 0 || !event.target.matches(":focus-visible")) return;
    scrollTo({ top: walk.getBoundingClientRect().top + scrollY + plan.parts[i].start, behavior: "instant" });
  });

  let pending;
  const again = () => { clearTimeout(pending); pending = setTimeout(measure, 150); };
  addEventListener("resize", again);
  wideEnough.addEventListener("change", again);
  addEventListener("load", again);
  measure();

  if (Paul) Paul.ready.then(() => {
    walker = Paul.make();
    walker.el.classList.add("walker");
    view.append(walker.el);
    Paul.sensitive(walker.el, ms => {
      hurtUntil = performance.now() + ms;
      request();
      setTimeout(request, ms + 20);
    });
    measure();
  });
})();
