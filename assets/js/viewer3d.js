"use strict";
// Scroll-driven 3D story, plain WebGL2 (no libraries).

(function () {
  const VERTEX = `#version 300 es
  in vec3 position;
  uniform mat4 viewProjection, model;
  uniform vec2 shift;
  out vec3 world;
  void main() {
    vec4 w = model * vec4(position, 1.0);
    world = w.xyz;
    gl_Position = viewProjection * w;
    gl_Position.xy += shift * gl_Position.w;
  }`;
  const FRAGMENT = `#version 300 es
  precision highp float;
  in vec3 world;
  uniform vec3 eye, color, background;
  uniform float fade, clipLow, clipHigh;
  out vec4 pixel;
  void main() {
    if (world.x > clipHigh || world.x < clipLow) discard; // cutaway
    // Flat normals from screen derivatives keep the CAD edges crisp.
    vec3 n = normalize(cross(dFdx(world), dFdy(world)));
    vec3 v = normalize(eye - world);
    if (dot(n, v) < 0.0) n = -n;
    vec3 key = normalize(vec3(-0.5, -0.7, 0.8)), fill = normalize(vec3(0.8, 0.3, 0.2));
    float light = 0.35 + 0.25 * (n.z * 0.5 + 0.5) + 0.65 * max(dot(n, key), 0.0) + 0.25 * max(dot(n, fill), 0.0);
    float spec = pow(max(dot(n, normalize(key + v)), 0.0), 40.0) * 0.25;
    float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.28;
    vec3 c = color * light + spec + rim;
    pixel = vec4(mix(c, background, fade), 1.0);
  }`;

  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);
  const clamp01 = v => Math.min(1, Math.max(0, v));
  const outExpo = t => t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
  const outCubic = t => 1 - Math.pow(1 - t, 3);

  // The words of each step are tied to the scroll: headline rows rise out of a
  // slot, then leave through its top edge; the rest fades up and away.
  function textTimeline(steps, still) {
    const items = steps.map((el, n) => ({ el, n, on: null,
      rows: [...el.querySelectorAll(".ln-i")],
      parts: [...el.querySelectorAll("[data-p]")].map(p => ({ el: p, from: +p.dataset.p })) }));

    // The very first headline assembles letter by letter out of a blur.
    let letter = 0;
    for (const row of items[0].rows) {
      const words = row.textContent.split(" ");
      row.textContent = "";
      words.forEach((word, w) => {
        for (const char of word) {
          const span = document.createElement("span");
          span.className = "ch";
          span.style.setProperty("--i", letter++);
          span.textContent = char;
          row.append(span);
        }
        if (w < words.length - 1) row.append(" ");
      });
    }

    return at => {
      for (const item of items) {
        const n = item.n;
        const enter = n === 0 ? 1 : clamp01((at - (n - .5)) / .3);
        const leave = n === items.length - 1 ? 1 : clamp01((n + .5 - at) / .22);
        const on = enter > 0 && leave > 0;
        if (on !== item.on) { item.on = on; item.el.classList.toggle("active", on); }
        if (!on) continue;
        const gone = 1 - smooth(leave);
        item.rows.forEach((row, i) => {
          const lag = i / (2 * item.rows.length);
          const v = n === 0 ? 1 : outExpo(clamp01((enter - lag) / (1 - lag)));
          row.style.opacity = Math.min(1, v * 2.5) * (1 - gone * .6);
          if (!still) row.style.transform = `translate3d(0, ${(1 - v) * 112 - gone * 112}%, 0)`;
        });
        for (const part of item.parts) {
          const v = n === 0 ? 1 : outCubic(clamp01((enter - part.from) / (1 - part.from)));
          part.el.style.opacity = v * leave;
          if (!still) part.el.style.transform = `translateY(${20 * (1 - v)}px)`;
        }
      }
    };
  }

  function multiply(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++)
        for (let k = 0; k < 4; k++) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
    return out;
  }
  function camera(eye, target, aspect, fov) {
    const z = unit(sub(eye, target)), x = unit(cross([0, 0, 1], z)), y = cross(z, x);
    const view = new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
      -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
    const f = 1 / Math.tan(fov / 2), near = 10, far = 6000;
    const projection = new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0,
      0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
    return multiply(projection, view);
  }
  // Rotation about an axis parallel to X through (y, z): the DRS hinge.
  function hinge(angle, y, z) {
    const c = Math.cos(angle), s = Math.sin(angle);
    return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, y - c * y + s * z, z - s * y - c * z, 1]);
  }

  // Download with progress, so a slow connection shows what is happening.
  async function download(url, progress) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    const total = +response.headers.get("Content-Length") || 0;
    const reader = response.body.getReader(), chunks = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;
      progress(total ? Math.min(1, received / total) : .5);
    }
    let data = new Blob(chunks);
    const magic = new Uint8Array(await data.slice(0, 2).arrayBuffer());
    if (magic[0] === 0x1f && magic[1] === 0x8b) // some servers already unpack it
      data = await new Response(data.stream().pipeThrough(new DecompressionStream("gzip"))).blob();
    return data.arrayBuffer();
  }

  async function start(stage) {
    const canvas = stage.querySelector("canvas");
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: true });
    if (!gl) { stage.classList.add("no-webgl"); return; }
    const loading = stage.querySelector(".stage-loading");
    const loadingBar = loading.querySelector("i"), loadingText = loading.querySelector("span");

    const compile = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      return shader;
    };
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    gl.useProgram(program);
    const u = {};
    for (const name of ["viewProjection", "model", "shift", "eye", "color", "background", "fade", "clipLow", "clipHigh"])
      u[name] = gl.getUniformLocation(program, name);
    const position = gl.getAttribLocation(program, "position");

    const base = stage.dataset.model;
    canvas.addEventListener("webglcontextlost", () =>
      fail(stage, "The 3D view stopped (graphics were reset). Reload the page to restart it."));
    const [listing, blob] = await Promise.all([
      fetch(`${base}.json`).then(r => r.json()),
      download(`${base}.mesh`, done => {
        loadingBar.style.width = `${done * 100}%`;
        loadingText.textContent = `Loading 3D model ${Math.round(done * 100)}%`;
      }),
    ]);
    let offset = 0;
    const parts = listing.map(info => {
      const packed = new Uint16Array(blob, offset, info.vertices * 3);
      offset += Math.ceil(info.vertices * 6 / 4) * 4;
      const points = new Float32Array(info.vertices * 3);
      for (let i = 0; i < points.length; i++) points[i] = info.low[i % 3] + packed[i] * info.step[i % 3];
      const delta = new Int32Array(blob, offset, info.indices);
      offset += info.indices * 4;
      const indices = new Uint32Array(info.indices);
      for (let i = 0, last = 0; i < indices.length; i++) indices[i] = last += delta[i];

      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
      return { name: info.name, vao, count: info.indices, fade: 0 };
    });
    loading.hidden = true;
    stage.classList.add("is-in");

    const steps = [...stage.querySelectorAll(".step")];
    const keys = steps.map(s => JSON.parse(s.dataset.key));
    const counter = stage.querySelector(".stage-count");
    const title = stage.querySelector(".stage-title");
    const bar = stage.querySelector(".stage-bar i");
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tellStory = textTimeline(steps, still);
    const tags = steps.map(s => s.dataset.tag && JSON.parse(s.dataset.tag));
    const tag = stage.querySelector(".stage-tag"), tagText = tag.querySelector("span");
    let smoothed = null;

    let drag = 0, dragging = null;
    canvas.addEventListener("pointerdown", e => { dragging = e.clientX; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", e => {
      if (dragging === null) return;
      drag -= (e.clientX - dragging) * .4;
      dragging = e.clientX;
    });
    for (const type of ["pointerup", "pointercancel"]) canvas.addEventListener(type, () => { dragging = null; });

    const state = { az: keys[0].az, el: keys[0].el, dist: keys[0].dist, target: [...keys[0].target], drs: 0, cut: 0 };
    const HOLD = .32; // part of the way between two steps spent turning on one of them
    let visible = false, active = -1;
    new IntersectionObserver(entries => {
      const was = visible;
      visible = entries[0].isIntersecting;
      if (visible && !was) requestAnimationFrame(draw);
    }).observe(stage);

    function draw(time) {
      if (!visible) return;
      const rect = stage.getBoundingClientRect();
      const travel = Math.max(1, rect.height - innerHeight);
      const raw = Math.min(1, Math.max(0, -rect.top / travel)) * (steps.length - 1);
      // A little inertia, so wheel steps turn into one continuous move.
      smoothed = smoothed === null || still ? raw : lerp(smoothed, raw, .14);
      const at = Math.abs(smoothed - raw) < .001 ? raw : smoothed;
      const i = Math.min(steps.length - 2, Math.floor(at));
      const f = at - i;
      const t = smooth(Math.min(1, Math.max(0, (f - HOLD) / (1 - 2 * HOLD))));
      const a = keys[i], b = keys[i + 1];
      const now = Math.round(at);
      if (now !== active) {
        active = now;
        counter.textContent = String(now + 1).padStart(2, "0");
        title.textContent = steps[now].dataset.title;
      }
      bar.style.width = `${(at / (steps.length - 1)) * 100}%`;
      tellStory(at);

      // Scrolling always turns the model, also while it rests on a part.
      const from = a.az + Math.min(f, HOLD) * (a.spin ?? 70);
      const to = b.az - Math.min(1 - f, HOLD) * (b.spin ?? 70);
      // Pull back while travelling, so each part arrives with a small zoom.
      const pull = still ? 1 : 1 + .22 * Math.sin(Math.PI * t);

      const ease = still ? 1 : .1;
      state.az = lerp(state.az, lerp(from, to, t), ease);
      state.el = lerp(state.el, lerp(a.el, b.el, t), ease);
      state.dist = lerp(state.dist, lerp(a.dist, b.dist, t) * pull, ease);
      state.target = state.target.map((v, k) => lerp(v, lerp(a.target[k], b.target[k], t), ease));
      state.drs = lerp(state.drs, lerp(a.drs || 0, b.drs || 0, t), still ? 1 : .14);
      state.cut = lerp(state.cut, lerp(a.cut || 0, b.cut || 0, t), still ? 1 : .12);

      const ratio = Math.min(2, devicePixelRatio || 1);
      const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      gl.enable(gl.DEPTH_TEST);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const wide = w > h;
      const sway = still ? 0 : Math.sin(time / 2400) * 3;
      const az = (state.az + drag + sway) * Math.PI / 180, el = state.el * Math.PI / 180;
      const dist = state.dist * (wide ? Math.max(1, 1.5 / (w / h)) : Math.min(2.4, 1.25 / (w / h)));
      const eye = [state.target[0] + dist * Math.cos(el) * Math.sin(az),
        state.target[1] - dist * Math.cos(el) * Math.cos(az), state.target[2] + dist * Math.sin(el)];
      const viewProjection = camera(eye, state.target, w / h, .6);
      const shift = [wide ? .2 : 0, wide ? 0 : .14];
      gl.uniformMatrix4fv(u.viewProjection, false, viewProjection);
      gl.uniform2fv(u.shift, shift);
      gl.uniform3fv(u.eye, eye);

      const dark = document.documentElement.dataset.theme === "dark";
      gl.uniform3fv(u.background, dark ? [.06, .06, .075] : [.925, .925, .937]);
      const focus = keys[now].focus;
      for (const part of parts) {
        const name = part.name.replace("-cap", ""), lid = name !== part.name;
        const flap = name === "flap";
        part.fade = lerp(part.fade, focus && !focus.includes(name) ? .62 : 0, still ? 1 : .12);
        // Slide both endplates away to show the aerofoil profiles.
        const cutting = (name === "wing" || flap) && state.cut > .001;
        if (lid && !cutting) continue;
        const low = lerp(-345, -250, state.cut), high = lerp(40, -62, state.cut);
        gl.uniform1f(u.fade, part.fade);
        gl.uniform1f(u.clipLow, cutting && !lid ? low : -1e6);
        gl.uniform1f(u.clipHigh, cutting && !lid ? high : 1e6);
        const tone = flap ? (dark ? [.13, .17, .78] : [.02, .03, .52]) : (dark ? [.34, .35, .38] : [.2, .21, .23]);
        gl.uniform3fv(u.color, lid ? tone.map(v => v * 1.35 + .04) : tone);
        // The hinge pins sit at y = 82.3, z = 230 in the CAD export.
        const model = hinge(flap ? -state.drs * .78 : 0, 82.3, 229.96);
        gl.bindVertexArray(part.vao);
        // The cut aerofoils are hollow shells: a flat lid closes each end.
        for (const x of lid ? [low + .1, high - .1] : [0]) {
          model[12] = x;
          gl.uniformMatrix4fv(u.model, false, model);
          gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_INT, 0);
        }
      }
      placeTag(tags[now], 1 - clamp01((Math.abs(at - now) - .18) / .14), viewProjection, shift);
      requestAnimationFrame(draw);
    }

    // A small label pinned to a point of the model.
    function placeTag(info, strength, m, shift) {
      tag.hidden = !info || strength <= 0;
      if (tag.hidden) return;
      let p = info.at;
      if (info.part === "flap") {
        const h = hinge(-state.drs * .78, 82.3, 229.96);
        p = [0, 1, 2].map(r => h[r] * p[0] + h[4 + r] * p[1] + h[8 + r] * p[2] + h[12 + r]);
      }
      const clip = [0, 1, 3].map(r => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
      const x = (clip[0] / clip[2] + shift[0] + 1) / 2 * canvas.clientWidth;
      const y = (1 - clip[1] / clip[2] - shift[1]) / 2 * canvas.clientHeight;
      tag.style.transform = `translate(${x}px, ${y}px)`;
      tag.style.opacity = strength;
      if (tagText.textContent !== info.label) tagText.textContent = info.label;
    }
  }

  function fail(stage, message) {
    stage.querySelector(".stage-loading").hidden = true;
    stage.querySelector(".stage-error").textContent = `${message} Here is the story in text.`;
    stage.classList.add("no-webgl");
  }

  document.querySelectorAll(".stage3d").forEach(stage => start(stage).catch(error => {
    console.error(error);
    fail(stage, /mesh|json|fetch|network|gzip|[0-9]{3}/i.test(`${error.message}`)
      ? "The 3D model did not download. Check your connection and reload the page."
      : "The 3D view needs WebGL, which is off or unavailable in this browser.");
  }));
})();
