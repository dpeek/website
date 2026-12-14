import "./site-chrome.js";

const printButton = document.querySelector("[data-print-resume]");
printButton.hidden = false;
printButton.addEventListener("click", () => window.print());
