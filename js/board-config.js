/* Leaderboard connection. Leave both empty and the leaderboard simply stays hidden.
   After creating your free Supabase project (see README, "Leaderboard"), paste its two PUBLIC values here:
     url: Project Settings -> API -> Project URL            (looks like https://abcdefgh.supabase.co)
     key: Project Settings -> API -> publishable / anon key  (public by design: the database only lets the
          website call the three functions in supabase/setup.sql)
   Never paste a secret / service_role key here. */
window.DOR = window.DOR || {};
DOR.BOARD = {
  url: "https://dhnqtasnmvmacqbnzirk.supabase.co",
  key: "sb_publishable_aaWCeM2WOBiGpKQ3BuV8fw_HF0UxUix",
};
