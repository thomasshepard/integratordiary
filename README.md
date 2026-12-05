# Integrator Diary

The site at https://integratordiary.com. Plain HTML and CSS, served by GitHub Pages from the root of main. No build step.

- Don't delete or edit `CNAME`. It points the domain at this site.
- Pushing to main publishes live.
- Folders starting with `_` (`_drafts`, `_server`) and files starting with `_` aren't published.

## Settings

`assets/config.js` switches on the parts that need an outside service. All blank means the site still works:

- `functionUrl`: the server function in `_server/`. Turns on the AI check and the free check form.
- `emailFormAction`, `emailFieldName`: the email service's own signup form. Turns on the "Get new posts by email" boxes.
- `goatcounterUrl`: the cookie-free visitor counter. Counts page visits plus AI check started, AI check finished, prompt copied, email signup, and ask form sent.

## Adding a post

1. Copy `posts/_template.html` to `posts/<short-name>/index.html` and fill it in. Launch post slots are ready in `_drafts/`.
2. Categories are `ai-checks`, `builds`, `maps` and `notes`. A post can have more than one. Use them in the post's `data-related`, and on the home page in `data-cat` with a matching `cat` label.
3. On `index.html`, move the current lead post into the list as an `<li>`, and make the new post the lead post. Pick the 3 "Start here" posts by hand.
4. Add the post to `assets/posts.json`. That list feeds "More like this" at the end of posts and the related posts in AI check reports. `areas` matches the AI check's week answers: calls, quotes, scheduling, invoicing, bookkeeping, marketing, hiring, paperwork, followup.
5. Add the post to `sitemap.xml`.
6. Optional share picture: 1200 by 630, in `images/posts/`, set in the post's `og:image`. Without one, `images/share-default.png` is used.

## Process maps

PNG plus PDF in `images/maps/`. The image opens full size on tap, the PDF link sits in the caption, and the alt text lists every step in order.

## Pages

- `/` posts, newest first, with a Start here strip and filters for AI checks, Builds, Maps and Notes
- `/builds/` what I've built, with process maps
- `/ai-check/` the AI check. Shows Coming soon until `functionUrl` is set. Add `?demo=1` to see a sample report.
- `/ask/` the free check form, `/about/`, `/privacy/`
- `sitemap.xml`, `robots.txt`
