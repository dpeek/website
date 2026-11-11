const printButton = document.querySelector('[data-print-resume]');
printButton.hidden = false;
printButton.addEventListener('click', () => window.print());

// Match the home page's header/footer clearance while the résumé scrolls as
// one continuous document. The shared CSS handles elevation and footer reveal.
const header = document.querySelector('.site-header');
function measureHeader() {
  document.documentElement.style.setProperty('--snap-header-height', `${header.getBoundingClientRect().height + 16}px`);
}
new ResizeObserver(measureHeader).observe(header);
document.fonts.ready.then(measureHeader);
measureHeader();
