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
3. On `index.html`, copy the card template in the comment at the top of the post list and put the new card first. Fill in the cover art, reading time (about 230 words a minute) and a one-line takeaway. Once there are 3 or more posts, turn the "Start here" strip back on (it's in a comment above the filters) and pick its posts by hand.
4. Add the post to `assets/posts.json`. That list feeds "More like this" at the end of posts and the related posts in AI check reports. `areas` matches the AI check's week answers: calls, quotes, scheduling, invoicing, bookkeeping, marketing, hiring, paperwork, followup.
5. Add the post to `sitemap.xml`.
6. Optional share picture: 1200 by 630, in `images/posts/`, set in the post's `og:image`. Without one, `images/share-default.png` is used.

## Look and feel

- Colors live at the top of `assets/style.css`, once for light and once for dark. Dark mode follows the phone until a visitor taps the sun/moon button, then their pick is remembered on that device.
- Headings use Fraunces, stored in `assets/fonts/` (free, SIL Open Font License). Body text uses the phone's own fonts. Nothing loads from Google.
- Cover art for cards and posts is in `assets/covers.svg`: `cv-notes`, `cv-ai-checks`, `cv-builds`, `cv-maps`, `cv-tools`, plus the `logo`. They pick up the site colors in light and dark.
- Anything in a yellow `ph` box is a placeholder for you to fill in. Search the site for `PLACEHOLDER` and `class="ph"` to find them all.

## Process maps

PNG plus PDF in `images/maps/`. The image opens full size on tap, the PDF link sits in the caption, and the alt text lists every step in order.

## Pages

- `/` the AI check up top with an example report, then post cards with filters for AI checks, Builds, Maps and Notes, the email signup, builds and tools
- `/builds/` what I've built, with process maps
- `/ai-check/` the AI check. Shows Coming soon until `functionUrl` is set. Add `?demo=1` to see a sample report.
- `/tools/` AI tools I actually pay for, and what this site costs to run
- `/ask/` the free check form, `/about/`, `/privacy/`
- `sitemap.xml`, `robots.txt`
