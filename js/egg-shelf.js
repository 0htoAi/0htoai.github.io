import { PHYSICS_STEP, FLOOR_HEIGHT, createEgg, createWalls, containEgg, grabEgg } from "./egg-physics.js";

let matterPromise;
function loadMatter(src) {
  if (!matterPromise) {
    matterPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = () => window.Matter?.version === "0.20.0" ? resolve(window.Matter) : reject(new Error("Unexpected physics library."));
      script.onerror = () => reject(new Error("Physics library did not load."));
      document.head.append(script);
    }).catch(error => {
      matterPromise = undefined;
      throw error;
    });
  }
  return matterPromise;
}

export class EggPlayground {
  constructor(Matter, stage, cards, onSelect) {
    this.Matter = Matter;
    this.stage = stage;
    this.cards = cards;
    this.onSelect = onSelect;
    this.engine = Matter.Engine.create({ enableSleeping: true, positionIterations: 8, velocityIterations: 8, constraintIterations: 4 });
    this.records = [];
    this.frame = 0;
    this.lastTime = 0;
    this.accumulator = 0;
    this.grab = null;
    this.destroyed = false;
    this.events = new AbortController();
    this.recordEvents = new AbortController();
    const options = { signal: this.events.signal };
    stage.addEventListener("pointerdown", event => this.pointerDown(event), options);
    stage.addEventListener("pointermove", event => this.pointerMove(event), options);
    stage.addEventListener("pointerup", event => this.pointerEnd(event), options);
    stage.addEventListener("pointercancel", event => this.pointerEnd(event), options);
    stage.addEventListener("lostpointercapture", event => this.pointerEnd(event), options);
    stage.addEventListener("keydown", event => this.keyDown(event), options);
    window.addEventListener("blur", () => this.release(), options);
    document.addEventListener("visibilitychange", () => {
      this.release();
      if (document.hidden) this.pause();
      else this.wake();
    }, options);
    this.resize = new ResizeObserver(() => {
      const width = Math.round(stage.clientWidth);
      const height = Math.round(stage.clientHeight);
      if (width !== this.width || height !== this.height) this.reset();
    });
    this.reset();
    this.resize.observe(stage);
  }

  reset() {
    if (this.destroyed) return;
    this.release();
    this.pause();
    const M = this.Matter;
    M.Composite.clear(this.engine.world, false);
    M.Engine.clear(this.engine);
    this.recordEvents.abort();
    this.recordEvents = new AbortController();
    this.stage.replaceChildren();
    this.width = Math.round(this.stage.clientWidth);
    this.height = Math.round(this.stage.clientHeight);
    const width = Math.min(164, (this.width / this.cards.length) * .78, this.height * .48);
    this.records = this.cards.map((card, i) => {
      const egg = createEgg(M, width, this.width * (i + .5) / this.cards.length, 0);
      const bottom = Math.max(...egg.body.vertices.map(vertex => vertex.y - egg.body.position.y));
      M.Body.setPosition(egg.body, { x: this.width * (i + .5) / this.cards.length, y: this.height - FLOOR_HEIGHT - bottom - 1 });
      const button = document.createElement("button");
      button.type = "button";
      button.className = "play-egg";
      button.dataset.playEgg = String(i);
      button.setAttribute("aria-label", `选中文章：${card.dataset.title}`);
      button.setAttribute("aria-pressed", "false");
      button.setAttribute("aria-describedby", "egg-play-title");
      button.style.width = `${egg.width}px`;
      button.style.height = `${egg.height}px`;
      button.style.transformOrigin = `${egg.origin.x}px ${egg.origin.y}px`;
      const image = card.querySelector(".egg-visual img").cloneNode();
      image.draggable = false;
      button.append(image);
      button.addEventListener("click", () => this.select(i), { signal: this.recordEvents.signal });
      this.stage.append(button);
      return { ...egg, button, card, transform: "" };
    });
    M.Composite.add(this.engine.world, [...createWalls(M, this.width, this.height), ...this.records.map(record => record.body)]);
    if (this.selectedIndex !== undefined) this.select(this.selectedIndex);
    this.render();
    this.wake();
  }

