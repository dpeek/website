import { cardOffsets, locateCard } from "./deck-position.js";

const deck = document.querySelector(".card-deck");
const cards = [...deck.querySelectorAll("[data-card]")];
const header = document.querySelector(".site-header");
const links = [...document.querySelectorAll('a[href^="#"]')];
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let offsets = [];
let active = 0;
let frame = 0;

function measure() {
  // Share the real sticky-header clearance with native snapping and the GL.
  const inset = header.getBoundingClientRect().height + 16;
  document.documentElement.style.setProperty(
    "--snap-header-height",
    `${inset}px`,
  );
  offsets = cardOffsets(cards, scrollY, inset);
  for (const copy of deck.querySelectorAll(".card-copy")) {
    if (copy.scrollHeight > copy.clientHeight + 1) copy.tabIndex = 0;
    else copy.removeAttribute("tabindex");
  }
  scheduleUpdate();
}

function update() {
  frame = 0;
  const position = locateCard(scrollY, offsets);
  active = position.mix < 0.5 ? position.index : position.next;
  deck.dataset.activeCard = cards[active].id;
  deck.dataset.sceneProgress = (position.index + position.mix).toFixed(3);
  document.documentElement.style.setProperty(
    "--active-accent",
    getComputedStyle(cards[active]).getPropertyValue("--section-accent").trim(),
  );
  for (const link of links) {
    // Mark the active section in the main navigation.
    if (!link.closest(".site-header")) continue;
    if (link.hash === `#${cards[active].id}`)
      link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
}

function scheduleUpdate() {
  if (!frame) frame = requestAnimationFrame(update);
}

function goTo(index, animate = true) {
  measure();
  const target = Math.max(0, Math.min(cards.length - 1, index));
  // The last snap can coincide with maximum scroll. Round outward so fractional
  // mobile layout pixels cannot leave it just short and snap to the prior card.
  const top =
    target === cards.length - 1 ? Math.ceil(offsets[target]) : offsets[target];
  window.scrollTo({
    top,
    behavior: animate && !motion.matches ? "smooth" : "auto",
  });
  if (animate) history.replaceState(null, "", `#${cards[target].id}`);
  scheduleUpdate();
}

for (const link of links) {
  const index = cards.findIndex((card) => `#${card.id}` === link.hash);
  if (index < 0) continue;
  link.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    goTo(index);
  });
}
window.addEventListener("scroll", scheduleUpdate, { passive: true });
window.addEventListener("resize", measure, { passive: true });
deck.addEventListener("keydown", (event) => {
  if (event.target !== deck) return;
  const targets = {
    ArrowUp: active - 1,
    ArrowDown: active + 1,
    Home: 0,
    End: cards.length - 1,
  };
  if (!(event.key in targets)) return;
  event.preventDefault();
  goTo(targets[event.key]);
});
window.addEventListener("hashchange", () => {
  const index = cards.findIndex((card) => `#${card.id}` === location.hash);
  if (index >= 0) goTo(index);
});
const observer = new ResizeObserver(measure);
observer.observe(header);
cards.forEach((card) => observer.observe(card));
measure();
const initial = cards.findIndex((card) => `#${card.id}` === location.hash);
if (initial >= 0) goTo(initial, false);
// Native anchor restoration can run after module execution and initial layout.
// Reapply the measured target once assets have settled, unless the user moved.
let interacted = false;
for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) {
  window.addEventListener(
    type,
    () => {
      interacted = true;
    },
    { once: true, passive: true },
  );
}
window.addEventListener(
  "load",
  () =>
    requestAnimationFrame(() => {
      if (initial >= 0 && !interacted) goTo(initial, false);
    }),
  { once: true },
);
document.fonts.ready.then(measure);

const debugToggle = document.querySelector("[data-ribbon-debug-toggle]");
if (
  debugToggle &&
  ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
) {
  function updateDebugToggle() {
    const enabled = document.documentElement.dataset.ribbonDebug === "true";
    debugToggle.setAttribute("aria-pressed", String(enabled));
    debugToggle.textContent = `Guides: ${enabled ? "on" : "off"}`;
    window.dispatchEvent(new Event("ribbondebugchange"));
  }

  debugToggle.hidden = false;
  debugToggle.addEventListener("click", () => {
    document.documentElement.dataset.ribbonDebug =
      document.documentElement.dataset.ribbonDebug === "true"
        ? "false"
        : "true";
    updateDebugToggle();
  });
  updateDebugToggle();
}
