# Vetrarfuglatalning úr eBird

A small, unofficial page for winter bird count volunteers who count with eBird. They paste their
eBird checklists, fill in the form's other fields, and download the official Excel count form
(2025–26) filled in, to send to Náttúrufræðistofnun as usual.

Made by Sverrir as a personal tool. It isn't part of Náttúrufræðistofnun's winter count site.

## How it works

- **The page** (`public/`, logic in `src/`) runs in the browser. Names, addresses and weather stay
  in the browser and end up only in the downloaded file. "Muna …" keeps name, email, address and
  area in the browser's `localStorage`.
- **The server piece** (`worker/`) is a Cloudflare Worker. Its only job is to fetch a checklist
  from eBird with the API key, which must not be in the page. It passes on just what the form
  needs: date, time, duration, region and the species counts with their notes. The observer's
  name, location and checklist comments are dropped.
- **Merging** follows the winter count site's eBird import: counts for the same species are
  summed over checklists, "X" gets no number, age/sex cells are summed, and checklists from
  different days are refused. Tested against the site's import on the same checklists: same
  species, same totals, same times.
- **The form** is `template/eydublad-2025.xlsx`: NÍ's `2025_000 1.xls`, saved as `.xlsx` in
  Excel. Only values are written into it, so its layout, shading and formulas are unchanged.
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

## Put it online (Cloudflare Workers, free plan)

1. Make a Cloudflare account, then log in: `npx wrangler login`
2. Store the eBird key as a secret: `npx wrangler secret put EBIRD_API_KEY`
3. Build and deploy: `npm run build && npx wrangler deploy`

The site is then at `https://vetrarfugl-ebird.<your-subdomain>.workers.dev`. A custom domain can
be added in Cloudflare's dashboard.

## Before volunteers use it

- **Björn's Excel import:** the file is `.xlsx`, the original form is `.xls`. Send Björn a sample
  and check that his import reads it, including the date (G3, a real date) and the time (G4, text
  like `10:15-12:45`).
- **Svenja:** that NÍ is fine with an unofficial tool feeding the count.
- **eBird's API terms:** keys are personal; check the terms before sharing the page widely.
- **Hidden species:** eBird hides Fálki, Snæugla and Eyrugla in Iceland. The page says so, and
  volunteers must add them in the file themselves.

## Next season

Replace `template/` with the new form (saved as `.xlsx` in Excel) and check that the species rows
haven't moved (`npm test` checks every row's label against `data/species.json`). Update the year
in `fileName()` and in the page's footer.
