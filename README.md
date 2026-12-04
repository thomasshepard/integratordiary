# Integrator Diary

The site at https://integratordiary.com. Plain HTML and CSS, served by GitHub Pages from the root of main. No build step.

- Don't delete or edit `CNAME`. It points the domain at this site.
- Pushing to main publishes live.

## Adding a post
1. Copy `posts/_template.html` to `posts/<short-name>/index.html` and fill it in. (Files starting with `_` aren't published.)
2. On `index.html`, move the current lead post into the list as an `<li>`, and make the new post the lead post. Set `data-cat` to Checks, Builds or Notes.

## Pages
- `/` posts, newest first, with category filters
- `/builds/` what I've built, with process maps in `images/maps/`
- `/ai-check/` coming soon (needs a server function)
- `/about/`, `/ask/` (form coming soon), `/privacy/`
