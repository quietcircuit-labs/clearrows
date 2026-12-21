"use strict";

const CSV = (() => {
  const maxBytes = 10 * 1024 * 1024;
  const maxCells = 500000;
  const maxColumns = 1024;
  const maxRecords = 100001;

  // A physical blank line has no delimiters. Track it separately from a quoted
  // empty field so a malformed short record doesn't silently gain columns.
  function parse(text) {
    if (text.includes("\0")) throw Error("Use a plain UTF-8 CSV without NUL characters.");
    const rows = [];
    let row = [], field = "", quoted = false, closed = false, started = false;
    const start = text.startsWith("\uFEFF") ? 1 : 0;
    function finishField() {
      if (row.length >= maxColumns) throw Error("Limit exceeded: 1,024 columns.");
      row.push(field);
      field = "";
      closed = false;
    }
    function finishRow() {
      const blank = !started;
      if (!rows.length && blank) throw Error("The first row is blank. Start with a header.");
      finishField();
      const width = rows.length ? rows[0].length : row.length;
      if (rows.length >= maxRecords || (rows.length+1)*width > maxCells) {
        throw Error("Limit exceeded: 100,000 data rows or 500,000 cells including headers.");
      }
      if (blank) row = Array(width).fill("");
      if (row.length !== width) {
        throw Error("Record " + (rows.length+1) + " has " + row.length +
          " columns. Expected " + width + ". Check commas and quotes.");
      }
      rows.push(row);
      row = [];
      started = false;
    }
    for (let i = start; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        // Copy a quoted run at once, including commas and line breaks.
        const end = text.indexOf('"', i);
        if (end === -1) throw Error("A quoted field was not closed.");
        field += text.slice(i, end);
        i = end;
        if (text[i+1] === '"') { field += '"'; i++; }
        else { quoted = false; closed = true; }
      } else if (c === "\r" || c === "\n") {
        finishRow();
        if (c === "\r" && text[i+1] === "\n") i++;
      } else {
        started = true;
        if (c === ",") finishField();
        else if (closed) throw Error("Unexpected character after a closing quote.");
        else if (c === '"') {
          if (field) throw Error("Unexpected quote inside an unquoted field.");
          quoted = true;
        } else {
          const from = i;
          while (i+1 < text.length && !',\r\n"'.includes(text[i+1])) i++;
          field = text.slice(from, i+1);
        }
      }
    }
    if (quoted) throw Error("A quoted field was not closed.");
    if (started) finishRow();
    if (!rows.length) throw Error("This CSV is empty.");
    return rows;
  }

  function clean(rows, rules) {
    const result = [], seen = new Set();
    let changed = 0, removed = 0, flagged = 0;
    for (let i = 0; i < rows.length; i++) {
      const source = rows[i];
      const cells = source.map(value => {
        if (!i && rules.headers) return value.trim().replace(/\s+/g, "_");
        return rules.trim ? value.trim() : value;
      });
      if (i && rules.empty && cells.every(value => !value.trim())) {
        removed++;
        continue;
      }
      if (i && rules.dedupe) {
        const key = JSON.stringify(cells);
        if (seen.has(key)) { removed++; continue; }
        seen.add(key);
      }
      cells.forEach((value, j) => {
        if (value !== source[j]) changed++;
        if (formulaLike(value)) flagged++;
      });
      result.push({cells, index:i});
    }
    return {result, changed, removed, flagged};
  }

  // CSV quoting alone doesn't tell spreadsheets to treat formulas as text.
  // Keep signed decimal numbers numeric. This is a precaution, not a guarantee.
  function formulaLike(value) {
    const trimmed = value.trimStart();
    if (/^[+-](?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/.test(trimmed.trimEnd())) return false;
    return /^[\t\r\n]/.test(value) || /^[=+@＝＋－＠-]/.test(trimmed);
  }

  function serialize(result, protect = true) {
    return result.map(({cells}) => cells.map(value => {
      const text = protect && formulaLike(value) ? "'" + value : value;
      // Quote empty values so the last single-column empty record survives.
      return text === "" || /[",\r\n]/.test(text) ? '"' + text.replace(/"/g,'""') + '"' : text;
    }).join(",")).join("\r\n");
  }

  return {maxBytes, parse, clean, serialize};
})();

if (typeof module !== "undefined") module.exports = CSV;