  select(index) {
    const record = this.records[index];
    if (!record) return;
    this.selectedIndex = index;
    for (const [i, egg] of this.records.entries()) egg.button.setAttribute("aria-pressed", String(i === index));
    this.onSelect(record.card);
  }

  point(event) {
    const rect = this.stage.getBoundingClientRect();
    return { x: Math.max(0, Math.min(this.width, event.clientX - rect.left)), y: Math.max(0, Math.min(this.height - FLOOR_HEIGHT, event.clientY - rect.top)) };
  }

  startGrab(index, point, pointerId) {
    this.release();
    this.select(index);
    const record = this.records[index];
    const constraint = grabEgg(this.Matter, record.body, point);
    this.grab = { record, constraint, pointerId };
    this.Matter.Composite.add(this.engine.world, constraint);
    record.button.classList.add("is-grabbed");
    this.wake();
  }

  pointerDown(event) {
    if (!event.isPrimary || event.button !== 0 || this.grab) return;
    const point = this.point(event);
    const hit = this.Matter.Query.point(this.records.map(record => record.body), point).at(-1);
    const index = this.records.findIndex(record => record.body === hit);
    if (index === -1) return;
    event.preventDefault();
    this.records[index].button.focus({ preventScroll: true });
    this.startGrab(index, point, event.pointerId);
    this.stage.setPointerCapture(event.pointerId);
  }

  pointerMove(event) {
    if (this.grab?.pointerId !== event.pointerId) return;
    event.preventDefault();
    Object.assign(this.grab.constraint.pointA, this.point(event));
    this.wake();
  }

  pointerEnd(event) {
    if (this.grab?.pointerId === event.pointerId) this.release();
  }

  keyDown(event) {
    const button = event.target.closest("[data-play-egg]");
    if (!button) return;
    const index = Number(button.dataset.playEgg);
    const record = this.records[index];
    if (event.code === "Space") {
      event.preventDefault();
      if (event.repeat) return;
      if (this.grab?.record === record) this.release();
      else this.startGrab(index, { ...record.body.position }, null);
    } else if (event.key === "Escape" && this.grab) {
      event.preventDefault();
      event.stopPropagation();
      this.release();
    } else if (this.grab?.pointerId === null && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
      event.preventDefault();
      const point = this.grab.constraint.pointA;
      const distance = event.shiftKey ? 48 : 24;
      point.x = Math.max(0, Math.min(this.width, point.x + (event.key === "ArrowRight" ? distance : event.key === "ArrowLeft" ? -distance : 0)));
      point.y = Math.max(0, Math.min(this.height - FLOOR_HEIGHT, point.y + (event.key === "ArrowDown" ? distance : event.key === "ArrowUp" ? -distance : 0)));
      this.wake();
    }
  }

  release() {
    if (!this.grab) return;
    const { record, constraint, pointerId } = this.grab;
    this.grab = null;
    this.Matter.Composite.remove(this.engine.world, constraint);
    record.button.classList.remove("is-grabbed");
    if (pointerId !== null && this.stage.hasPointerCapture(pointerId)) this.stage.releasePointerCapture(pointerId);
    if (!this.destroyed) this.wake();
  }

  pause() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.lastTime = 0;
    this.accumulator = 0;
  }

  wake() {
    if (!this.frame && !this.destroyed && !document.hidden) this.frame = requestAnimationFrame(time => this.tick(time));
  }

  tick(time) {
    this.frame = 0;
    if (this.destroyed || document.hidden) return;
    this.accumulator += this.lastTime ? Math.min(time - this.lastTime, PHYSICS_STEP * 3) : PHYSICS_STEP;
    this.lastTime = time;
    while (this.accumulator >= PHYSICS_STEP) {
      for (const record of this.records) containEgg(this.Matter, record.body, this.width, this.height);
      this.Matter.Engine.update(this.engine, PHYSICS_STEP);
      for (const record of this.records) containEgg(this.Matter, record.body, this.width, this.height);
      this.accumulator -= PHYSICS_STEP;
    }
    this.render();
    if (this.grab || this.records.some(record => !record.body.isSleeping)) this.wake();
    else this.lastTime = 0;
  }

  render() {
    for (const { body, origin, button } of this.records) {
      button.style.transform = `translate(${body.position.x - origin.x}px, ${body.position.y - origin.y}px) rotate(${body.angle}rad)`;
    }
  }

  destroy() {
    this.destroyed = true;
    this.release();
    this.pause();
    this.resize.disconnect();
    this.events.abort();
    this.recordEvents.abort();
    this.Matter.Composite.clear(this.engine.world, false);
    this.Matter.Engine.clear(this.engine);
    this.stage.replaceChildren();
    this.records = [];
  }
}

