// Print button for the A4 poster page. External script so the strict CSP
// (script-src 'self') allows it without inline handlers.
const printButton = document.querySelector('.toolbar button');

if (printButton) {
  printButton.addEventListener('click', () => window.print());
}
