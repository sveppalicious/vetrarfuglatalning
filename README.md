# Vetrarfuglatalning úr eBird

A small, unofficial page for winter bird count volunteers who count with eBird. They paste their
eBird checklists, fill in the form's other fields, and download the official Excel count form
(2026–27) filled in, to send to Náttúrufræðistofnun as usual.

The page: https://sveppalicious.github.io/vetrarfuglatalning/ (GitHub Pages). The eBird key
lives in a small Cloudflare Worker that the page calls.

Made by Sverrir as a personal tool. It isn't part of Náttúrufræðistofnun's winter count site.

## How it works

- **The page** (`public/`, logic in `src/`) runs in the browser and is published on GitHub Pages
  by `.github/workflows/pages.yml` on every push to `main`. Names, addresses and weather stay
  in the browser and end up only in the downloaded file. "Muna …" keeps name, email, address and
  area in the browser's `localStorage`.
- **The server piece** (`worker/`) is a Cloudflare Worker. Its only job is to fetch a checklist
  from eBird with the API key, which must not be in the page. Browsers may call it only from the
  sites in `ALLOWED_ORIGINS` (`wrangler.toml`); the page finds it through the `checklist-api`
  meta tag in `public/index.html`. Locally, `npm run dev` ignores that address and fetches through
  its own copy of the key service, since the deployed worker answers only the published site. It passes on just what the form
  needs: date, time, duration, region and the species counts with their notes. The observer's
  name, location and checklist comments are dropped.
- **Merging** follows the winter count site's eBird import: counts for the same species are
  summed over checklists, "X" gets no number, age/sex cells are summed, and checklists from
  different days are refused. Tested against the site's import on the same checklists: same
  species, same totals, same times.
- **The form** is `template/eydublad-2026.xlsx`: NÍ's `2026_000.xls`, saved as `.xlsx` in
  Excel. Its cells are the same as the 2025 form's, apart from the title. Only values are written into it, so its layout, shading and formulas are unchanged.
  - species on the form go in their own row (row 29 + the species' position on the form);
  - other species go in "Aðrar tegundir" (rows 93–100), and any beyond eight into the comments;
  - sex/age counts go in the Kvenf./Karlf./Fullo./Ungf. columns, unless the form shades that cell
    for the species, in which case they go in the notes column;
  - "X" and eBird's group names ("gull sp.") go in the notes column;
  - the checklist IDs go in the comments.
- **The species list** (`data/species.json`) is built from the winter count site's eBird mapping
  and its species table (`scripts/make-data.mjs`, run on Sverrir's machine).

## Run it locally

```bash
npm install
echo "EBIRD_API_KEY=your-key" > .dev.vars    # not committed
npm run build
npm run dev                                  # http://127.0.0.1:8787
npm test
```

Get an eBird API key at https://ebird.org/api/keygen (needs an eBird account).

## Put it online

**1. The key service (Cloudflare Workers, free plan)**

```bash
npx wrangler login                       # opens Cloudflare in the browser
npx wrangler secret put EBIRD_API_KEY    # paste the key when asked
npx wrangler deploy                      # prints the worker's address
```

The address is https://vetrarfugl-ebird.sveppalicious.workers.dev (a new `workers.dev` subdomain
takes a few minutes before it answers).

**2. Point the page at it:** put that address in `public/index.html`:

```html
<meta name="checklist-api" content="https://vetrarfugl-ebird.<your-subdomain>.workers.dev">
```

**3. The page (GitHub Pages)**

1. Push this repository to `github.com/sveppalicious/vetrarfuglatalning` (public: Pages on a
   free account needs a public repository).
2. In the repository's Settings → Pages, set Source to **GitHub Actions**.
3. Every push to `main` then tests, builds and publishes the page to
   https://sveppalicious.github.io/vetrarfuglatalning/.

## Before volunteers use it

- **Björn's Excel import:** the file is `.xlsx`, the original form is `.xls`. Send Björn a sample
  and check that his import reads it, including the date (G3, a real date) and the time (G4, text
  like `10:15-12:45`).
- **Svenja:** that NÍ is fine with an unofficial tool feeding the count.
- **eBird's API terms:** keys are personal; check the terms before sharing the page widely.
- **Hidden species:** eBird hides Fálki, Snæugla and Eyrugla in Iceland. The page says so, and
  volunteers must add them in the file themselves.

## Next season

Save the new form as `.xlsx` in Excel into `template/eydublad-<year>.xlsx`, set `SEASON` in
`src/core.js`, and update the winter in the page's footer. `npm test` checks the form's title and
that every species row's label still matches `data/species.json`.
