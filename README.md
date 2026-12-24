# FileSure company search

[Live directory](https://company-search-br57.mildscarf257.chatgpt.site) · [Original CSV](https://careers.filesure.in/public/data/companies.csv)

A standalone browser search for 600 fictional Indian companies. It uses the supplied CSV verbatim and runs without an API, account, database, package installation or build step. Queries stay in the browser. Only bookmarked CINs persist in local storage.

## Run it

From the repository root with Python 3 installed, run `python3 -m http.server 8080` and open http://localhost:8080. On Windows, use `py -m http.server 8080`. Serve over HTTP so that modules and the CSV can load.

Run `node --test search.test.mjs` with Node 22 or newer. The tests use Node's built-in runner. To deploy elsewhere, publish the static assets in the repository root as a static site.

## Try these checks

| Input | What to look for |
| --- | --- |
| Manthan Logsitics | Adjacent letters swapped. Filter Telangana and Active to see two companies with exactly the same current name and state. Compare their CINs and dates. |
| Evrline Foods | Quillon Agro India Private Limited appears with its former name. |
| U63241UP2023PTC100009 | Close match for the company whose number ends in 100000. The label warns you to check the exact number. |
| Aarohan Agro Pvt. Ltd. | Two exact normalized matches. Click a name to compare capital, former name and full CIN. |
| zzzzzzzz | No results, with a recovery action. Clear the query to browse all records. |

## Why this design

Only 424 current names occur across 600 rows. Even a state and status together can leave identical names. The list therefore keeps the CIN and incorporation date visible at every width. On small screens cards replace the table layout. Former-name hits explain why a different current name appeared. Saved companies are keyed by CIN so near-twins stay distinct.

## Code map

- **search.mjs** parses the fixed seven-column dataset, normalizes punctuation and legal suffixes, scores both names and CINs and applies filters. A different CSV with quoted fields would require a general parser.
- **app.mjs** renders ten rows at a time, handles the detail dialog and bookmarks, and provides separate recovery actions for overly long queries, impossible filters and no matches.
- **index.html** and **style.css** contain the controls, icons and responsive layouts.
- **search.test.mjs** exercises the search functions against the supplied fixture, including all exact CIN lookups.

## Ranking and limits

Exact matches lead, followed by core names, prefixes, substrings, token matches and then spelling corrections. A current match wins an equal score against a former match. The matcher uses optimal string alignment distance for insertions, deletions, replacements and adjacent transpositions. Short words have tighter tolerances to reduce noise. Company numbers have a separate path for exact and partial numbers and typo correction. A close hit is a suggestion, never proof of identity.

A linear scan is simple at 600 rows. For a real registry, move matching to an indexed service and evaluate rankings on anonymized queries. The current matcher handles Latin-script names and caps queries at 100 characters. It does not transliterate or infer complex aliases.

## A regression caught during AI-assisted development

An early ranking sorted equally strong prefixes alphabetically by current name. Querying Manthan returned Everline Agro Private Limited first because its old name was Manthan Agro Pvt Ltd. The fix uses the matched field as a tie-break before alphabetical sorting. The test named “current prefix beats an equally good old prefix” checks that a current name leads while the historical match remains available.

## Credits

The dataset and [FileSure logo](https://careers.filesure.in/public/logo-dark.png) are supplied by FileSure for this assessment. The page uses the lavender palette from the careers site and Geist, bundled with its SIL Open Font License in OFL.txt. The illustrated skyline is an original SVG. This is a candidate demo using fictional records.
Run the automated tests using node --test search.test.mjs.
