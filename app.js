/* STEP 10 — Overnight Desk iPhone Web App (vanilla JS, no build step).
   Dual transport:
   - Plan A (local FastAPI): #t=<APP_TOKEN> pasted once into localStorage -> /api/* + SSE
   - Plan B (GitHub Pages + Supabase RLS): Supabase Auth sign-in (allowlisted email) -> REST polling every 15s
   All FOMO URLs come strictly from API/Supabase payload fields (built by links.py); never hardcoded here. */
(function () {
  const CFG = window.DESK_CONFIG || {};
  const BOT_COLORS = { scanner: '#64d2ff', analyst: '#ffd60a', brain: '#bf5af2', executor: '#00d35a', risk: '#ff6b9a' };
  const BOT_LABELS = {
    scanner: { title: 'Scanner', sub: 'pools' },
    analyst: { title: 'Analyst', sub: 'taken apart' },
    brain: { title: 'Brain', sub: 'Sizing · 80+ full' },
    executor: { title: 'Executor', sub: 'trades' },
    risk: { title: 'Risk', sub: 'Guarding · stop -22%' }
  };

  const st = {
    tab: 'home',
    range: 'LIVE',
    actMode: 'activity',
    search: '',
    transport: null,          // 'local' | 'supabase'
    appToken: localStorage.getItem('desk_app_token') || '',
    sbToken: localStorage.getItem('desk_sb_token') || '',
    sbEmail: localStorage.getItem('desk_sb_email') || '',
    state: null,
    charts: {},
    activity: [],
    orders: [],
    coins: {},
    screen: null,
    lastOkTs: null,
    retrySec: 0,
    bufToggle: false,
    settings: {},
    settingError: null
  };


  const STEP12 = [
    ["scanner", "scanner.min_liquidity_usd", 0, 1000000],
    ["scanner", "scanner.max_top10_pct", 0, 100],
    ["scanner", "scanner.max_h1_change_pct", 0, 2000],
    ["scanner", "scanner.poll_s", 5, 600],
    ["scanner", "scanner.min_pool_age_min", 0, 1440],
    ["scanner", "scanner.max_wait_min", 1, 1440],
    ["scanner", "scanner.runner_h24_pct", 0, 10000],
    ["scanner", "scanner.min_holders_growth_pct", -100, 10000],
    ["analyst", "analyst.max_dev_pct", 0, 100],
    ["analyst", "analyst.max_top10_pct", 0, 100],
    ["analyst", "analyst.min_lp_locked_pct", 0, 100],
    ["analyst", "analyst.max_bundled", 0, 100],
    ["analyst", "analyst.max_delegated_accounts", 0, 1000],
    ["analyst", "analyst.retries", 0, 10],
    ["analyst", "analyst.min_score", 0, 100],
    ["analyst", "analyst.alive_volume_h1", 0, 10000000],
    ["analyst", "analyst.fast_curve_min", 0, 240],
    ["analyst", "analyst.max_fresh_pct", 0, 100],
    ["analyst", "analyst.organic_unique_h1", 0, 10000],
    ["analyst", "analyst.organic_buys_h1", 0, 1000000],
    ["analyst", "analyst.bundled_penalty", 0, 1],
    ["analyst", "analyst.flush_sell_ratio", 0, 20],
    ["analyst", "analyst.chase_h1_pct", 0, 2000],
    ["social", "social.social_weight", 0, 1],
    ["social", "social.social_max_per_h", 0, 200],
    ["social", "social.social_timeout_s", 5, 600],
    ["social", "social.shill_cut", 0, 1],
    ["brain", "brain.risk_per_trade_pct", 0, 100],
    ["brain", "brain.full_size_score", 0, 100],
    ["brain", "brain.below_full_pct", 0, 100],
    ["brain", "brain.max_pool_pct", 0, 100],
    ["brain", "brain.min_ticket_usd", 0, 10000],
    ["brain", "brain.max_ticket_usd", 2, 10000],
    ["brain", "brain.max_trades_night", 0, 500],
    ["executor", "executor.dip_pct", 0, 100],
    ["executor", "executor.dip_window_min", 1, 240],
    ["executor", "executor.dip_wait_min", 1, 240],
    ["executor", "executor.crash_pct", 0, 100],
    ["executor", "executor.tp_x", 1, 20],
    ["executor", "executor.tp_sell_pct", 0, 100],
    ["executor", "executor.trail_pct", 0, 100],
    ["executor", "executor.recheck_liq_drop_pct", 0, 100],
    ["executor", "executor.recheck_price_up_pct", 0, 100],
    ["executor", "executor.quote_timeout_s", 1, 120],
    ["executor", "executor.verify_timeout_s", 1, 120],
    ["risk", "risk.poll_s", 1, 120],
    ["risk", "risk.stop_pct", 0, 100],
    ["risk", "risk.timeout_h", 0.1, 24],
    ["risk", "risk.timeout_min_gain_pct", 0, 100],
    ["risk", "risk.night_loss_stop_pct", 0, 100],
    ["desk", "desk.mode", null, null],
    ["desk", "desk.paper_start_cash", 1, 1000000],
    ["desk", "desk.night_start", null, null],
    ["desk", "desk.lock_time", null, null],
    ["desk", "desk.report_time", null, null],
    ["desk", "desk.notifier", null, null],
    ["desk", "desk.fomo_handle", null, null],
    ["desk", "desk.withdraw_address", null, null],
    ["desk", "desk.rpc_url", null, null],
    ["desk", "desk.push_rejects", null, null],
    ["desk", "desk.fee_pct", 0, 5]
  ];

  function settingRangeMessage(key, value) {
    const spec = STEP12.find((row) => row[1] === key);
    if (!spec) return "";
    const lo = spec[2], hi = spec[3];
    if (lo != null && hi != null) {
      const num = Number(value);
      if (value === "" || !Number.isFinite(num) || num < lo || num > hi) return key + " range is " + lo + "–" + hi;
      return "";
    }
    const text = String(value == null ? "" : value).trim();
    if (key === "desk.night_start" || key === "desk.lock_time" || key === "desk.report_time") {
      if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(text)) return key + " range is HH:MM";
    }
    if (key === "desk.notifier" && text !== "telegram" && text !== "webpush") return key + " range is telegram or webpush";
    if (key === "desk.push_rejects" && !["true", "false", "1", "0", "yes", "no", "on", "off"].includes(text.toLowerCase())) {
      return key + " range is true or false";
    }
    if (key === "desk.rpc_url" && !/^https?:\/\/[^\s/]+/.test(text)) return key + " range is an http(s) URL";
    return "";
  }

  function settingControl(key, lo, hi) {
    const shown = st.settings[key] == null ? "" : String(st.settings[key]);
    const err = st.settingError && st.settingError.key === key
      ? `<div class="setting-error">${esc(st.settingError.message)}</div>` : "";
    if (key === "desk.mode") {
      return `<div class="setting-edit"><label>${esc(key)}</label><div class="setting-val">${esc(shown || "PAPER")}</div></div>`;
    }
    if (lo == null) {
      return `<div class="setting-edit"><label>${esc(key)}</label><input type="text" data-setting="${esc(key)}" value="${esc(shown)}">${err}</div>`;
    }
    return `<div class="setting-edit"><label>${esc(key)} · ${esc(lo)}–${esc(hi)}</label><div class="setting-pair">
      <input type="range" min="${lo}" max="${hi}" step="any" data-setting-range="${esc(key)}" value="${esc(shown === "" ? lo : shown)}">
      <input type="number" min="${lo}" max="${hi}" step="any" data-setting="${esc(key)}" value="${esc(shown)}">
    </div>${err}</div>`;
  }

  function settingsGroupsHtml() {
    const groups = ["scanner", "analyst", "social", "brain", "executor", "risk", "desk"];
    return groups.map((g) => {
      const rows = STEP12.filter((row) => row[0] === g).map((row) => settingControl(row[1], row[2], row[3])).join("");
      return `<div class="card"><div class="bot-head"><span class="bot-name">${esc(g[0].toUpperCase() + g.slice(1))}</span></div>${rows}</div>`;
    }).join("");
  }

  async function sbPost(table, body) {
    const key = CFG.SUPABASE_ANON_KEY || CFG.SUPABASE_PUBLISHABLE_KEY || "";
    const r = await fetch(`${CFG.SUPABASE_URL}/rest/v1/${table}`, {
      method: "POST",
      headers: { apikey: key, Authorization: "Bearer " + st.sbToken, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify(body)
    });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      throw new Error(j.message || ("HTTP " + r.status));
    }
  }

  async function commitSetting(key, value) {
    const message = settingRangeMessage(key, value);
    if (message) {
      st.settingError = { key, message };
      renderAccount();
      return;
    }
    st.settingError = null;
    try {
      if (st.transport === "supabase") {
        await sbPost("desk_commands", { action: "settings", payload: { key, value } });
      } else if (st.transport === "local") {
        await apiPost("/api/settings", { key, value });
      }
      st.settings[key] = value;
    } catch (err) {
      st.settingError = { key, message: err.message || "Could not save" };
    }
    renderAccount();
  }

  function bindSettings() {
    const root = $("account-body");
    if (!root) return;
    root.querySelectorAll("[data-setting]").forEach((el) => {
      el.addEventListener("change", () => commitSetting(el.getAttribute("data-setting"), el.value));
    });
    root.querySelectorAll("[data-setting-range]").forEach((el) => {
      el.addEventListener("input", () => {
        const num = el.parentElement && el.parentElement.querySelector("[data-setting]");
        if (num) num.value = el.value;
      });
      el.addEventListener("change", () => commitSetting(el.getAttribute("data-setting-range"), el.value));
    });
  }

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtUsd = (n) => (n == null || isNaN(n)) ? '$0.00' : '$' + Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtPx = (n) => (n == null || isNaN(n)) ? '—' : ('$' + (Number(n) < 0.01 ? Number(n).toPrecision(4) : Number(n).toFixed(4)));
  const fmtTime = (ts) => {
    if (!ts) return '—';
    const d = typeof ts === 'number' ? new Date(ts > 1e12 ? ts : ts * 1000) : new Date(ts);
    return isNaN(d.getTime()) ? '—' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  // Auth return errors picked up from the URL, shown on the sign-in screen at boot.
  let authReturnError = '';

  function appUrl() {
    let path = window.location.pathname || '/';
    const last = path.split('/').pop();
    if (!path.endsWith('/') && !last.includes('.')) path += '/';
    return window.location.origin + path;
  }

  function cleanUrl() {
    history.replaceState(null, '', appUrl().slice(window.location.origin.length));
  }

  function saveSbSession(j) {
    st.sbToken = String(j.access_token).trim();
    localStorage.setItem('desk_sb_token', st.sbToken);
    if (j.refresh_token) localStorage.setItem('desk_sb_refresh', j.refresh_token);
    const em = j.user && j.user.email;
    if (em) { st.sbEmail = em; localStorage.setItem('desk_sb_email', em); }
  }

  function authErrorText(params) {
    const code = params.get('error_code') || '';
    const desc = (params.get('error_description') || params.get('error') || '').replace(/\+/g, ' ');
    if (code === 'otp_expired' || /expired|invalid/i.test(desc)) {
      return 'That sign-in link expired or was already used. Send a new sign-in link.';
    }
    return 'Sign-in failed: ' + (desc || code || 'unknown error') + '. Send a new sign-in link.';
  }

  // Parse #t=<APP_TOKEN>, magic-link #access_token=..., ?code=..., ?token_hash=..., or auth errors
  // (#error=... or ?error=...) once, then wipe them from the URL bar.
  async function consumeHash() {
    const key = CFG.SUPABASE_ANON_KEY || CFG.SUPABASE_PUBLISHABLE_KEY || '';
    const hash = new URLSearchParams((window.location.hash || '').slice(1));
    const query = new URLSearchParams(window.location.search || '');
    const pick = (k) => hash.get(k) || query.get(k);

    if (pick('t')) {
      st.appToken = pick('t').trim();
      localStorage.setItem('desk_app_token', st.appToken);
      cleanUrl();
      return;
    }
    if (pick('error') || pick('error_code') || pick('error_description')) {
      authReturnError = authErrorText(hash.get('error') || hash.get('error_code') ? hash : query);
      cleanUrl();
      return;
    }
    if (pick('access_token')) {
      saveSbSession({ access_token: pick('access_token'), refresh_token: pick('refresh_token') });
      cleanUrl();
      return;
    }
    if (query.get('token_hash')) {
      const type = query.get('type') || 'magiclink';
      cleanUrl();
      try {
        const r = await fetch(`${CFG.SUPABASE_URL}/auth/v1/verify`, {
          method: 'POST',
          headers: { apikey: key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ type, token_hash: query.get('token_hash') })
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.access_token) throw new Error(j.error_description || j.msg || j.message || 'link could not be verified');
        saveSbSession(j);
      } catch (err) {
        authReturnError = 'Sign-in failed: ' + err.message + '. Send a new sign-in link.';
      }
      return;
    }
    if (query.get('code')) {
      const code = query.get('code');
      cleanUrl();
      const verifier = localStorage.getItem('desk_sb_pkce') || '';
      if (!verifier) {
        authReturnError = 'This sign-in link must be opened in the same browser that asked for it. Send a new sign-in link from this iPhone.';
        return;
      }
      try {
        const r = await fetch(`${CFG.SUPABASE_URL}/auth/v1/token?grant_type=pkce`, {
          method: 'POST',
          headers: { apikey: key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ auth_code: code, code_verifier: verifier })
        });
        const j = await r.json().catch(() => ({}));
        localStorage.removeItem('desk_sb_pkce');
        if (!r.ok || !j.access_token) throw new Error(j.error_description || j.msg || j.message || 'code could not be exchanged');
        saveSbSession(j);
      } catch (err) {
        authReturnError = 'Sign-in failed: ' + err.message + '. Send a new sign-in link.';
      }
    }
  }

  function isLocalOrigin() {
    const host = window.location.hostname;
    return host === '127.0.0.1' || host === 'localhost';
  }

  // ---- Transport: Local Plan A vs Plan B Supabase ----
  async function apiGet(path) {
    const r = await fetch(path, { headers: { Authorization: 'Bearer ' + st.appToken } });
    if (r.status === 401) throw new Error('401');
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }

  async function apiPost(path, body) {
    const r = await fetch(path, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + st.appToken, 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.detail || 'HTTP ' + r.status);
    return j;
  }

  async function sbGet(table, query) {
    const key = CFG.SUPABASE_ANON_KEY || CFG.SUPABASE_PUBLISHABLE_KEY || '';
    const r = await fetch(`${CFG.SUPABASE_URL}/rest/v1/${table}?${query}`, {
      headers: { apikey: key, Authorization: 'Bearer ' + st.sbToken }
    });
    if (r.status === 401 || r.status === 403) throw new Error('401');
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }

  async function sbSignIn(email, password) {
    const key = CFG.SUPABASE_ANON_KEY || CFG.SUPABASE_PUBLISHABLE_KEY || '';
    if (password) {
      const r = await fetch(`${CFG.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { apikey: key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.access_token) throw new Error(j.error_description || j.msg || 'Sign-in failed');
      st.sbToken = j.access_token;
      st.sbEmail = email;
      localStorage.setItem('desk_sb_token', st.sbToken);
      localStorage.setItem('desk_sb_email', email);
      return 'signed_in';
    }
    // GoTrue reads the post-login redirect from the ?redirect_to= query string, not the JSON body.
    const redirectTo = appUrl();
    const r = await fetch(`${CFG.SUPABASE_URL}/auth/v1/otp?redirect_to=${encodeURIComponent(redirectTo)}`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, create_user: true })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error_description || j.msg || 'Could not send magic link');
    st.sbEmail = email;
    localStorage.setItem('desk_sb_email', email);
    return 'magic_sent';
  }

  async function refresh() {
    try {
      if (st.transport === 'local') {
        const [state, chart, act, ords] = await Promise.all([
          apiGet('/api/state'),
          apiGet('/api/chart?range=' + encodeURIComponent(st.range)),
          apiGet('/api/activity'),
          apiGet('/api/orders')
        ]);
        st.state = state;
        st.charts[st.range] = chart;
        st.activity = act.rows || [];
        st.orders = ords.rows || [];
        st.screen = { url: '/api/screen.jpg?token=' + encodeURIComponent(st.appToken) + '&_=' + Date.now(), ts: Date.now() / 1000 };
      } else if (st.transport === 'supabase') {
        const [sRows, cRows, aRows, oRows, coinRows, scrRows, setRows] = await Promise.all([
          sbGet('desk_state', 'id=eq.1&select=data,updated_at'),
          sbGet('desk_chart', 'select=range,points,marks,updated_at'),
          sbGet('desk_activity', 'select=*&order=ts.desc&limit=50'),
          sbGet('desk_orders', 'select=*&order=ts.desc&limit=50'),
          sbGet('desk_coin', 'select=mint,data,updated_at&limit=50'),
          sbGet('desk_screen', 'id=eq.1&select=jpeg_b64,ts'),
          sbGet('desk_settings', 'select=key,value,min_value,max_value,range_text')
        ]);
        if (sRows && sRows[0] && sRows[0].data) st.state = sRows[0].data;
        (cRows || []).forEach((r) => { st.charts[r.range] = { range: r.range, points: r.points || [], marks: r.marks || [] }; });
        st.activity = aRows || [];
        st.orders = oRows || [];
        (coinRows || []).forEach((r) => { if (r.data) st.coins[r.mint] = r.data; });
        st.screen = (scrRows && scrRows[0] && scrRows[0].jpeg_b64) ? scrRows[0] : null;
        const map = {};
        (setRows || []).forEach((r) => { map[r.key] = r.value; });
        st.settings = map;
      }
      st.lastOkTs = Date.now();
      st.retrySec = 0;
      $('offline-banner').classList.add('hidden');
      $('home-loading').classList.add('hidden');
      render();
    } catch (err) {
      if (String(err.message) === '401') {
        showAuth('Session expired or unauthorized. Sign in again.');
        return;
      }
      st.retrySec = Math.round((CFG.POLL_MS || 15000) / 1000);
      const b = $('offline-banner');
      b.textContent = `Desk offline · retrying in ${st.retrySec}s · last update ${fmtTime(st.lastOkTs)}`;
      b.classList.remove('hidden');
    }
  }

  function showAuth(msg) {
    ['view-home', 'view-bots', 'view-activity', 'view-account'].forEach((id) => $(id).classList.add('hidden'));
    $('view-auth').classList.remove('hidden');
    $('auth-msg').textContent = msg || '';
  }

  function setTab(name) {
    st.tab = name;
    $('view-auth').classList.add('hidden');
    ['home', 'bots', 'activity', 'account'].forEach((t) => {
      $('view-' + t).classList.toggle('hidden', t !== name);
    });
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    render();
  }

  // ---- Renderers ----
  function render() {
    if (!st.state) return;
    if (st.tab === 'home') renderHome();
    if (st.tab === 'bots') renderBots();
    if (st.tab === 'activity') renderActivity();
    if (st.tab === 'account') {
      const active = document.activeElement;
      const editing = active && $("account-body") && $("account-body").contains(active) && (active.tagName === "INPUT");
      if (!editing) renderAccount();
    }
  }

  function renderHome() {
    const d = st.state;
    const isPaper = (d.mode || 'PAPER') === 'PAPER';
    $('balance-num').textContent = fmtUsd(d.balance);
    $('paper-badge-home').classList.toggle('hidden', !isPaper);

    const pct = Number(d.today_pct || 0);
    const pctEl = $('today-pct');
    pctEl.textContent = (pct >= 0 ? '+' : '') + pct.toFixed(2) + '%';
    pctEl.className = 'today-pct num ' + (pct >= 0 ? 'pos' : 'neg');

    const mult = Number(d.multiplier || 1);
    $('mult-pill').textContent = mult.toFixed(2) + '×';

    const mm = d.market_mode || { mode: 'GREEN' };
    const mp = $('market-pill');
    if (mm.mode === 'RED') {
      mp.className = 'pill pill-red';
      mp.textContent = mm.sol_h1 != null ? `Red mode · SOL ${Number(mm.sol_h1).toFixed(1)}% 1h` : 'Red mode';
    } else if (mm.mode === 'QUIET') {
      mp.className = 'pill pill-grey';
      mp.textContent = 'Quiet';
    } else {
      mp.className = 'pill pill-grey';
      mp.textContent = 'Green market';
    }

    // Chart
    const ch = st.charts[st.range] || { points: [], marks: [] };
    const startCash = (d.account && d.account.paper_start_cash) || 100;
    window.DeskChart.drawBalance($('balance-chart'), ch.points, ch.marks, isPaper ? startCash : null);

    // Live screen card (double-buffered)
    renderLiveScreen();

    // Bots carousel
    const bots = d.bots || [];
    const running = bots.filter((b) => !b.paused).length;
    $('bots-heading').textContent = `Bots · ${running} running`;
    $('home-bots').innerHTML = bots.map((b) => {
      const col = BOT_COLORS[b.name] || '#fff';
      const meta = BOT_LABELS[b.name] || { title: b.name, sub: '' };
      return `<div class="bot-mini" data-bot="${esc(b.name)}">
        <div class="bot-head">
          <span class="bot-name"><span class="dot" style="background:${col}"></span>${esc(meta.title)}</span>
          <span class="bot-count">${b.paused ? 'Paused' : esc(b.count)}</span>
        </div>
        <div class="bot-meta">${esc(b.count)} ${esc(meta.sub)}</div>
      </div>`;
    }).join('');

    // Open positions
    const q = st.search.toLowerCase();
    const pos = (d.positions || []).filter((p) => !q || (p.symbol || '').toLowerCase().includes(q) || (p.mint || '').toLowerCase().includes(q));
    $('positions-heading').textContent = `Open positions · ${pos.length}`;
    if (!pos.length) {
      $('home-positions').innerHTML = '<div class="empty">Waiting for the first trade</div>';
    } else {
      $('home-positions').innerHTML = '<div class="list">' + pos.map((p) => {
        const val = p.value_usd_at_adopt != null ? p.value_usd_at_adopt : p.size_usd;
        const badge = p.managed ? (p.mode || 'PAPER') : 'Tracked only';
        return `<div class="row" data-coin="${esc(p.mint)}">
          <div class="row-l">
            <div class="row-title">${esc(p.symbol || p.mint.slice(0, 6))} <span class="pill pill-grey" style="margin-left:4px">${esc(badge)}</span></div>
            <div class="row-sub">${esc(p.chain || 'solana')} · ${p.tokens ? Number(p.tokens).toLocaleString() : '—'} tokens</div>
            ${p.link ? `<div class="row-actions"><a class="fomo-link" href="${esc(p.link)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">Open on FOMO</a></div>` : ''}
          </div>
          <div class="row-r">
            <div class="row-title num">${fmtUsd(val)}</div>
            <div class="row-sub num">${p.entry_price ? fmtPx(p.entry_price) : '—'}</div>
          </div>
        </div>`;
      }).join('') + '</div>';
    }

    // Activity preview (last 5)
    const acts = filterActivity().slice(0, 5);
    $('home-activity').innerHTML = acts.length
      ? '<div class="list">' + acts.map(activityRowHtml).join('') + '</div>'
      : '<div class="empty">Nothing yet tonight</div>';
  }

  function renderLiveScreen() {
    const scr = st.screen;
    const ph = $('live-placeholder');
    const chip = $('live-status-chip');
    const imgA = $('live-img-a'), imgB = $('live-img-b');
    if (scr && (scr.url || scr.jpeg_b64)) {
      const src = scr.url || (scr.jpeg_b64.startsWith('data:') ? scr.jpeg_b64 : 'data:image/jpeg;base64,' + scr.jpeg_b64);
      const target = st.bufToggle ? imgA : imgB;
      const other = st.bufToggle ? imgB : imgA;
      target.onload = () => { target.classList.add('visible'); other.classList.remove('visible'); ph.classList.add('hidden'); };
      target.src = src;
      st.bufToggle = !st.bufToggle;
      const ageS = scr.ts ? (Date.now() - (typeof scr.ts === 'number' ? scr.ts * 1000 : Date.parse(scr.ts))) / 1000 : 999;
      chip.innerHTML = ageS < 5
        ? '<span class="dot dot-red"></span>Live · Bot\'s computer'
        : `<span class="dot dot-grey"></span>Last frame ${esc(fmtTime(scr.ts))}`;
    } else {
      ph.classList.remove('hidden');
      chip.innerHTML = '<span class="dot dot-grey"></span>Last frame —';
    }
    const last = st.orders[0];
    if (last) {
      const c = last.checks || {};
      $('live-last-order').textContent = `${last.side === 'sell' ? 'Sold' : 'Bought'} ${(last.mint || '').slice(0, 6)} · ${fmtUsd(last.usd)} · ${last.status}`;
      $('live-checks').innerHTML = `<span>${c.screen ? '✓' : '·'} scr</span><span>${c.api ? '✓' : '·'} api</span><span>${c.chain ? '✓' : '·'} chn</span>`;
    } else {
      $('live-last-order').textContent = 'Waiting for the first trade';
      $('live-checks').textContent = '';
    }
  }

  function renderBots() {
    const bots = (st.state && st.state.bots) || [];
    const managedOpen = ((st.state && st.state.positions) || []).some((p) => p.managed);
    $('bots-list').innerHTML = bots.map((b) => {
      const col = BOT_COLORS[b.name] || '#fff';
      const meta = BOT_LABELS[b.name] || { title: b.name, sub: '' };
      const locked = b.name === 'risk' && managedOpen;
      const canToggle = st.transport === 'local' && !locked;
      return `<div class="card">
        <div class="bot-head">
          <span class="bot-name"><span class="dot" style="background:${col}"></span>${esc(meta.title)}</span>
          <button class="switch ${b.paused ? '' : 'on'} ${canToggle ? '' : 'locked'}" data-toggle-bot="${esc(b.name)}" data-paused="${b.paused ? '1' : '0'}" aria-label="Toggle ${esc(meta.title)}"></button>
        </div>
        <div class="row-sub">Today: <span class="num">${esc(b.count)}</span> ${esc(meta.sub)} · Heartbeat: ${esc(fmtTime(b.heartbeat_ts))}</div>
        ${locked ? '<div class="row-sub" style="color:var(--orange);margin-top:4px">Risk locked while a managed position is open</div>' : ''}
        ${st.transport === 'supabase' ? '<div class="row-sub" style="margin-top:4px">Pause/resume via Telegram: "pause ' + esc(meta.title) + '"</div>' : ''}
      </div>`;
    }).join('');
  }

  function filterActivity() {
    const q = st.search.toLowerCase();
    return (st.activity || []).filter((r) => !q || (r.title || '').toLowerCase().includes(q) || (r.mint || '').toLowerCase().includes(q));
  }

  function activityRowHtml(r) {
    const actionAttr = r.kind === 'rejected' ? `data-audit="${esc(r.mint)}"` : `data-coin="${esc(r.mint)}"`;
    return `<div class="row" ${r.mint ? actionAttr : ''}>
      <div class="row-l">
        <div class="row-title">${esc(r.title)}</div>
        <div class="row-sub">${esc(r.subtitle || fmtTime(r.ts))}</div>
        ${r.link ? `<div class="row-actions"><a class="fomo-link" href="${esc(r.link)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">Open on FOMO</a></div>` : ''}
      </div>
      <div class="row-r">
        <div class="row-title num">${esc(r.value || '')}</div>
      </div>
    </div>`;
  }

  function renderActivity() {
    $('seg-activity').classList.toggle('active', st.actMode === 'activity');
    $('seg-orders').classList.toggle('active', st.actMode === 'orders');
    $('activity-list').classList.toggle('hidden', st.actMode !== 'activity');
    $('orders-list').classList.toggle('hidden', st.actMode !== 'orders');

    const rows = filterActivity();
    $('activity-list').innerHTML = rows.length
      ? '<div class="list">' + rows.map(activityRowHtml).join('') + '</div>'
      : '<div class="empty">Nothing yet tonight</div>';

    const ords = st.orders || [];
    $('orders-list').innerHTML = ords.length
      ? '<div class="list">' + ords.map((o) => {
          const c = o.checks || {};
          return `<div class="row" data-coin="${esc(o.mint)}">
            <div class="row-l">
              <div class="row-title">${esc((o.side || '').toUpperCase())} ${esc((o.mint || '').slice(0, 8))} · ${esc(o.status)}</div>
              <div class="row-sub">${esc(fmtTime(o.ts))} · scr:${c.screen ? '✓' : '·'} api:${c.api ? '✓' : '·'} chn:${c.chain ? '✓' : '·'}</div>
              ${o.link ? `<div class="row-actions"><a class="fomo-link" href="${esc(o.link)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">Open on FOMO</a></div>` : ''}
            </div>
            <div class="row-r"><div class="row-title num">${fmtUsd(o.usd)}</div></div>
          </div>`;
        }).join('') + '</div>'
      : '<div class="empty">No orders yet</div>';
  }

  function renderAccount() {
    const acc = (st.state && st.state.account) || {};
    const snap = (st.state && st.state.fomo_snapshot) || null;
    const isPaper = (st.state && st.state.mode || 'PAPER') === 'PAPER';
    $('account-body').innerHTML = `
      <div class="card">
        <div class="bot-head">
          <span class="bot-name">Desk mode</span>
          <span class="pill ${isPaper ? 'pill-paper' : 'pill-green'}">${esc(st.state.mode || 'PAPER')}</span>
        </div>
        <div class="warn-box">${esc(acc.live_warning || 'LIVE trades real cash on FOMO. New coins can go to 0 in minutes. Only put in what you can lose.')}</div>
        <div class="row-sub">Switch to LIVE only after 3 PAPER nights, STEP 15 passing, and typing LIVE.</div>
      </div>

      <div class="card">
        <div class="setting-row"><span class="muted">Paper cash</span><span class="setting-val num">${fmtUsd(acc.paper_start_cash || 100)}</span></div>
        ${snap ? `<div class="setting-row"><span class="muted">FOMO cash (page read)</span><span class="setting-val num">${fmtUsd(snap.cash_usd)}</span></div>` : ''}
        <div class="setting-row"><span class="muted">FOMO handle</span><span class="setting-val">@${esc(acc.fomo_handle || 'DryBones226')}</span></div>
        <div class="setting-row"><span class="muted">Solana RPC</span><span class="setting-val">${esc(acc.rpc_url || 'set')}</span></div>
        <div class="setting-row"><span class="muted">Hosting</span><span class="setting-val">Plan ${esc(acc.hosting_plan || 'B')} (${esc(st.transport || '—')})</span></div>
        <div class="setting-row"><span class="muted">Vault</span><span class="setting-val">${esc(acc.vault || 'files · not on iPhone')}</span></div>
        <div class="setting-row"><span class="muted">Copy picks</span><span class="setting-val">off</span></div>
        <div class="setting-row"><span class="muted">Pushes</span><span class="setting-val">${st.transport === 'supabase' ? 'Plan B: Telegram only' : (acc.pushes_connected ? 'Connected' : 'Not connected')}</span></div>
        <div class="btn-row">
          ${acc.profile_url ? `<a class="btn" href="${esc(acc.profile_url)}" target="_blank" rel="noopener">Your FOMO profile</a>` : ''}
          ${acc.signup_url ? `<button class="btn" id="btn-invite" data-url="${esc(acc.signup_url)}">Invite a friend</button>` : ''}
        </div>
      </div>

${settingsGroupsHtml()}

      <div class="card">
        <div class="setting-row"><span class="muted">Signed in</span><span class="setting-val">${esc(st.sbEmail || (st.transport === 'local' ? 'Local token' : '—'))}</span></div>
        <div class="btn-row"><button id="btn-signout" class="btn btn-danger">Sign out</button></div>
      </div>
    `;
    bindSettings();
  }

  // ---- Coin & Audit sheets ----
  async function openCoin(mint) {
    let data = st.coins[mint];
    if (!data && st.transport === 'local') {
      try { data = await apiGet('/api/coin/' + encodeURIComponent(mint)); } catch (_) {}
    }
    const pos = (data && data.position) || ((st.state && st.state.positions) || []).find((p) => p.mint === mint) || null;
    const isPaper = (st.state && st.state.mode || 'PAPER') === 'PAPER';
    const sym = (data && data.coin && data.coin.symbol) || (pos && pos.symbol) || mint.slice(0, 6);
    const link = (data && data.link) || (pos && pos.link) || '';
    const px = (data && data.price) || (pos && pos.entry_price);
    const managed = pos && pos.managed;

    $('sheet-content').innerHTML = `
      <div class="sheet-head">
        <div>
          <strong style="font-size:18px">${esc(sym)}</strong>
          ${isPaper ? '<span class="pill pill-paper" style="margin-left:6px">PAPER</span>' : ''}
          <div class="row-sub">${esc((pos && pos.chain) || 'solana')} · ${esc(mint.slice(0, 6))}...${esc(mint.slice(-4))}</div>
        </div>
        <button class="icon-btn" id="sheet-close">&#x2715;</button>
      </div>
      <div style="font:600 34px var(--font-display)" class="num">${fmtPx(px)}</div>
      <canvas id="coin-candles" class="candles" style="margin-top:10px"></canvas>
      <div class="stat-grid">
        <div class="stat"><div class="stat-k">Position</div><div class="stat-v">${pos ? fmtUsd(pos.value_usd_at_adopt != null ? pos.value_usd_at_adopt : pos.size_usd) : 'None'}</div></div>
        <div class="stat"><div class="stat-k">Tokens</div><div class="stat-v">${pos && pos.tokens ? Number(pos.tokens).toLocaleString() : '—'}</div></div>
        <div class="stat"><div class="stat-k">Stop</div><div class="stat-v">${pos && pos.stop_price ? fmtPx(pos.stop_price) : (pos && !pos.managed ? 'Tracked' : '—')}</div></div>
      </div>
      <div class="btn-row">
        ${link ? `<a class="btn btn-blue" href="${esc(link)}" target="_blank" rel="noopener">Open on FOMO</a>` : ''}
        <button class="btn" id="btn-open-audit" data-mint="${esc(mint)}">Audit 8 layers</button>
      </div>
      ${pos ? `<div class="btn-row"><button class="btn btn-danger" id="btn-sell-sheet" data-mint="${esc(mint)}" data-managed="${managed ? '1' : '0'}">${managed ? 'Sell now' : 'Tracked only (manage on FOMO)'}</button></div>` : ''}
    `;
    $('sheet-backdrop').classList.remove('hidden');
    window.DeskChart.drawCandles($('coin-candles'), (data && data.candles) || [], pos && pos.stop_price);
  }

  async function openAudit(mint) {
    let aud = st.coins[mint] && st.coins[mint].audit;
    if (!aud && st.transport === 'local') {
      try { aud = await apiGet('/api/audit/' + encodeURIComponent(mint)); } catch (_) {}
    }
    const layers = (aud && aud.layers) || [];
    const byN = {};
    layers.forEach((l) => { byN[l.layer] = l; });
    const names = { 1: 'Mint auth', 2: 'Freeze auth', 3: 'Dev wallet', 4: 'Top 10', 5: 'Liquidity', 6: 'Pool age', 7: 'Bundles', 8: 'Delegations' };
    const discs = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
      const l = byN[n];
      const cls = !l ? 'disc-na' : (l.pass ? 'disc-ok' : 'disc-bad');
      const icon = !l ? '·' : (l.pass ? '✓' : '✕');
      return `<div class="audit-disc">
        <span class="disc-badge ${cls}">${icon}</span>
        <div style="min-width:0">
          <div style="font-weight:600;font-size:13px">${n}. ${esc(names[n])}</div>
          <div class="row-sub">${esc(l ? l.value : 'Not checked')}</div>
        </div>
      </div>`;
    }).join('');
    const sc = aud && aud.score;
    $('sheet-content').innerHTML = `
      <div class="sheet-head">
        <strong>Audit · ${esc(mint.slice(0, 8))}</strong>
        <button class="icon-btn" id="sheet-close">&#x2715;</button>
      </div>
      <div class="audit-stage"><div class="cyan-beam"></div>${discs}</div>
      <div class="card" style="margin-top:12px">
        <div class="setting-row"><span class="muted">Score</span><span class="setting-val">${sc && sc.score != null ? sc.score + '/100' : '—'}</span></div>
        <div class="setting-row"><span class="muted">Social</span><span class="setting-val">${sc && sc.social != null ? '+' + sc.social_pts : 'Social: off'}</span></div>
      </div>
      ${aud && aud.link ? `<div class="btn-row"><a class="btn btn-blue" href="${esc(aud.link)}" target="_blank" rel="noopener">Open on FOMO</a></div>` : ''}
    `;
    $('sheet-backdrop').classList.remove('hidden');
  }

  function closeSheet() { $('sheet-backdrop').classList.add('hidden'); }

  // ---- Events ----
  document.addEventListener('click', async (e) => {
    const tabBtn = e.target.closest('[data-tab]');
    if (tabBtn) { setTab(tabBtn.dataset.tab); return; }
    const gotoBtn = e.target.closest('[data-goto]');
    if (gotoBtn) { setTab(gotoBtn.dataset.goto); return; }
    const rangeBtn = e.target.closest('[data-range]');
    if (rangeBtn) {
      st.range = rangeBtn.dataset.range;
      document.querySelectorAll('.range-btn').forEach((b) => b.classList.toggle('active', b.dataset.range === st.range));
      refresh();
      return;
    }
    const coinRow = e.target.closest('[data-coin]');
    if (coinRow) { openCoin(coinRow.dataset.coin); return; }
    const audRow = e.target.closest('[data-audit]');
    if (audRow) { openAudit(audRow.dataset.audit); return; }
    if (e.target.id === 'sheet-close' || e.target.id === 'sheet-backdrop') { closeSheet(); return; }
    if (e.target.id === 'btn-open-audit') { openAudit(e.target.dataset.mint); return; }
    if (e.target.id === 'btn-invite') {
      const u = e.target.dataset.url;
      if (navigator.share) navigator.share({ title: 'FOMO', url: u }).catch(() => {});
      else if (navigator.clipboard) navigator.clipboard.writeText(u).then(() => { e.target.textContent = 'Link copied'; });
      return;
    }
    if (e.target.id === 'btn-signout') {
      localStorage.removeItem('desk_sb_token'); localStorage.removeItem('desk_app_token');
      st.sbToken = ''; st.appToken = '';
      showAuth('Signed out.');
      return;
    }
    const tog = e.target.closest('[data-toggle-bot]');
    if (tog && !tog.classList.contains('locked') && st.transport === 'local') {
      const name = tog.dataset.toggleBot;
      const action = tog.dataset.paused === '1' ? 'resume' : 'pause';
      try { await apiPost(`/api/bots/${name}/${action}`, {}); refresh(); } catch (err) { alert(err.message); }
      return;
    }
    if (e.target.id === 'btn-sell-sheet') {
      if (e.target.dataset.managed !== '1') { alert('This adopted position is tracked-only. Manage it directly on FOMO.'); return; }
      const m = e.target.dataset.mint;
      if (st.transport !== 'local') { alert('Plan B is read-only. Send "sell ' + m.slice(0, 6) + ' 100" in Telegram.'); return; }
      if (confirm('Confirm sell 100% of ' + m.slice(0, 6) + '?')) {
        try { await apiPost('/api/sell/' + encodeURIComponent(m), { pct: 100, confirm: true }); closeSheet(); refresh(); } catch (err) { alert(err.message); }
      }
    }
  });

  $('nav-avatar').onclick = () => setTab('account');
  $('nav-search').onclick = () => { $('search-bar').classList.toggle('hidden'); $('search-input').focus(); };
  $('search-input').oninput = (e) => { st.search = e.target.value.trim(); render(); };
  $('seg-activity').onclick = () => { st.actMode = 'activity'; renderActivity(); };
  $('seg-orders').onclick = () => { st.actMode = 'orders'; renderActivity(); };

  $('btn-auth-go').onclick = async () => {
    const email = $('auth-email').value.trim();
    const pass = $('auth-pass').value;
    if (!email) { $('auth-msg').textContent = 'Enter your allowlisted email.'; return; }
    $('auth-msg').textContent = 'Working...';
    try {
      const res = await sbSignIn(email, pass);
      if (res === 'signed_in') {
        st.transport = 'supabase';
        setTab('home');
        refresh();
      } else {
        $('auth-msg').textContent = 'Magic link sent — open the link on this iPhone to sign in.';
      }
    } catch (err) {
      $('auth-msg').textContent = err.message;
    }
  };

  $('btn-save-link').onclick = () => {
    const raw = $('desk-link-input').value.trim();
    const m = raw.match(/#t=([^&\s]+)/);
    const tok = m ? m[1] : raw;
    if (!tok) return;
    st.appToken = tok;
    localStorage.setItem('desk_app_token', tok);
    st.transport = 'local';
    setTab('home');
    refresh();
  };

  // ---- Boot ----
  (async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
  await consumeHash();
  if (st.appToken && isLocalOrigin()) {
    st.transport = 'local';
    setTab('home');
    refresh();
  } else if (st.sbToken) {
    st.transport = 'supabase';
    setTab('home');
    refresh();
  } else {
    showAuth(authReturnError);
  }
  setInterval(() => { if (st.transport) refresh(); }, CFG.POLL_MS || 15000);
  })();
})();
