# Server function (not published)

GitHub Pages skips folders that start with `_`, so nothing in here goes on the site.

The site is plain files, so it can't call an AI or send email by itself. This one small function does both jobs:

- `POST .../diary/ai-check` takes the 8 answers, asks an AI for the report, and sends it back. If the visitor gave an email, it sends them a copy, and adds them to the list only if they ticked the box.
- `POST .../diary/subscribe` takes an email from the signup boxes and saves it to `diary_subscribers` in your own database.
- `POST .../diary/ask` takes the free check form and saves it in a table.

Each of the three also emails you an alert with what the person sent (see Alerts below). Every outside service is optional, so you can plug one in later without changing the site.

## Setup (about 20 minutes, on your Supabase account)

1. Run `supabase/migrations/20261205000000_diary.sql` in the SQL editor. It makes the daily counter and the table for form requests. Only the function can read them.
   Then run `supabase/migrations/20261205010000_diary_subscribers.sql` for the email list table.
2. Deploy: `supabase functions deploy diary --no-verify-jwt` from this `_server` folder. The site calls it without a login, so JWT checks stay off. The daily cap and the hidden spam field do the guarding.
3. Set the secrets below with `supabase secrets set NAME=value`.
4. Put the function address in `assets/config.js` as `functionUrl`, like `https://YOUR-PROJECT.supabase.co/functions/v1/diary`. The AI check, the ask form and the signup boxes turn on.

## Settings

| Name | What it does | Needed? |
| --- | --- | --- |
| `AI_API_KEY`, `AI_MODEL` | The AI that writes reports. Any OpenAI-style chat service. | Yes, for the AI check |
| `AI_API_URL` | Defaults to OpenRouter. | No |
| `AI_REASONING` | `off` turns off the model's thinking step on OpenRouter. Free thinking models need it, or they spend the whole reply thinking and send no report. | Only for thinking models |
| `AI_MODEL_FALLBACK` | Backup model, tried once when the main one answers busy (429) or down (5xx). Defaults to `nvidia/nemotron-3-ultra-550b-a55b:free` on OpenRouter. `off` turns the retry off. A retry still counts as one report toward `DAILY_CAP`. | No |
| `DAILY_CAP` | Reports per day before the "busy" message. Default 30. | No |
| `ASK_DAILY_CAP` | Form sends per day. Default 50. | No |
| `SUBSCRIBE_DAILY_CAP` | Signups per day, all visitors together. Default 200. | No |
| `SUBSCRIBE_PER_VISITOR` | Signups per visitor per day. Default 5. The visitor is a one-way hash of the IP address and the day, so no IP is stored. | No |
| `ALLOWED_ORIGIN` | Defaults to `https://integratordiary.com`. | No |
| `DIARY_RESEND_API_KEY` | Resend key for the alert emails (free tier), only for this site. Used first, so the shared `RESEND_API_KEY` other projects use can stay as it is. | No |
| `RESEND_API_KEY` | Used when `DIARY_RESEND_API_KEY` isn't set. | No. Without either key, no alerts go out and nothing else changes. |
| `NOTIFY_TO` | Where alerts go. Use the address your Resend account is signed up with. Commas for more than one. Set it as a secret, never in this repo, because the repo is public. | No. Without it, no alerts. |
| `NOTIFY_FROM` | Who alerts come from. Defaults to `Integrator Diary <onboarding@resend.dev>`, which works with no domain set up, but only to your Resend account's own address. | No |
| `EMAIL_SEND_PROVIDER` = `resend`, `EMAIL_FROM` | Sends AI check report copies to visitors. Needs your own domain verified in Resend first. | No |
| `LIST_PROVIDER` = `buttondown` or `mailerlite`, plus its API key (`BUTTONDOWN_API_KEY` or `MAILERLITE_API_KEY`, `MAILERLITE_GROUP_ID`) | Adds AI check visitors who ticked the box. They're added unconfirmed so the service sends its own confirm email. Check that double opt-in is on in the service. | No |
| `MAILING_ADDRESS` | Goes at the bottom of every email. A PO box works. | Yes, before any email goes out |

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set by Supabase on its own.

## Alerts

You get one email for each AI check, each free check request and each new signup. Each one is laid out to read on a phone, in light or dark mode, with a plain-text copy, and times in Cookeville time (`alerts.ts` builds them):

- **New subscriber: their address.** Which page they signed up from (by name, with the link), when, and how many addresses are on the list now.
- **AI check: the business (their email).** What the report told them (where they stand, the 3 picks with time back and cost, the one thing for this week), then their answers in the words the form showed them. The subject starts "AI check failed" when the AI call failed.
- **Free check request: name, business.** A Call, Text or Email button for how they asked to be reached, then what they want help with, their note, and whether you can write it up.

When the person gave an email, hit Reply and it goes to them (the alert sets Reply-To).

- Everything a visitor typed is escaped in the email, and line breaks are taken out of the subject.
- A failed or slow alert never breaks the visitor's request. It's logged and skipped, with an 8 second limit.
- To turn alerts on: make a free Resend account, create an API key, then `supabase secrets set DIARY_RESEND_API_KEY=re_... NOTIFY_TO=you@yourmail.com` and redeploy the function.

## Cost

Each report is one AI call of about 1,500 to 2,500 words in and out. Price it on the model you pick before launch. `DAILY_CAP` keeps a bad day from running up the bill.

## Testing

`handler.ts` has no Supabase or Deno parts, so it can be tested with fake services. Run `node --test _server/test/*.test.ts` from the repo root (Node 22.18 or newer). The tests fake the AI, Supabase and Resend, so nothing is sent. With `?demo=1` on the AI check page, the site shows a sample report without calling anything.

## The email list

Signups land in `diary_subscribers`: email (lowercase, one row per address), `created_at`, `source` (the page they signed up on, or `/ai-check/` from the AI check box) and `confirmed`. Nothing sets `confirmed` yet, because no confirm email goes out. When you move the list to an email service, import it there with double opt-in on, so the service sends the confirm email.

To export the list, run this in the SQL editor and use Export, then CSV on the results:

```sql
select email, source, created_at, confirmed
from public.diary_subscribers
order by created_at;
```

To remove someone who asks: `delete from public.diary_subscribers where email = 'their@address.com';`

The per-visitor signup counts live in `diary_usage` with kinds starting `subscribe-ip:`. They're only needed for the day they're made, so you can clear old ones any time: `delete from public.diary_usage where kind like 'subscribe-ip:%' and day < current_date;`
