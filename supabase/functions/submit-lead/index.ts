// Receives lead-form submissions, enforces a server-side rate limit per
// IP (the anon key is public in the browser bundle, so this can't be
// enforced client-side), then inserts into `leads` using the
// service_role key - which never leaves this function.
//
// Deploy with: supabase functions deploy submit-lead
// SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY are
// provided automatically by the Supabase platform at runtime.
// EMAILJS_SERVICE_ID / EMAILJS_TEMPLATE_ID / EMAILJS_PUBLIC_KEY /
// EMAILJS_PRIVATE_KEY are set with `supabase secrets set`.

import { createClient } from "npm:@supabase/supabase-js@2";

const MAX_SUBMISSIONS_PER_HOUR = 5;
const MIN_SECONDS_BETWEEN_SUBMISSIONS = 20;
const MAX_FIELD_LENGTH = 1000;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// One IPv6 connection usually controls a whole /64, so rate limits key on
// that prefix instead of the full address. IPv4 and anything that does not
// parse as IPv6 are returned unchanged.
function normalizeIp(ip: string): string {
  if (!ip.includes(":")) return ip;
  const addr = ip.toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  const mapped = addr.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (mapped) return mapped[1];
  const halves = addr.split("::");
  if (halves.length > 2) return ip;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  let groups = head;
  if (halves.length === 2) {
    const missing = 8 - head.length - tail.length;
    if (missing < 1) return ip;
    groups = [...head, ...Array(missing).fill("0"), ...tail];
  }
  if (groups.length !== 8 || !groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return ip;
  return groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":") + "::/64";
}

function getClientIp(req: Request): string {
  const cfConnectingIp = req.headers.get("cf-connecting-ip");
  if (cfConnectingIp) return normalizeIp(cfConnectingIp.trim());
  // Proxies append to x-forwarded-for, so the first entry is client-supplied.
  const forwardedFor = req.headers.get("x-forwarded-for");
  if (forwardedFor) return normalizeIp(forwardedFor.split(",").pop()!.trim());
  return "unknown";
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

// Emails the team about a saved lead via the EmailJS REST API. Runs after
// the insert, so a failure here is logged and never fails the request.
async function sendLeadNotification(lead: Record<string, string>) {
  const serviceId = Deno.env.get("EMAILJS_SERVICE_ID");
  const templateId = Deno.env.get("EMAILJS_TEMPLATE_ID");
  const publicKey = Deno.env.get("EMAILJS_PUBLIC_KEY");
  const privateKey = Deno.env.get("EMAILJS_PRIVATE_KEY");
  if (!serviceId || !templateId || !publicKey || !privateKey) {
    console.error("EmailJS secrets are not set; skipping lead notification");
    return;
  }

  try {
    const res = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: serviceId,
        template_id: templateId,
        user_id: publicKey,
        accessToken: privateKey,
        template_params: { ...lead, time: new Date().toUTCString() },
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      console.error("EmailJS send failed:", res.status, await res.text());
    }
  } catch (error) {
    console.error("EmailJS send error:", error);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "method_not_allowed" }, 405);
  }

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400);
  }

  // JSON `null` parses fine but has no properties to read below.
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
    return jsonResponse({ error: "invalid_input" }, 400);
  }

  const companyName = String(payload.company_name ?? "").trim();
  const name = String(payload.name ?? "").trim();
  const email = String(payload.email ?? "").trim();
  const phone = String(payload.phone ?? "").trim();
  const reason = String(payload.reason ?? "").trim();
  const message = String(payload.message ?? "").trim();
  const phoneDigits = phone.replace(/\D/g, "");

  const allowedReasons = ["request-machine", "customer-support", "partnership", "other"];
  if (
    !companyName || !name || !email || !phone || !reason ||
    !allowedReasons.includes(reason) ||
    !isValidEmail(email) ||
    phoneDigits.length !== 10 ||
    [companyName, name, email, phone, message].some((v) => v.length > MAX_FIELD_LENGTH)
  ) {
    return jsonResponse({ error: "invalid_input" }, 400);
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // One database call checks the limits, prunes old log rows and records this
  // attempt atomically (migration 0004), so concurrent requests from the same
  // IP cannot all slip past the check.
  const { data: allowed, error: rateLimitError } = await supabase.rpc(
    "check_and_log_submission",
    {
      p_ip: getClientIp(req),
      p_max_per_hour: MAX_SUBMISSIONS_PER_HOUR,
      p_min_gap_seconds: MIN_SECONDS_BETWEEN_SUBMISSIONS,
    },
  );

  if (rateLimitError) {
    console.error("Error checking rate limit:", rateLimitError);
    return jsonResponse({ error: "server_error" }, 500);
  }

  if (allowed !== true) {
    return jsonResponse({ error: "rate_limited" }, 429);
  }

  const { error: insertError } = await supabase
    .from("leads")
    .insert([{
      company_name: companyName,
      name,
      email,
      phone,
      reason,
      message,
    }]);

  if (insertError) {
    console.error("Error inserting lead:", insertError);
    return jsonResponse({ error: "server_error" }, 500);
  }

  await sendLeadNotification({
    company_name: companyName,
    name,
    email,
    phone,
    reason,
    message,
  });

  return jsonResponse({ success: true }, 200);
});
