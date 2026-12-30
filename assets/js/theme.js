"use strict";
// Runs before the page is painted, so the right theme shows from the start.
try { document.documentElement.dataset.theme = localStorage.getItem("theme") || "light"; }
catch { document.documentElement.dataset.theme = "light"; }
// The signature plays on a first visit and on reload, not between our own pages.
try {
  const [entry] = performance.getEntriesByType("navigation");
  if (entry?.type !== "reload" && document.referrer.startsWith(location.origin + "/"))
    document.documentElement.classList.add("quick");
} catch { /* keep the loader */ }
// Added from script so the fonts never hold back the first paint.
document.head.append(Object.assign(document.createElement("link"), {
  rel: "stylesheet",
  href: "https://fonts.googleapis.com/css2?family=Inter+Tight:wght@300;400;500;600;800&family=Geist+Mono&display=swap",
}));
