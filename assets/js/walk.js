"use strict";
// Mini Paul pushes each section off to the right and the next one follows 250px
// behind him (About, front wing). About also holds still while the photos slide.
(() => {
  const walk = document.querySelector(".walk");
  const reel = document.querySelector(".reel");
  if (!walk) return;

  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const wideEnough = matchMedia("(min-width: 900px) and (min-height: 560px)");
  const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v));

  const view = walk.firstElementChild;
  const panels = [...view.querySelectorAll(":scope > section")];
  const reelView = reel?.firstElementChild;
  const rows = [...(reel?.querySelectorAll(".strip-row") ?? [])];
  const speed = [1, .7, .85];
  const GAP = 250;      // px between the walker and the section behind him
  const PACE = 1.3;     // px of movement for each px scrolled
  const CYCLE = [2, 3, 4, 5, 6, 7];
  const COME = 1100;    // ms to walk up to the bar
  const BORED = 10000;  // ms of leaning before he finds something to do

  let walker = null, hurtUntil = 0, plan = null, shown = 0, frame = 0, reelSpan = 0, reelTop = 0;
  // What he is doing: "away", "coming" (walking up to the bar), "resting" against it, or "pushing".
  let mode = "away", since = 0, at = 0, idle = 0, lastAct = "";

  function measure() {
    clearTimeout(idle);
    mode = "away";
    // ---- the photo rows
    reel?.classList.toggle("on", !still.matches);
    if (reel) reel.style.height = reelView.style.top = "";
    reelSpan = 0;
    if (reel && !still.matches) {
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
      let from = 0;
      panels.forEach((panel, i) => {
        const last = i === panels.length - 1;
        // After the last one he keeps going until he is out of sight too.
        const push = last ? innerWidth - left + contact + 30 : contact + GAP + width;
        parts.push({ start: from, hold, push });
        from += hold + push / PACE;
      });
      plan = { parts, width, left, contact, length: from };
      walk.style.height = `${from + innerHeight}px`;
    }
    shown = target();
    paint();
  }

  const target = () => plan ? clamp(-walk.getBoundingClientRect().top, 0, plan.length) : 0;

  function stand(x) {
    at = x;
    walker.el.style.transform = `translate3d(${x}px, 0, 0)`;
  }

  // Against the bar: settle into the lean, and every ten seconds do something.
  function lean() {
    clearTimeout(idle);
    mode = "resting";
    const wall = plan.left - plan.contact;
    const rest = () => {
      stand(wall);
      walker.show("lean", 2);
      idle = setTimeout(fidget, BORED);
    };
    const fidget = () => {
      const choices = Object.keys(Paul.acts).filter(name => name !== lastAct);
      lastAct = choices[Math.floor(Math.random() * choices.length)];
      const steps = Paul.acts[lastAct];
      let step = 0;
      stand(wall - 14); // facing us, he needs a little room beside the bar
      const next = () => {
        if (step >= steps.length) return rest();
        const [pose, k, ms] = steps[step++];
        walker.show(pose, k);
        idle = setTimeout(next, ms);
      };
      next();
    };
    stand(wall);
    walker.show("lean", 1);
    idle = setTimeout(rest, 220);
  }

  function place() {
    const { parts, width, left, contact } = plan;
    let i = parts.length - 1;
    while (i > 0 && shown < parts[i].start) i--;
    const part = parts[i];
    const local = shown - part.start - part.hold;
    const moved = clamp(local * PACE, 0, part.push); // how far this section has gone
    const behind = -(width + GAP + contact);

    panels.forEach((panel, k) => {
      let x = -3 * innerWidth;                        // waiting, well off screen
      if (k === i) x = moved;
      else if (k === i + 1) x = moved + behind;
      panel.style.transform = `translate3d(${x}px, 0, 0)`;
    });

    const wall = left - contact, now = performance.now();
    const hurt = now < hurtUntil;

    if (moved > 0) { // shoving the section along
      clearTimeout(idle);
      mode = "pushing";
      walker.el.style.visibility = "visible";
      stand(wall + moved);
      walker.show("push", hurt ? 0 : CYCLE[Math.floor(moved / 34) % CYCLE.length]);
      return false;
    }
    // The section stands still. Wait for it to be in view before he shows up.
    if (walk.getBoundingClientRect().top > innerHeight * .35) {
      clearTimeout(idle);
      mode = "away";
      walker.el.style.visibility = "hidden";
      return false;
    }
    walker.el.style.visibility = "visible";
    if (mode === "resting") {
      if (hurt) { clearTimeout(idle); mode = "hurt"; stand(wall - 14); walker.show("push", 0); return true; }
      return false;
    }
    if (mode === "hurt") {
      if (hurt) return true;
      lean();
      return false;
    }
    if (mode === "pushing" && Math.abs(at - wall) < 60) { lean(); return false; }
    if (mode !== "coming") { mode = "coming"; since = now; }
    const t = clamp((now - since) / COME), from = -walker.el.offsetWidth;
    stand(from + (wall - from) * t);
    walker.show("walk", Math.floor((wall - from) * t / 26) % 4); // upright, hands by his sides
    if (t < 1) return true;
    lean();
    return false;
  }

  function paint() {
    frame = 0;
    if (plan) {
      const goal = target();
      shown += (goal - shown) * .16;                                  // a little glide
      if (Math.abs(goal - shown) < .6) shown = goal;
      const moving = place();
      if (shown !== goal || moving) frame = requestAnimationFrame(paint);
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
