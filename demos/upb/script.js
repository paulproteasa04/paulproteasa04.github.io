(() => {
  "use strict";

  document.documentElement.classList.add("js");

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.querySelectorAll("main figure").forEach((figure) => {
    const images = figure.querySelectorAll("img");
    if (!images.length) return;
    figure.classList.add("reveal");
    images.forEach((image, index) => {
      image.classList.add("image-reveal");
      image.style.setProperty("--image-reveal-delay", `${Math.min(index * 90, 270)}ms`);
    });
  });
  const revealItems = document.querySelectorAll(".reveal, .image-reveal");

  if ("IntersectionObserver" in window && !reducedMotion) {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    revealItems.forEach((item) => revealObserver.observe(item));
  } else {
    revealItems.forEach((item) => item.classList.add("is-visible"));
  }

  if (window.matchMedia("(hover: none)").matches) {
    document.querySelectorAll(".data-table").forEach((table) => {
      table.addEventListener("click", (event) => {
        const row = event.target.closest("tbody tr");
        if (!row) return;
        const wasTouched = row.classList.contains("is-touched");
        table.querySelectorAll("tbody tr.is-touched").forEach((touchedRow) => {
          touchedRow.classList.remove("is-touched");
        });
        if (!wasTouched) row.classList.add("is-touched");
      });
    });
  }

  const magnifierTarget = document.querySelector("[data-research-magnifier]");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (magnifierTarget && finePointer && !reducedMotion) {
    const wordmark = magnifierTarget.querySelector(".research-wordmark");
    const magnifier = magnifierTarget.querySelector(".research-magnifier");
    const lens = magnifier.querySelector(".research-magnifier__lens");
    const zoomText = wordmark.cloneNode(true);
    const glassSize = { width: 739, height: 740 };
    const lensCenter = { x: 278 / glassSize.width, y: 280 / glassSize.height };
    const lensRadius = 164 / glassSize.width;
    const zoom = 1.55;

    zoomText.removeAttribute("id");
    zoomText.setAttribute("aria-hidden", "true");
    zoomText.classList.add("research-wordmark--magnified");
    lens.append(zoomText);
    magnifierTarget.classList.add("is-magnifier-ready");

    const updateMagnifier = (event) => {
      if (event.pointerType === "touch") return;
      const targetRect = magnifierTarget.getBoundingClientRect();
      const wordmarkRect = wordmark.getBoundingClientRect();
      const size = magnifier.getBoundingClientRect().width;
      const x = event.clientX - targetRect.left;
      const y = event.clientY - targetRect.top;
      const radius = lensRadius * size;

      magnifier.style.left = `${x - lensCenter.x * size}px`;
      magnifier.style.top = `${y - lensCenter.y * size}px`;
      zoomText.style.left = `${radius - (event.clientX - wordmarkRect.left) * zoom}px`;
      zoomText.style.top = `${radius - (event.clientY - wordmarkRect.top) * zoom}px`;
      zoomText.style.transform = `scale(${zoom})`;
    };

    magnifierTarget.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "touch") return;
      updateMagnifier(event);
      magnifierTarget.classList.add("is-magnifier-active");
    });

    magnifierTarget.addEventListener("pointermove", updateMagnifier);

    magnifierTarget.addEventListener("pointerleave", () => {
      magnifierTarget.classList.remove("is-magnifier-active");
    });
  }

  const mobileMenu = document.querySelector(".mobile-nav");
  if (mobileMenu) {
    mobileMenu.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        mobileMenu.open = false;
      });
    });
  }

  const trackRoad = document.querySelector("[data-scroll-road]");
  if (trackRoad) {
    const trackCar = trackRoad.querySelector("[data-scroll-car]");
    const trackStops = [...trackRoad.querySelectorAll("[data-track-target]")].map((stop) => ({
      stop,
      target: document.getElementById(stop.dataset.trackTarget)
    })).filter((item) => item.target);
    let trackFrame = 0;

    const updateTrack = () => {
      trackFrame = 0;
      if (!trackCar || !trackRoad.clientHeight) return;

      const railHeight = trackRoad.clientHeight;
      const carHeight = trackCar.getBoundingClientRect().height || 90;
      const travel = Math.max(0, railHeight - carHeight);
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const scrollProgress = Math.max(0, Math.min(1, window.scrollY / maxScroll));
      const carTop = travel * scrollProgress;
      trackCar.style.top = `${carTop}px`;

      const stopsWithPosition = trackStops.map(({ stop, target }) => {
        const targetPageY = target.getBoundingClientRect().top + window.scrollY;
        const stopScrollY = Math.max(0, Math.min(maxScroll, targetPageY - window.innerHeight * 0.5));
        const stopTop = travel * (stopScrollY / maxScroll) + carHeight / 2;
        stop.style.setProperty("--stop-y", `${(stopTop / railHeight) * 100}%`);
        return { stop, target, stopScrollY };
      });

      let nearest = null;
      let nearestDistance = Infinity;
      stopsWithPosition.forEach((item) => {
        const distance = Math.abs(window.scrollY - item.stopScrollY);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearest = item;
        }
        item.stop.classList.remove("is-active");
        item.stop.removeAttribute("aria-current");
        item.target.classList.remove("track-title-near");
      });

      if (nearest && nearestDistance < Math.max(240, window.innerHeight * 0.3)) {
        nearest.stop.classList.add("is-active");
        nearest.stop.setAttribute("aria-current", "location");
        nearest.target.classList.add("track-title-near");
      }
    };

    const requestTrackUpdate = () => {
      if (!trackFrame) trackFrame = window.requestAnimationFrame(updateTrack);
    };

    trackStops.forEach(({ stop, target }) => {
      stop.addEventListener("click", (event) => {
        event.preventDefault();
        target.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "center" });
      });
    });
    window.addEventListener("scroll", requestTrackUpdate, { passive: true });
    window.addEventListener("resize", requestTrackUpdate);
    trackCar?.addEventListener("load", requestTrackUpdate, { once: true });
    requestTrackUpdate();
  }

  const speedSelect = document.getElementById("speed-select");
  const yawSelect = document.getElementById("yaw-select");
  const yawMarker = document.querySelector("#yaw-marker circle");
  const yawResult = document.getElementById("yaw-result");

  const updateYawChart = () => {
    if (!speedSelect || !yawSelect || !yawMarker || !yawResult) {
      return;
    }

    const speed = Number(speedSelect.value);
    const yaw = Number(yawSelect.value);
    const lateralVelocity = (speed / 3.6) * Math.sin((yaw * Math.PI) / 180);
    const x = 70 + (speed / 80) * 610;
    const y = 270 - (lateralVelocity / 6) * 228;

    yawMarker.setAttribute("cx", x.toFixed(1));
    yawMarker.setAttribute("cy", y.toFixed(1));
    yawResult.textContent = `At ${speed} km/h and ${yaw} degrees yaw: ${lateralVelocity.toFixed(2)} m/s lateral component.`;
  };

  if (speedSelect) {
    speedSelect.addEventListener("change", updateYawChart);
  }
  if (yawSelect) {
    yawSelect.addEventListener("change", updateYawChart);
  }
})();
