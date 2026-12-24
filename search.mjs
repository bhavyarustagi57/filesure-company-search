// The supplied fixture is a seven-column CSV with no quoted fields.
// Fail loudly if a replacement file breaks this contract.
export function readCompanies(csv) {
  const [head, ...lines] = csv.trim().split(/\r?\n/);
  if (
    head !==
      "company_number,name,old_name,state,incorporated,status,paid_up_capital_inr" ||
    csv.includes('"')
  )
    throw Error("Unexpected CSV format");
  const seen = new Set();
  return lines.map((line) => {
    const values = line.split(",");
    const [cin, name, old, state, date, status, capital] = values;
    if (
      values.length !== 7 ||
      seen.has(cin) ||
      !cin ||
      !name ||
      !date ||
      !state ||
      !status ||
      !/^\d+$/.test(capital)
    )
      throw Error("Invalid record");
    seen.add(cin);
    return {
      cin,
      name,
      old,
      state,
      date,
      status,
      capital: Number(capital),
      current: normalize(name),
      previous: normalize(old),
    };
  });
}
function normalize(s) {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f.]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\bpvt\b/g, "private")
    .replace(/\bltd\b/g, "limited");
}
const suffix = /\b(?:private |pvt )?limited$/;
const core = (s) => s.replace(suffix, "").trim();
const compact = (s) => s.replaceAll(" ", "");
// Optimal string alignment: an adjacent transposition costs one edit.
export function distance(a, b) {
  if (a === b) return 0;
  let prior,
    last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        last[j] + 1,
        row[j - 1] + 1,
        last[j - 1] + Number(a[i - 1] !== b[j - 1]),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        row[j] = Math.min(row[j], prior[j - 2] + 1);
    }
    prior = last;
    last = row;
  }
  return last[b.length];
}
const limit = (n) => (n >= 8 ? 2 : n >= 4 ? 1 : 0);
function close(a, b, max = limit(a.length)) {
  if (!max || Math.abs(a.length - b.length) > max) return Infinity;
  const n = distance(a, b);
  return n <= max ? n : Infinity;
}
function nameRank(q, s) {
  if (!s) return Infinity;
  if (q === s) return 0;
  if (core(s) === q || compact(s) === compact(q)) return 2;
  if (s.startsWith(q)) return 4;
  if (s.includes(q) || compact(s).includes(compact(q))) return 7;
  const parts = q.split(" "),
    words = s.split(" ");
  if (parts.length === 1 && parts[0].length < 4) return Infinity;
  if (parts.length > words.length + 1) return Infinity;
  // Each query word must explain a different part of the company name.
  let edits = 0;
  for (const p of parts.sort((a, b) => b.length - a.length)) {
    let best = Infinity,
      idx = -1;
    for (const [i, w] of words.entries()) {
      const alias = w === "private" ? "pvt" : w === "limited" ? "ltd" : null;
      const d = w.startsWith(p)
        ? 0
        : Math.min(
            close(p, w),
            p.length >= 4 ? close(p, w.slice(0, p.length), 1) : Infinity,
            alias ? close(p, alias, 1) : Infinity,
          );
      if (d < best) {
        best = d;
        idx = i;
      }
    }
    if (idx === -1) {
      edits = Infinity;
      break;
    }
    words.splice(idx, 1);
    edits += best;
  }
  if (edits === 0) return 9;
  const joined = compact(q);
  const cost = Math.min(
    edits,
    close(joined, compact(s)),
    close(joined, compact(core(s))),
  );
  return cost <= 3
    ? 20 + cost + (parts.length === s.split(" ").length ? 0 : 0.5)
    : Infinity;
}
function numberRank(q, cin) {
  if (q === cin) return 0;
  if (cin.includes(q)) return 3;
  if (q.length < 5) return Infinity;
  if (q.length <= 7 && /^\d+$/.test(q)) return 20 + close(q, cin.slice(-6), 1);
  return 20 + close(q, cin, q.length >= 15 ? 2 : 1);
}
export function search(rows, raw) {
  const input = raw.trim();
  if (!input)
    return rows.map((company) => ({ company, score: 0, via: "name" }));
  if (input.length > 100) return [];
  const q = normalize(input);
  if (!q) return [];
  const id = compact(q).toUpperCase();
  const results = [];
  for (const company of rows) {
    const numeric = /\d{2}/.test(id) || /^\d+$/.test(id);
    const current = numeric
      ? numberRank(id, company.cin)
      : nameRank(q, company.current);
    const previous = numeric ? Infinity : nameRank(q, company.previous);
    const score = Math.min(current, previous);
    if (Number.isFinite(score))
      results.push({
        company,
        score,
        via: numeric ? "cin" : previous < current ? "old" : "name",
      });
  }
  return results;
}
export function refine(
  matches,
  { state = "", status = "", savedOnly = false, sort = "best" },
  saved = new Set(),
) {
  return matches
    .filter(
      ({ company: c }) =>
        (!state || c.state === state) &&
        (!status || c.status === status) &&
        (!savedOnly || saved.has(c.cin)),
    )
    .sort((a, b) => {
      const x = a.company,
        y = b.company;
      const first =
        sort === "new"
          ? y.date.localeCompare(x.date)
          : sort === "old"
            ? x.date.localeCompare(y.date)
            : sort === "az"
              ? 0
              : a.score - b.score ||
                Number(a.via === "old") - Number(b.via === "old");
      return (
        first ||
        x.name.localeCompare(y.name) ||
        x.state.localeCompare(y.state) ||
        x.cin.localeCompare(y.cin)
      );
    });
}
