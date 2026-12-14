// Continuous pages share the home page's sticky-header/footer proportions.
const header = document.querySelector(".site-header");
function measureHeader() {
  document.documentElement.style.setProperty(
    "--snap-header-height",
    `${header.getBoundingClientRect().height + 16}px`,
  );
}
new ResizeObserver(measureHeader).observe(header);
document.fonts.ready.then(measureHeader);
measureHeader();
