export const $ = (id) => document.getElementById(id);
export const say = (message) =>
  ($("status").textContent = message?.message ?? message);
export const press = (el, on) => el.setAttribute("aria-pressed", String(on));
export function button(text, action) {
  const b = document.createElement("button");
  b.textContent = text;
  b.onclick = () => Promise.resolve().then(action).catch(say);
  return b;
}
function theme() {
  const dark = localStorage.theme !== "light";
  document.documentElement.classList.toggle("dark", dark);
  $("theme").textContent = dark ? "☀" : "☾";
  press($("theme"), dark);
}
theme();
$("theme").onclick = () => {
  localStorage.theme = localStorage.theme === "light" ? "dark" : "light";
  theme();
};
window.addEventListener("storage", theme);
