// The shell's own behaviour. The chat page is a separate view that main.js lays over #panel while it is showing.
const $ = (id) => document.getElementById(id);
const TITLES = { chat: "Chat", models: "Local models" };

document.documentElement.classList.toggle("mac", window.canopy.platform === "darwin");

async function loadModels() {
  const models = await window.canopy.localModels();
  $("list").replaceChildren(...models.map((name) => Object.assign(document.createElement("li"), { textContent: name })));
  $("list").hidden = !models.length;
  $("none").hidden = !!models.length;
  $("count").hidden = !models.length;
  $("count").textContent = models.length;
}

window.canopy.onState(({ page, offline, version }) => {
  $("title").textContent = offline && page === "chat" ? "Offline" : TITLES[page];
  $("version").textContent = version;
  for (const b of document.querySelectorAll("[data-page]")) b.dataset.page === page ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current");
  $("offline").hidden = !(page === "chat" && offline);
  $("models").hidden = page !== "models";
  if (offline) $("reason").textContent = "The page did not load (" + offline + "). Check the internet connection and try again.";
  if (page === "models") loadModels();
});

document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.page) window.canopy.go(b.dataset.page);
  else if (b.dataset.open) window.canopy.open(b.dataset.open);
  else if (b.id === "retry") window.canopy.retry();
  else if (b.id === "refresh") loadModels();
});

loadModels();
