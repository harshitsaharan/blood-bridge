// ============================================================
// BLOOD BRIDGE — SUPABASE RUNTIME CONFIGURATION
// For GitHub Pages / static hosting, set your public Supabase
// Project URL and Anon Key below (safe to expose in browser;
// security is enforced by Postgres RLS policies).
// ============================================================

(function () {
    const DEFAULTS = {
        SUPABASE_URL: 'https://yhkoinwghjmfyvrrolsv.supabase.co',
        SUPABASE_ANON_KEY: 'sb_publishable_1McvMrbkBJ8iwDsxQ9w2Hw_Ju47wJZ0'
    };

    let saved = {};
    try {
        saved = JSON.parse(localStorage.getItem('bb_supabase_config') || '{}') || {};
    } catch (e) {
        saved = {};
    }

    const metaUrl = document.querySelector('meta[name="supabase-url"]')?.content?.trim() || '';
    const metaKey = document.querySelector('meta[name="supabase-anon-key"]')?.content?.trim() || '';

    window.BLOOD_BRIDGE_CONFIG = {
        SUPABASE_URL: saved.SUPABASE_URL || metaUrl || DEFAULTS.SUPABASE_URL,
        SUPABASE_ANON_KEY: saved.SUPABASE_ANON_KEY || metaKey || DEFAULTS.SUPABASE_ANON_KEY
    };
})();
