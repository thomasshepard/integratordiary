// Site settings. Everything here is off until filled in, and the site works with all of it blank.
// Nothing secret goes in this file: it's public. AI keys and email keys live in the server function.
window.DIARY = {
  // The server function that writes AI check reports and takes the ask form.
  // Example: "https://YOUR-PROJECT.supabase.co/functions/v1/diary"
  // Blank: the AI check and the ask form show a short "taking a break" note instead of the form.
  functionUrl: "https://zhboqhhjijktsanxhwjv.supabase.co/functions/v1/diary",

  // The email service's own signup form address, with its confirm step.
  // Buttondown: "https://buttondown.com/api/emails/embed-subscribe/YOUR-NAME" (field "email")
  // MailerLite: the "action" address from its HTML form embed (field "fields[email]")
  // With functionUrl set, signups go to the site's own list and this can stay blank.
  // Both blank: the signup boxes show a short "not working right now" note instead of the form.
  emailFormAction: "",
  emailFieldName: "email",

  // GoatCounter counter address, like "https://integratordiary.goatcounter.com/count".
  // No cookies, no banner needed. Blank: nothing is counted.
  goatcounterUrl: ""
};
