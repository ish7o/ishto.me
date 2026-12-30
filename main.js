const frames = [...document.querySelectorAll(".frame")];
const dialog = document.querySelector(".lightbox");
const image = dialog.querySelector(".lightbox__image");
const captionEl = dialog.querySelector(".lightbox__caption");
const countEl = dialog.querySelector(".lightbox__count");
const source = dialog.querySelector(".lightbox__source");
let current = 0;
let trigger = null;

function show(index) {
  current = (index + frames.length) % frames.length;
  const frame = frames[current];
  const thumb = frame.querySelector("img");
  image.src = thumb.getAttribute("src");
  image.alt = thumb.alt;
  source.href = frame.getAttribute("href");
  captionEl.textContent = thumb.alt || frame.getAttribute("href").split("/").pop();
  countEl.textContent = `(${current + 1} / ${frames.length})`;
}

frames.forEach((frame, index) => {
  frame.addEventListener("click", (event) => {
    event.preventDefault();
    trigger = frame;
    show(index);
    dialog.showModal();
    document.body.style.overflow = "hidden";
    dialog.querySelector(".lightbox__close").focus();
  });
});

function close() {
  dialog.close();
}

dialog.addEventListener("close", () => {
  document.body.style.overflow = "";
  trigger?.focus();
});

dialog.addEventListener("click", (event) => {
  if (event.target === dialog) close();
});

dialog.querySelector(".lightbox__close").addEventListener("click", close);
dialog.querySelector(".lightbox__prev").addEventListener("click", () => show(current - 1));
dialog.querySelector(".lightbox__next").addEventListener("click", () => show(current + 1));

document.addEventListener("keydown", (event) => {
  if (!dialog.open) return;
  if (event.key === "ArrowLeft") show(current - 1);
  if (event.key === "ArrowRight") show(current + 1);
});

// Infer the visitor's hemisphere from their IANA timezone (no prompt, no network).
// Meteorological winter is 3 months: Dec-Feb north, Jun-Aug south.
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
const southernZones = [
  "Australia/", "Antarctica/", "America/Argentina/", "America/Santiago",
  "America/Punta_Arenas", "America/Montevideo", "America/Asuncion",
  "America/La_Paz", "America/Lima", "America/Guayaquil",
  "America/Sao_Paulo", "America/Brasilia", "America/Campo_Grande",
  "America/Cuiaba", "America/Recife", "America/Salvador",
  "America/Fortaleza", "America/Belem", "America/Maceio",
  "America/Manaus", "Pacific/Auckland", "Pacific/Chatham",
  "Pacific/Norfolk", "Pacific/Fiji", "Pacific/Tongatapu",
  "Pacific/Apia", "Pacific/Noumea", "Pacific/Port_Moresby",
  "Pacific/Guadalcanal", "Africa/Johannesburg", "Africa/Maseru",
  "Africa/Mbabane", "Africa/Maputo", "Africa/Windhoek",
  "Africa/Gaborone", "Africa/Harare", "Africa/Lusaka",
  "Africa/Antananarivo", "Asia/Jakarta", "Asia/Makassar",
  "Asia/Jayapura", "Asia/Dili", "Indian/Mauritius",
  "Indian/Reunion", "Indian/Antananarivo"
];
const southern = southernZones.some((prefix) => zone.startsWith(prefix));
const month = new Date().getMonth();
const isWinter = southern
  ? month >= 5 && month <= 7
  : month === 11 || month <= 1;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const snowSetting = new URLSearchParams(location.search).get("snow");
const showSnow =
  !reducedMotion &&
  (snowSetting === "1" || (snowSetting !== "0" && isWinter));

if (showSnow) {
  const hero = document.querySelector(".hero");
  const canvas = document.createElement("canvas");
  canvas.className = "snow";
  canvas.setAttribute("aria-hidden", "true");
  hero.prepend(canvas);
  const ctx = canvas.getContext("2d");

  const step = 12; // px per snowbank column
  let flakes = [];
  let bank = [];
  let growth = [];
  let width = 0;
  let height = 0;
  let last = 0;
  let raf = 0;

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    width = hero.clientWidth;
    height = hero.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cols = Math.ceil(width / step) + 1;
    const phase = Math.random() * Math.PI * 2;
    bank = Array.from({ length: cols }, () => 2 + Math.random() * 4);
    growth = Array.from(
      { length: cols },
      (_, i) => 0.4 + 0.25 * Math.sin(i * 0.18 + phase) + Math.random() * 0.3
    );
    const count = Math.min(110, Math.round((width * height) / 16000));
    flakes = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.8 + Math.random() * 2.2,
      vy: 14 + Math.random() * 26,
      drift: 6 + Math.random() * 14,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.25 + Math.random() * 0.45
    }));
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#efe9e2";

    for (const f of flakes) {
      f.y += f.vy * dt;
      f.phase += dt * 0.6;
      f.x += Math.sin(f.phase) * f.drift * dt;
      if (f.y > height + f.r) {
        f.y = -f.r;
        f.x = Math.random() * width;
      }
      if (f.x < -f.r) f.x = width + f.r;
      if (f.x > width + f.r) f.x = -f.r;
      ctx.globalAlpha = f.alpha;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // The bank grows on its own, independently of the falling flakes.
    const maxDepth = Math.min(80, height * 0.1);
    for (let i = 0; i < bank.length; i++) {
      bank[i] = Math.min(maxDepth, bank[i] + growth[i] * dt);
    }

    // Blend neighbouring columns so settled snow forms a soft, uneven ridge.
    const smooth = bank.slice();
    for (let i = 1; i < bank.length - 1; i++) {
      smooth[i] = bank[i - 1] / 4 + bank[i] / 2 + bank[i + 1] / 4;
    }
    bank = smooth;

    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let i = 0; i < bank.length; i++) {
      ctx.lineTo(i * step, height - bank[i]);
    }
    ctx.lineTo(width, height - bank[bank.length - 1]);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  }

  addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => {
    cancelAnimationFrame(raf);
    if (!document.hidden) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  });

  resize();
  last = performance.now();
  raf = requestAnimationFrame(frame);
}
