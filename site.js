const openingFilm = document.querySelector("#opening-film");
const openingToggle = document.querySelector("#opening-toggle");

function updateOpeningControl() {
  const action = openingFilm.paused ? "Play" : "Pause";
  openingToggle.textContent = action;
  openingToggle.setAttribute("aria-label", action + " opening animation");
}
openingFilm.controls = false;
openingToggle.hidden = false;
openingToggle.addEventListener("click", () => {
  if (openingFilm.paused) openingFilm.play().catch(updateOpeningControl);
  else openingFilm.pause();
});
openingFilm.addEventListener("play", updateOpeningControl);
openingFilm.addEventListener("pause", updateOpeningControl);
updateOpeningControl();

// Start each inline film as soon as its first visible frames can be requested.
// Once playback starts, leave further pauses and seeks to the viewer.
for (const film of document.querySelectorAll("video[autoplay]")) {
  let visible = false;
  let pending = false;
  const observer = "IntersectionObserver" in window ? new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    startFilm();
  }) : null;
  function startFilm() {
    if (!visible || document.hidden || pending || !film.paused) return;
    pending = true;
    film.muted = true;
    film.preload = "auto";
    film.play().catch(() => {}).finally(() => { pending = false; });
  }
  function stopWaiting() {
    observer?.disconnect();
    film.removeEventListener("canplay", startFilm);
    document.removeEventListener("visibilitychange", startFilm);
  }
  film.addEventListener("playing", stopWaiting, { once: true });
  film.addEventListener("canplay", startFilm);
  document.addEventListener("visibilitychange", startFilm);
  if (observer) observer.observe(film);
  else { visible = true; startFilm(); }
}

const contents = document.querySelector("#contents");
const menuToggle = document.querySelector("#menu-toggle");
const compactLayout = window.matchMedia("(max-width: 56rem)");
const sectionLinks = [...contents.querySelectorAll("a")];
const sections = sectionLinks.map(link => document.querySelector(link.hash));

function setMenuOpen(open) {
  menuToggle.setAttribute("aria-expanded", String(open));
  contents.hidden = compactLayout.matches && !open;
}

function updateLayout() {
  menuToggle.hidden = !compactLayout.matches;
  setMenuOpen(false);
  updateCurrentSection();
}

function updateCurrentSection() {
  const readingLine = compactLayout.matches ? menuToggle.closest(".rail-top").offsetHeight + 65 : 90;
  let current = sections[0];
  for (const section of sections) {
    if (section.getBoundingClientRect().top <= readingLine) current = section;
  }
  if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 3) {
    current = sections[sections.length - 1];
  }
  for (const link of sectionLinks) {
    if (link.hash === "#" + current.id) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}

menuToggle.addEventListener("click", () => setMenuOpen(contents.hidden));
contents.addEventListener("click", event => {
  if (event.target.closest("a")) setMenuOpen(false);
});
document.querySelector(".monogram").addEventListener("click", () => setMenuOpen(false));
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && compactLayout.matches && !contents.hidden) {
    setMenuOpen(false);
    menuToggle.focus();
  }
});
compactLayout.addEventListener("change", updateLayout);
let scrollPending = false;
window.addEventListener("scroll", () => {
  if (scrollPending) return;
  scrollPending = true;
  requestAnimationFrame(() => {
    updateCurrentSection();
    scrollPending = false;
  });
}, { passive: true });
window.addEventListener("load", updateCurrentSection);
document.querySelectorAll("details").forEach(detail => {
  detail.addEventListener("toggle", updateCurrentSection);
});
updateLayout();

const tabList = document.querySelector(".method-tabs");
const tabs = [...tabList.querySelectorAll('[role="tab"]')];
function selectTab(selected) {
  for (const tab of tabs) {
    const active = tab === selected;
    const panel = document.getElementById(tab.getAttribute("aria-controls"));
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
    panel.hidden = !active;
  }
}
for (const tab of tabs) {
  const panel = document.getElementById(tab.getAttribute("aria-controls"));
  panel.setAttribute("role", "tabpanel");
  panel.setAttribute("aria-labelledby", tab.id);
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", event => {
    const index = tabs.indexOf(tab);
    const destinations = {
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1
    };
    if (!(event.key in destinations)) return;
    event.preventDefault();
    const nextTab = tabs[destinations[event.key]];
    selectTab(nextTab);
    nextTab.focus();
  });
}
selectTab(tabs[0]);
tabList.hidden = false;

const filmDialog = document.querySelector("#film-dialog");
const player = document.querySelector("#film-player");
const filmTitle = document.querySelector("#film-title");
const filmCaption = document.querySelector("#film-caption");

if (typeof filmDialog.showModal === "function") {
  for (const link of document.querySelectorAll("[data-film]")) {
    link.addEventListener("click", event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      filmTitle.textContent = link.querySelector(".clip-title").textContent;
      filmCaption.textContent = link.dataset.caption;
      player.setAttribute("aria-label", filmTitle.textContent);
      player.poster = link.querySelector("img").src;
      player.src = link.href;
      filmDialog.showModal();
      document.body.classList.add("film-open");
      // Native controls are available if the browser requires a second tap to play.
      player.play().catch(() => {});
    });
  }
  document.querySelector("#close-film").addEventListener("click", () => filmDialog.close());
  filmDialog.addEventListener("click", event => {
    if (event.target !== filmDialog) return;
    const bounds = filmDialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) filmDialog.close();
  });
  filmDialog.addEventListener("close", () => {
    player.pause();
    player.removeAttribute("src");
    player.load();
    document.body.classList.remove("film-open");
  });
}

const copyButton = document.querySelector("#copy-citation");
const citation = document.querySelector("#bibtex");
const copyStatus = document.querySelector("#copy-status");
let resetCopyLabel;
copyButton.hidden = false;
copyButton.addEventListener("click", async () => {
  let copied = false;
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(citation.textContent);
      copied = true;
    } catch {
      // A local file or a browser preference may require selection-based copying.
    }
  }
  if (!copied) {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(citation);
    selection.removeAllRanges();
    selection.addRange(range);
    copied = document.execCommand("copy");
    if (copied) selection.removeAllRanges();
  }
  copyButton.textContent = copied ? "Copied" : "Text selected";
  copyStatus.textContent = copied ? "BibTeX copied to clipboard." : "Citation selected. Use the system copy command.";
  clearTimeout(resetCopyLabel);
  resetCopyLabel = setTimeout(() => {
    copyButton.textContent = "Copy";
    copyStatus.textContent = "";
  }, 2400);
});
