"use strict";
// Mini Paul. Beside a box he rests, strikes a pose, rests again; about.js also
// borrows him to push sections across the screen.
const Paul = (() => {
  if (typeof BUDDY === "undefined") return null;
  const script = document.currentScript.src;
  const frames = Object.values(BUDDY.poses).flat().length;

  function make() {
    const el = document.createElement("div");
    el.className = "buddy";
    el.setAttribute("aria-hidden", "true");
    const sprite = document.createElement("i");
    el.append(sprite);
    el.style.setProperty("--cw", BUDDY.cell[0] / BUDDY.stand);
    el.style.setProperty("--ch", BUDDY.cell[1] / BUDDY.stand);
    el.style.setProperty("--wall", BUDDY.wall / BUDDY.stand);
    el.style.setProperty("--frames", frames);
    const show = (pose, k) => {
      sprite.style.backgroundPositionX = `${BUDDY.poses[pose][k] / (frames - 1) * 100}%`;
    };
    return { el, show };
  }

  // Each step: [pose, frame within the pose, milliseconds]
  const acts = {
    watch: [["watch", 1, 200], ["watch", 2, 1500], ["watch", 1, 320], ["watch", 2, 1100], ["watch", 1, 200]],
    tie: [["tie", 1, 340], ["tie", 2, 340], ["tie", 1, 300], ["tie", 2, 340], ["tie", 1, 300], ["tie", 2, 700]],
    jacket: [["jacket", 1, 300], ["jacket", 2, 260], ["jacket", 3, 260], ["jacket", 4, 260], ["jacket", 5, 240],
      ["jacket", 6, 2800], ["jacket", 5, 420], ["jacket", 6, 1500], ["jacket", 7, 900],
      ["jacket", 3, 260], ["jacket", 2, 260], ["jacket", 1, 300]],
  };

  // Two clicks or taps less than 0.2 s apart hurt.
  function sensitive(el, react) {
    let last = -1000, over;
    el.addEventListener("pointerdown", event => {
      event.preventDefault();
      const again = event.timeStamp - last < 200;
      last = event.timeStamp;
      if (!again) return;
      el.classList.remove("ouch");
      void el.offsetWidth; // restart the shake
      el.classList.add("ouch");
      clearTimeout(over);
      over = setTimeout(() => el.classList.remove("ouch"), 1100);
      react(1100);
    });
  }

  // The pictures are fetched after the page itself, so they never slow it down.
  const ready = new Promise(resolve => {
    const start = () => {
      const sheet = new Image();
      sheet.onload = resolve;
      sheet.src = new URL("../img/buddy.webp", script).href;
    };
    if (document.readyState === "complete") start();
    else addEventListener("load", start);
  });

  return { make, sensitive, ready, acts };
})();

(() => {
  const perch = document.querySelector(".perch");
  if (!perch || !Paul) return;

  // Each step: [pose, frame within the pose, milliseconds, how far the box is pushed (px)]
  const cycle = [2, 3, 4, 5, 6, 7];
  const ACTS = [
    Paul.acts.watch,
    [["lean", 0, 320], ["lean", 1, 450], ["lean", 2, 3400], ["lean", 1, 450], ["lean", 0, 320]],
    Paul.acts.tie,
    [["push", 0, 340], ["push", 1, 240],
      ...[...cycle, ...cycle, ...cycle].map((k, i) => ["push", k, 170, Math.min(7, 1 + i * .5)]),
      ["push", 1, 260], ["push", 0, 340]],
    Paul.acts.jacket,
  ];
  const REST = ["watch", 0, 2400];

  const buddy = Paul.make();
  const show = ([pose, k, , push = 0]) => {
    buddy.show(pose, k);
    perch.style.setProperty("--push", `${push}px`);
  };

  const run = () => {
    let visible = true, act = 0, step = -1, timer;
    new IntersectionObserver(entries => { visible = entries[0].isIntersecting; }).observe(perch);
    const later = (ms) => { timer = setTimeout(next, ms); };
    const next = () => {
      // Out of sight: wait, without moving on.
      if (!visible || document.hidden) return later(600);
      step++;
      if (step >= ACTS[act].length) {
        step = -1;
        act = (act + 1) % ACTS.length;
        show(REST);
        return later(REST[2]);
      }
      show(ACTS[act][step]);
      later(ACTS[act][step][2]);
    };
    show(REST);
    later(1400);
    // Ouch: drop the pose, frown, then start again from rest.
    Paul.sensitive(buddy.el, ms => {
      clearTimeout(timer);
      show(["push", 0]);
      timer = setTimeout(() => { step = -1; show(REST); later(REST[2]); }, ms);
    });
  };

  Paul.ready.then(() => {
    perch.append(buddy.el);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) show(REST);
    else run();
  });
})();
