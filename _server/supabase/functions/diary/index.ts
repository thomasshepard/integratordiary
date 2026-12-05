// Supabase edge function entry. Deploy: supabase functions deploy diary --no-verify-jwt
import { handle } from "./handler.ts";

Deno.serve((req: Request) => handle(req, Deno.env.toObject()));
