// Light/dark toggle. The initial theme is set inline in <head> (no flash);
// this file wires up the button, remembers the choice and keeps the
// browser UI colour (theme-color) in sync.
(() => {
  const root = document.documentElement;
  const colors = { light: "#ffffff", dark: "#141414" };
  const buttons = document.querySelectorAll("[data-theme-toggle]");
  const metas = document.querySelectorAll('meta[name="theme-color"]');

  const sync = () => {
    const theme = root.dataset.theme === "dark" ? "dark" : "light";
    metas.forEach((m) => m.setAttribute("content", colors[theme]));
    buttons.forEach((b) => b.setAttribute("aria-pressed", String(theme === "dark")));
  };

  buttons.forEach((btn) =>
    btn.addEventListener("click", () => {
      const next = root.dataset.theme === "dark" ? "light" : "dark";
      root.dataset.theme = next;
      try {
        localStorage.setItem("theme", next);
      } catch (e) {}
      sync();
    })
  );

  // Dark is the default for everyone; only the button switches to light.
  sync();
})();
