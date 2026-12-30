"use strict";
// Mini Paul stands beside a box: rest, one pose, rest again, then the next one.
(() => {
  const perch = document.querySelector(".perch");
  if (!perch || typeof BUDDY === "undefined") return;

  // Each step: [pose, frame within the pose, milliseconds, how far the box is pushed (px)]
  const cycle = [2, 3, 4, 5, 6, 7];
  const ACTS = [
    [["watch", 1, 200], ["watch", 2, 1500], ["watch", 1, 320], ["watch", 2, 1100], ["watch", 1, 200]],
    [["lean", 0, 320], ["lean", 1, 450], ["lean", 2, 3400], ["lean", 1, 450], ["lean", 0, 320]],
    [["tie", 1, 340], ["tie", 2, 340], ["tie", 1, 300], ["tie", 2, 340], ["tie", 1, 300], ["tie", 2, 700]],
    [["push", 0, 340], ["push", 1, 240],
      ...[...cycle, ...cycle, ...cycle].map((k, i) => ["push", k, 170, Math.min(7, 1 + i * .5)]),
      ["push", 1, 260], ["push", 0, 340]],
    [["jacket", 1, 300], ["jacket", 2, 260], ["jacket", 3, 260], ["jacket", 4, 260], ["jacket", 5, 240],
      ["jacket", 6, 2800], ["jacket", 5, 420], ["jacket", 6, 1500], ["jacket", 7, 900],
      ["jacket", 3, 260], ["jacket", 2, 260], ["jacket", 1, 300]],
  ];
  const REST = ["watch", 0, 2400];

  const buddy = document.createElement("div");
  buddy.className = "buddy";
  buddy.setAttribute("aria-hidden", "true");
  const sprite = document.createElement("i");
  buddy.append(sprite);
  const frames = Object.values(BUDDY.poses).flat().length;
  buddy.style.setProperty("--cw", BUDDY.cell[0] / BUDDY.stand);
  buddy.style.setProperty("--ch", BUDDY.cell[1] / BUDDY.stand);
  buddy.style.setProperty("--wall", BUDDY.wall / BUDDY.stand);
  buddy.style.setProperty("--frames", frames);

  const show = ([pose, k, , push = 0]) => {
    sprite.style.backgroundPositionX = `${BUDDY.poses[pose][k] / (frames - 1) * 100}%`;
    perch.style.setProperty("--push", `${push}px`);
  };

  const run = () => {
    let visible = true, act = 0, step = -1;
    new IntersectionObserver(entries => { visible = entries[0].isIntersecting; }).observe(perch);
    const next = () => {
      // Out of sight: wait, without moving on.
      if (!visible || document.hidden) return setTimeout(next, 600);
      step++;
      if (step >= ACTS[act].length) {
        step = -1;
        act = (act + 1) % ACTS.length;
        show(REST);
        return setTimeout(next, REST[2]);
      }
      show(ACTS[act][step]);
      setTimeout(next, ACTS[act][step][2]);
    };
    show(REST);
    setTimeout(next, 1400);
  };

  // The pictures are fetched after the page itself, so they never slow it down.
  const start = () => {
    const sheet = new Image();
    sheet.onload = () => {
      perch.append(buddy);
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) show(REST);
      else run();
    };
    sheet.src = new URL("../img/buddy.webp", script).href;
  };
  const script = document.currentScript.src;
  if (document.readyState === "complete") start();
  else addEventListener("load", start);
})();