for (const shelf of document.querySelectorAll("[data-egg-shelf]")) {
  const start = shelf.querySelector("[data-egg-start]");
  const dialog = shelf.querySelector("dialog");
  const stage = shelf.querySelector("[data-egg-stage]");
  const cards = [...shelf.querySelectorAll("[data-egg-card]")];
  const status = shelf.querySelector("[data-egg-status]");
  const empty = shelf.querySelector("[data-egg-empty]");
  const details = shelf.querySelector("[data-egg-details]");
  const selectedTitle = shelf.querySelector("[data-egg-selected-title]");
  const selectedMeta = shelf.querySelector("[data-egg-selected-meta]");
  const read = shelf.querySelector("[data-egg-read]");
  let playground;
  let starting = false;
  let previousHash = "";

  // Explicitly enabled interaction is carried to the next Hugo pager only.
  for (const link of shelf.querySelectorAll("[data-egg-play-pagination] a")) {
    const url = new URL(link.href);
    url.hash = "egg-play";
    link.href = url.href;
  }

  const open = async () => {
    if (starting || dialog.open) return;
    starting = true;
    start.disabled = true;
    start.textContent = "正在进入…";
    status.textContent = "";
    try {
      const Matter = await loadMatter(shelf.dataset.matterSrc);
      previousHash = location.hash === "#egg-play" ? "#egg-shelf" : location.hash;
      empty.hidden = false;
      details.hidden = true;
      document.documentElement.classList.add("has-egg-play");
      dialog.showModal();
      playground = new EggPlayground(Matter, stage, cards, card => {
        empty.hidden = true;
        details.hidden = false;
        selectedTitle.textContent = card.dataset.title;
        selectedMeta.textContent = card.dataset.meta;
        read.href = card.dataset.url;
      });
      history.replaceState(history.state, "", `${location.pathname}${location.search}#egg-play`);
    } catch (error) {
      playground?.destroy();
      playground = undefined;
      if (dialog.open) dialog.close();
      document.documentElement.classList.remove("has-egg-play");
      status.textContent = "互动暂时无法开启，请刷新后重试。文章仍可正常阅读。";
      console.error(error);
    } finally {
      starting = false;
      start.disabled = false;
      start.textContent = "进入奇蛋世界 ↗";
    }
  };

  const close = () => {
    playground?.destroy();
    playground = undefined;
    document.documentElement.classList.remove("has-egg-play");
    if (location.hash === "#egg-play") history.replaceState(history.state, "", `${location.pathname}${location.search}${previousHash}`);
    start.focus({ preventScroll: true });
  };
  start.hidden = false;
  start.addEventListener("click", open);
  shelf.querySelector("[data-egg-close]").addEventListener("click", () => dialog.close());
  shelf.querySelector("[data-egg-reset]").addEventListener("click", () => playground?.reset());
  dialog.addEventListener("close", close);
  dialog.addEventListener("cancel", event => {
    if (playground?.grab) {
      event.preventDefault();
      playground.release();
    }
  });
  // Preserve a paused scene if the browser caches this page for Back navigation.
  window.addEventListener("pagehide", () => { playground?.release(); playground?.pause(); });
  window.addEventListener("pageshow", event => { if (event.persisted) playground?.wake(); });
  if (location.hash === "#egg-play") open();
}
