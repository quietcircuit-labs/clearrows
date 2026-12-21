"use strict";

const $ = id => document.getElementById(id);
const example = 'Item code,Category,Units\r\n  A-01  , Paper ,12\r\nB-02,Ink,8\r\nA-01,Paper,12\r\n,,\r\nC-03,Clips,16';
let original = [], cleaned = [], showOriginal = false, request = 0;
const urls = new Set();
const ruleNames = ["trim", "empty", "dedupe", "headers"];

function busy(value) {
  $("loading").hidden = !value;
  $("download").disabled = value;
}

function clear() {
  request++;
  busy(false);
  original = [];
  cleaned = [];
  for (const url of urls) URL.revokeObjectURL(url);
  urls.clear();
  for (const id of ["thead","tbody","fileinfo","filename","summary","viewcount","error","risk"]) {
    $(id).replaceChildren();
  }
  $("file").value = "";
  $("workspace").hidden = true;
  $("drop").hidden = false;
  $("protect").checked = true;
  for (const id of ruleNames) $(id).checked = $(id).defaultChecked;
  $("choose").focus();
}

function openText(text, filename) {
  const rows = CSV.parse(text);
  original = rows;
  showOriginal = false;
  $("protect").checked = true;
  $("filename").textContent = filename;
  $("drop").hidden = true;
  $("workspace").hidden = false;
  $("error").textContent = "";
  $("fileinfo").textContent = (rows.length-1) + " data rows · " + rows[0].length + " columns";
  update();
  $("filename").focus();
}

async function openFile(files) {
  const token = ++request;
  $("error").textContent = "";
  busy(true);
  try {
    const file = files[0];
    if (files.length !== 1 || !/\.csv$/i.test(file.name)) throw Error("Choose one .csv file.");
    if (file.size > CSV.maxBytes) throw Error("The limit is 10 MiB. Try a smaller CSV.");
    let text;
    try {
      text = new TextDecoder("utf-8", {fatal:true, ignoreBOM:true}).decode(await file.arrayBuffer());
    } catch {
      throw Error("Could not read the file. Check that it is UTF-8 text.");
    }
    if (token === request) openText(text, file.name);
  } catch (error) {
    if (token !== request) return;
    $("error").textContent = error.message + (original.length ? " Your previous CSV is still open." : "");
    $("error").focus();
  } finally {
    if (token === request) busy(false);
  }
}

function update() {
  if (!original.length) return;
  const rules = Object.fromEntries(ruleNames.map(id => [id, $(id).checked]));
  const {result, changed, removed, flagged} = CSV.clean(original, rules);
  cleaned = result;
  $("summary").textContent = changed + " cells changed in kept rows · " + removed +
    " rows removed · " + (cleaned.length-1) + " data rows ready";
  $("safety").hidden = !flagged;
  $("risk").textContent = flagged + " cells may be read as formulas. Protection adds an apostrophe to these values in the download only. Check untrusted files before opening them in a spreadsheet.";
  render();
}

function render() {
  $("cleanTab").setAttribute("aria-pressed", String(!showOriginal));
  $("originalTab").setAttribute("aria-pressed", String(showOriginal));
  const count = (showOriginal ? original.length : cleaned.length) - 1;
  const columns = original[0].length;
  $("thead").replaceChildren();
  $("tbody").replaceChildren();
  // Render only the preview, even when the user switches to the original.
  for (let i = 0; i <= Math.min(count, 100); i++) {
    const index = showOriginal ? i : cleaned[i].index;
    const cells = showOriginal ? original[i] : cleaned[i].cells;
    const row = document.createElement("tr");
    const label = document.createElement("th");
    label.scope = i ? "row" : "col";
    label.textContent = i ? String(index) : "#";
    row.append(label);
    cells.slice(0, 50).forEach((value,j) => {
      const cell = document.createElement(i ? "td" : "th");
      if (!i) cell.scope = "col";
      const preview = value.length > 500 ? value.slice(0,500) + "…" : value;
      cell.textContent = preview;
      cell.title = preview;
      if (value !== original[index][j]) cell.className = "changed";
      row.append(cell);
    });
    $(i ? "tbody" : "thead").append(row);
  }
  $("viewcount").textContent = Math.min(100,count) + " of " + count + " rows · " +
    Math.min(columns,50) + " of " + columns + " columns";
  $("table").setAttribute("aria-label", showOriginal ? "Original CSV" : "Cleaned CSV");
}

$("download").onclick = () => {
  if (!cleaned.length) return;
  const csv = CSV.serialize(cleaned, $("protect").checked);
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], {type:"text/csv;charset=utf-8"}));
  urls.add(url);
  const link = document.createElement("a");
  link.href = url;
  link.download = "cleaned.csv";
  link.click();
  setTimeout(() => { if (urls.delete(url)) URL.revokeObjectURL(url); }, 1500);
};

$("clear").onclick = clear;
$("choose").onclick = $("replace").onclick = () => $("file").click();
$("file").onchange = event => {
  const files = Array.from(event.target.files);
  event.target.value = "";
  if (files.length) openFile(files);
};
$("demo").onclick = () => {
  request++;
  busy(false);
  openText(example, "example.csv");
};
for (const id of ruleNames) $(id).onchange = update;
$("cleanTab").onclick = () => { showOriginal = false; render(); };
$("originalTab").onclick = () => { showOriginal = true; render(); };
for (const type of ["drop", "dragover"]) {
  window.addEventListener(type, e => {
    if (e.dataTransfer.types.includes("Files")) e.preventDefault();
  });
}
const drop = $("drop");
drop.ondragover = e => {
  e.preventDefault();
  drop.classList.add("drag");
};
drop.ondragleave = () => drop.classList.remove("drag");
drop.ondrop = e => {
  e.preventDefault();
  drop.classList.remove("drag");
  openFile(Array.from(e.dataTransfer.files));
};
