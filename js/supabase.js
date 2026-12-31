// Creates the one shared Supabase connection used by the rest of the site.
// If the keys in config.js haven't been filled in yet, the site still works
// as a demo — forms just say so instead of throwing errors at visitors.
(function () {
  var cfg = window.SC_CONFIG || {};
  var ready =
    typeof cfg.SUPABASE_URL === "string" &&
    cfg.SUPABASE_URL.indexOf("PASTE_") !== 0 &&
    typeof cfg.SUPABASE_ANON_KEY === "string" &&
    cfg.SUPABASE_ANON_KEY.indexOf("PASTE_") !== 0 &&
    window.supabase;

  window.SC = {
    ready: !!ready,
    client: ready
      ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY)
      : null
  };

  // Which list is the signed-in person on? Resolves to "admin", "school",
  // "member", "" for none of them, or "unknown" if any question went
  // unanswered. Only "" is a reason to sign anybody out.
  window.SC.role = function () {
    var asked = [["admin", "is_admin"], ["school", "is_approved_school"], ["member", "is_approved_member"]];
    return Promise.all(asked.map(function (q) {
      return window.SC.client.rpc(q[1]).then(
        function (r) { return r.error ? null : r.data === true; },
        function () { return null; }
      );
    })).then(function (answers) {
      var yes = answers.indexOf(true);
      if (yes !== -1) return asked[yes][0];
      return answers.indexOf(null) !== -1 ? "unknown" : "";
    });
  };

  if (!ready) {
    console.warn(
      "[Social Capital] Supabase keys not set yet — see js/config.js. " +
      "Forms and login are disabled until they are."
    );
  }
})();
