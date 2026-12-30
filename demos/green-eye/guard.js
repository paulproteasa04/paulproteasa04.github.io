"use strict";
// Demo of the home page only: every other link explains why it stays closed.
document.documentElement.classList.add("js");
document.addEventListener("click", event => {
  const link = event.target.closest("a[href]");
  if (!link || (link.getAttribute("href").startsWith("#") && !link.hasAttribute("data-locked"))) return;
  event.preventDefault();
  event.stopPropagation();
  let notice = document.querySelector(".locked");
  if (!notice) {
    notice = document.createElement("dialog");
    notice.className = "locked";
    notice.innerHTML = '<form method="dialog"><button aria-label="Close">×</button></form>'
      + "<strong>Not public</strong><p>This part of the project contains confidential information "
      + "or material protected by copyright, so only the home page is shown here.</p>";
    document.body.append(notice);
  }
  notice.showModal();
}, true);
