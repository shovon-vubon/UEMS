// Apply the saved appearance before the page paints, including offline pages.
function applyWorkspaceTheme() {
  const dark = localStorage.getItem("theme") === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#15221c" : "#174e3b");
}
applyWorkspaceTheme();
window.addEventListener("uems-theme", applyWorkspaceTheme);
window.addEventListener("storage", (event) => {
  if (event.key === "theme" || event.key === null) {
    window.dispatchEvent(new Event("uems-theme"));
  }
});
