// Site settings. Everything here is off until filled in, and the site works with all of it blank.
// Nothing secret goes in this file: it's public. AI keys and email keys live in the server function.
window.DIARY = {
  // The server function that writes AI check reports and takes the ask form.
  // Example: "https://YOUR-PROJECT.supabase.co/functions/v1/diary"
  // Blank: the AI check shows "Coming soon" and the ask form stays hidden.
  functionUrl: "https://zhboqhhjijktsanxhwjv.supabase.co/functions/v1/diary",

  // The email service's own signup form address, with its confirm step.
  // Buttondown: "https://buttondown.com/api/emails/embed-subscribe/YOUR-NAME" (field "email")
  // MailerLite: the "action" address from its HTML form embed (field "fields[email]")
  // Blank: the signup boxes say "Email signup opens soon."
  emailFormAction: "",
  emailFieldName: "email",

  // GoatCounter counter address, like "https://integratordiary.goatcounter.com/count".
  // No cookies, no banner needed. Blank: nothing is counted.
  goatcounterUrl: ""
};
