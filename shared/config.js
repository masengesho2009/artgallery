// Supabase project configuration.
// The publishable key is intended for browser use. Never place a secret/service_role key here.
const SUPABASE_URL = "https://fgpaeugxmahsnyihcobj.supabase.co";
const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_LkEa9YuLTxJKlvIrzn9FJA_v4qGwGGc";

// Bound network waits so controls recover even if a connection stalls.
const network = {
  fetch(input, options = {}) {
    const timeout = AbortSignal.timeout(
      options.method === "POST" ? 60000 : 15000,
    );
    const signal =
      options.signal && AbortSignal.any
        ? AbortSignal.any([options.signal, timeout])
        : timeout;
    return fetch(input, { ...options, signal });
  },
};
if (window.supabase?.createClient) {
  if (document.currentScript?.dataset.mode === "public") {
    window.gallerySupabase = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY,
      {
        global: network,
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
          storageKey: "kart-public-anonymous",
        },
      },
    );
  } else if (document.currentScript?.dataset.mode === "admin") {
    window.studioSupabase = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY,
      { global: network, auth: { detectSessionInUrl: false } },
    );
  }
}
