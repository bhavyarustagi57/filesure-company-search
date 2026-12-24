import { readCompanies, search, refine } from "./search.mjs";
const $ = (s) => document.querySelector(s);
const q = $("#q"),
  state = $("#state"),
  status = $("#condition"),
  order = $("#order"),
  dialog = $("dialog"),
  panel = $("#panel");
const icon = (id) => '<svg aria-hidden="true"><use href="#' + id + '"/></svg>';
const esc = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
const date = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const formatDate = (c) => date.format(new Date(c.date));
const size = 10;
let records = [],
  saved = new Set(),
  savedOnly = false,
  page = 1,
  timer;
const cls = {
  Active: "active",
  "Strike Off": "off",
  "Under Liquidation": "liquid",
  Amalgamated: "merged",
};
const badge = (c) =>
  '<span class="badge ' + cls[c.status] + '">' + esc(c.status) + "</span>";
const tile = (c) =>
  '<span class="tile t' +
  (Number(c.cin.slice(-4)) % 5) +
  '">' +
  icon("office") +
  "</span>";
function toast(msg) {
  const el = $(".toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (el.hidden = true), 2400);
}
function bookmark(c, full = false) {
  const on = saved.has(c.cin),
    label = on ? "Remove from saved" : "Save company";
  return (
    '<button data-save="' +
    esc(c.cin) +
    '" title="' +
    label +
    '" aria-label="' +
    label +
    " " +
    esc(c.name) +
    " " +
    esc(c.cin) +
    '" aria-pressed="' +
    on +
    '">' +
    icon("bookmark") +
    (full ? label : "") +
    "</button>"
  );
}
function mark(text) {
  const parts = q.value
    .trim()
    .split(/[^a-z0-9]+/i)
    .filter((v) => v.length >= 2);
  if (!parts.length || parts.length > 12) return esc(text);
  return text
    .split(new RegExp("(" + parts.join("|") + ")", "ig"))
    .map((v, i) => (i % 2 ? "<mark>" + esc(v) + "</mark>" : esc(v)))
    .join("");
}
function row({ company: c, via, score }) {
  const former =
    via === "old" ? "<small>Formerly " + mark(c.old) + "</small>" : "";
  const close =
    score >= 20
      ? '<small class="approx">Close ' +
        (via === "cin" ? "CIN" : "name") +
        " match</small>"
      : "";
  return (
    '<div class="row grid">' +
    '<div class="entity">' +
    tile(c) +
    '<div><button class="name" data-open="' +
    c.cin +
    '">' +
    mark(c.name) +
    "</button>" +
    former +
    '<div class="cin">' +
    mark(c.cin) +
    "</div>" +
    close +
    "</div></div>" +
    '<div class="state">' +
    esc(c.state) +
    '</div><div class="date">' +
    formatDate(c) +
    '</div><div class="status">' +
    badge(c) +
    "</div>" +
    '<div class="actions">' +
    bookmark(c) +
    icon("right") +
    "</div></div>"
  );
}
function empty(title, description, label, action) {
  $("#results").innerHTML =
    '<div class="empty">' +
    icon("search") +
    "<h3>" +
    title +
    '</h3><p></p><button class="primary">' +
    label +
    "</button></div>";
  $(".empty p").textContent = description;
  $(".empty button").onclick = action;
}
function reset() {
  q.value = state.value = status.value = "";
  order.value = "best";
  savedOnly = false;
  refresh();
  q.focus();
}
function refresh() {
  page = 1;
  render();
}
function render() {
  if (!records.length) return;
  const raw = q.value.trim(),
    filtered = state.value || status.value;
  const matches = search(records, raw);
  const hits = refine(
    matches,
    { state: state.value, status: status.value, sort: order.value, savedOnly },
    saved,
  );
  const n = hits.length,
    pages = Math.ceil(n / size);
  page = Math.min(page, pages || 1);
  const start = (page - 1) * size;
  $("#saved").setAttribute("aria-pressed", savedOnly);
  $("#count").textContent = saved.size;
  $("#clear").hidden = !q.value;
  $("#reset").hidden = !(
    raw ||
    filtered ||
    savedOnly ||
    order.value !== "best"
  );
  $("#summary").textContent =
    n + (savedOnly ? " saved" : "") + (n === 1 ? " company" : " companies");
  $("#pages").innerHTML = "";
  if (!n) {
    if (raw.length > 100)
      return empty(
        "Search is too long",
        "Use up to 100 characters. Try just the distinctive part of the name or the 21-character CIN.",
        "Clear search",
        clearQuery,
      );
    if (savedOnly && !saved.size)
      return empty(
        "No saved companies yet",
        "Select the bookmark beside a company to keep it on this device.",
        "Browse companies",
        reset,
      );
    if (filtered && refine(matches, { savedOnly }, saved).length)
      return empty(
        "No companies match these filters",
        "Remove the state and status filters to see matches for this search.",
        "Clear filters",
        () => {
          state.value = status.value = "";
          refresh();
        },
      );
    if (savedOnly && matches.length)
      return empty(
        "No matches in saved companies",
        "Expand your search to the entire directory.",
        "Search all companies",
        () => {
          savedOnly = false;
          refresh();
        },
      );
    return empty(
      "No companies found",
      "Check the spelling, leave out “Private Limited”, or try a former name or company number.",
      "Start over",
      reset,
    );
  }
  $("#results").innerHTML =
    '<div class="table"><div class="head grid"><span>Company name & CIN</span><span>State</span><span>Incorporated</span><span>Status</span></div>' +
    hits
      .slice(start, start + size)
      .map(row)
      .join("") +
    "</div>";
  if (pages <= 1) return;
  let nav =
    "<span>" +
    (start + 1) +
    "–" +
    Math.min(start + size, n) +
    " of " +
    n +
    '</span><button data-page="' +
    (page - 1) +
    '" aria-label="Previous page" ' +
    (page === 1 ? "disabled" : "") +
    ">" +
    icon("right") +
    "</button>";
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 1)
      nav +=
        '<button data-page="' +
        i +
        '" ' +
        (i === page ? 'aria-current="page"' : "") +
        ">" +
        i +
        "</button>";
    else if (i === page - 2 || i === page + 2) nav += "…";
  }
  $("#pages").innerHTML =
    nav +
    '<button data-page="' +
    (page + 1) +
    '" aria-label="Next page" ' +
    (page === pages ? "disabled" : "") +
    ">" +
    icon("right") +
    "</button>";
}
function showCompany(c) {
  const info = [
    ["CIN", c.cin],
    ["State", c.state],
    ["Incorporated", formatDate(c)],
    ["Paid-up capital", money.format(c.capital)],
    ["Former name", c.old || "None listed"],
  ];
  panel.innerHTML =
    tile(c) +
    '<h2 id="heading">' +
    esc(c.name) +
    "</h2>" +
    badge(c) +
    "<dl>" +
    info.map(([k, v]) => "<dt>" + k + "</dt><dd>" + esc(v) + "</dd>").join("") +
    '</dl><div class="buttons">' +
    bookmark(c, true) +
    '<button class="primary" id="copyCin">' +
    icon("copy") +
    "Copy CIN</button></div>";
  $("#copyCin").onclick = async () => {
    try {
      await navigator.clipboard.writeText(c.cin);
      $("#copyCin").textContent = "Copied";
    } catch {
      $("#copyCin").textContent = "Select CIN above";
    }
  };
  if (!dialog.open) dialog.showModal();
}
function clearQuery() {
  q.value = "";
  refresh();
  q.focus();
}
$("#clear").onclick = clearQuery;
$("#reset").onclick = reset;
$("#saved").onclick = () => {
  savedOnly = !savedOnly;
  refresh();
};
$("#dismiss").onclick = () => dialog.close();
$("#tips").onclick = () => {
  panel.innerHTML =
    '<h2 id="heading">Search tips</h2><h3>Start with a distinctive word</h3><p>Try Manthan or Manthan Logistics. Abbreviations such as Pvt Ltd work too. Close spellings are marked in the results.</p><h3>Look up a former name</h3><p>Try Everline Foods. The current name appears first, with the matching former name below it.</p><h3>Check the company number</h3><p>Paste the Corporate Identification Number (CIN) or its last six digits. Verify the full CIN before relying on a close match.</p><h3>Keep a shortlist</h3><p>Bookmarks stay in this browser. This demo uses fictional records.</p>';
  dialog.showModal();
};
dialog.onclick = (e) => {
  if (e.target === dialog && !panel.contains(e.target)) {
    const r = dialog.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      dialog.close();
  }
};
document.addEventListener("click", (e) => {
  const save = e.target.closest("[data-save]");
  if (save) {
    const id = save.dataset.save;
    if (saved.has(id)) saved.delete(id);
    else saved.add(id);
    try {
      localStorage.setItem("filesure:saved", JSON.stringify([...saved]));
    } catch {
      toast("Saved for this session only");
    }
    render();
    if (dialog.open) showCompany(records.find((c) => c.cin === id));
    document
      .querySelector(
        (dialog.open ? "dialog " : "") + '[data-save="' + id + '"]',
      )
      ?.focus({ preventScroll: true });
    return;
  }
  const company = e.target.closest(".row")?.querySelector("[data-open]");
  if (company) showCompany(records.find((c) => c.cin === company.dataset.open));
  const pg = e.target.closest("[data-page]");
  if (pg) {
    page = Number(pg.dataset.page);
    render();
    $(".controls").scrollIntoView();
    $("#summary").focus({ preventScroll: true });
  }
});
q.oninput = refresh;
q.onkeydown = (e) => {
  if (e.key === "Escape") clearQuery();
};
for (const el of [state, status, order]) el.onchange = refresh;
$("form").onsubmit = (e) => {
  e.preventDefault();
  refresh();
  q.blur();
  if (innerWidth < 740) $(".controls").scrollIntoView();
};
for (const button of document.querySelectorAll(".examples button"))
  button.onclick = () => {
    q.value = button.textContent;
    refresh();
    q.focus();
  };
async function start() {
  try {
    const response = await fetch("./companies.csv");
    if (!response.ok) throw Error();
    records = readCompanies(await response.text());
    if (!records.length) throw Error();
    for (const [select, key] of [
      [state, "state"],
      [status, "status"],
    ])
      for (const value of [...new Set(records.map((r) => r[key]))].sort())
        select.add(new Option(value, value));
    try {
      const ids = new Set(
        JSON.parse(localStorage.getItem("filesure:saved") || "[]"),
      );
      saved = new Set(records.filter((c) => ids.has(c.cin)).map((c) => c.cin));
    } catch {}
    render();
  } catch {
    $("#summary").textContent = "Directory unavailable";
    empty(
      "Could not load company records",
      "Check your connection and retry.",
      "Retry",
      () => location.reload(),
    );
  }
}
start();
