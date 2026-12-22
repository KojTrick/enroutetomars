# enroutetomars

A website that tracks every rocket launch, follows space news, and keeps a running record of what each rocket company has flown, raised and spent.

## Put it online

1. Create a new **public** repository on GitHub. A repository name such as `enroutetomars` becomes part of the web address.
2. Upload everything in this folder to the `main` branch, including the hidden `.github` folder. With git:
   ```
   git init -b main
   git add .
   git commit -m "enroutetomars"
   git remote add origin https://github.com/YOUR-NAME/enroutetomars.git
   git push -u origin main
   ```
3. In the repository, open **Settings > Pages** and set **Source** to **GitHub Actions**.
4. Open the **Actions** tab, choose **Update data and publish**, and press **Run workflow**.

The site appears at `https://YOUR-NAME.github.io/enroutetomars/`.

If the "Save data" step is refused, open **Settings > Actions > General > Workflow permissions** and choose **Read and write permissions**.

## What updates by itself

| What | How often | Where from |
|---|---|---|
| News | Every 5 minutes while a page is open | Spaceflight News API |
| Launch schedule | On opening the site, then every 30 minutes | Launch Library 2 |
| Success and failure records, launches this year | Every 3 hours, by GitHub | Launch Library 2 |
| Record history | Whenever a record changes; old points are never deleted | `data/history.json` |

If a source is down or limits requests, the site keeps the last good data.

GitHub's shared servers sometimes hit Launch Library's free limit of 15 requests an hour, in which case the next run catches up. For a guaranteed allowance, get a token from The Space Devs and save it as a repository secret named `LL2_TOKEN`.

## What you update by hand

Funding, spending, staff and history live in `data/companies.json`, because no free source publishes them reliably. Edit the file on GitHub and commit; the site republishes itself. Change `checked` at the top to the date you checked.

- `usd` is in millions of US dollars. Use `null` when nothing is published.
- `conf` is `reported`, `derived`, `estimate` or `none`. Estimates are drawn as hollow marks.
- To add a company, copy an existing entry. `ll` is its Launch Library agency number, and `kw` lists the words that mark a news story as being about it.

## Run it on your computer

```
npm run update   # optional, needs Node 20 or later
npm start        # then open http://localhost:8000
```

## Checks worth making

- Flight counts at first upload were totals from Launch Library on 22 December 2026. For several companies the split into successes and failures was assembled by hand; the first update replaces it with Launch Library's own split.
- Launch Library counts partial failures as failures and includes some test and suborbital flights, so totals can differ from other sources.
