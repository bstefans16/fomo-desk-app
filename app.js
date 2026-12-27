/* STEP 10 iPhone app. Live data comes from Supabase after magic-link sign-in.
   Never invent a number. FOMO links only via DeskLinks. */
(function () {
  const BOTS = [
    { name: "scanner", label: "Scanner", color: "#64d2ff" },
    { name: "analyst", label: "Analyst", color: "#ffd60a" },
    { name: "brain", label: "Brain", color: "#bf5af2" },
    { name: "executor", label: "Executor", color: "#00d35a" },
    { name: "risk", label: "Risk", color: "#ff6b9a" },
  ];
  const RANGES = ["LIVE", "1H", "4H", "1D", "1W", "ALL"];
  const SETTINGS = [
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
    ["desk", "desk.fee_pct", 0, 5],
  ];

  const params = new URLSearchParams(location.search);
  const demo = params.get("demo") === "1";
  const state = {
    tab: "home",
    view: null,
    mint: null,
    range: "LIVE",
    loading: true,
    offline: false,
    retryIn: 15,
    lastUpdate: null,
    session: null,
    denied: false,
    authMsg: "",
    data: {
      state: null,
      chart: null,
      activity: [],
      orders: [],
      coins: [],
      audits: {},
      decisions: {},
      account: null,
      settings: {},
      screen: null,
    },
    activityPage: 0,
    activityDone: false,
    ordersMode: false,
    searchOpen: false,
    searchQ: "",
    sellPct: 100,
    sheet: null,
    frameFlip: false,
    liveConfirm: "",
    copied: false,
    picks: "off",
    picksTime: "",
    prevBalance: null,
    shownFrame: null,
  };

  let sb = null;
  let pollTimer = null;
  let retryTimer = null;
  const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function money(n) {
    if (n == null || n === "" || !Number.isFinite(Number(n))) return "—";
    return "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function pct(n) {
    if (n == null || !Number.isFinite(Number(n))) return "—";
    const v = Number(n);
    return (v > 0 ? "+" : "") + v.toFixed(2) + "%";
  }
  function mult(n) {
    if (n == null || !Number.isFinite(Number(n))) return "—";
    return Number(n).toFixed(2) + "×";
  }
  function when(ts) {
    if (!ts) return "";
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  function links() { return window.DeskLinks; }
  function coinHref(mint) { return links().coinUrl(mint, "solana"); }

  function client() {
    if (sb) return sb;
    const cfg = window.DESK_CONFIG || {};
    if (!window.supabase || !cfg.SUPABASE_URL) return null;
    const key = cfg.SUPABASE_PUBLISHABLE_KEY || cfg.SUPABASE_ANON_KEY;
    sb = window.supabase.createClient(cfg.SUPABASE_URL, key, {
      auth: { persistSession: true, detectSessionInUrl: true, flowType: "pkce" },
    });
    return sb;
  }

  async function loadAll() {
    if (demo) {
      state.loading = false;
      state.offline = false;
      render();
      return;
    }
    const c = client();
    if (!c || !state.session) return;
    try {
      const [st, ch, act, ord, coins, audits, dec, acct, sets, scr] = await Promise.all([
        c.from("desk_state").select("data,updated_at").eq("id", 1).maybeSingle(),
        c.from("desk_chart").select("range,points,marks,updated_at").eq("range", state.range).maybeSingle(),
        c.from("desk_activity").select("*").order("ts", { ascending: false }).range(0, 29),
        c.from("desk_orders").select("*").order("ts", { ascending: false }).limit(30),
        c.from("desk_coin").select("mint,data,updated_at"),
        c.from("desk_audit").select("mint,layers,updated_at"),
        c.from("desk_decisions").select("*").order("ts", { ascending: false }).limit(100),
        c.from("desk_account").select("data,updated_at").eq("id", 1).maybeSingle(),
        c.from("desk_settings").select("key,value,updated_at"),
        c.from("desk_screen").select("id,jpeg_b64,ts").eq("id", 1).maybeSingle(),
      ]);
      const err = [st, ch, act, ord, coins, audits, dec, acct, sets, scr].find((r) => r && r.error);
      if (err) throw err.error;
      const email = String((state.session.user && state.session.user.email) || "").toLowerCase();
      const allowed = email === "drybones23@protonmail.com" || email === "b.stefanovic16@gmail.com";
      if (!allowed || !st.data) {
        state.denied = true;
        state.loading = false;
        render();
        return;
      }
      state.denied = false;
      state.data.state = st.data.data || {};
      state.data.chart = ch.data || { points: [], marks: [] };
      state.data.activity = act.data || [];
      state.data.orders = ord.data || [];
      state.data.coins = coins.data || [];
      const amap = {};
      (audits.data || []).forEach((r) => { amap[r.mint] = r.layers || []; });
      state.data.audits = amap;
      const dmap = {};
      BOTS.forEach((b) => { dmap[b.name] = []; });
      (dec.data || []).forEach((r) => {
        if (!dmap[r.bot]) dmap[r.bot] = [];
        if (dmap[r.bot].length < 20) dmap[r.bot].push(r);
      });
      state.data.decisions = dmap;
      state.data.account = (acct.data && acct.data.data) || {};
      const smap = {};
      (sets.data || []).forEach((r) => { smap[r.key] = r.value; });
      state.data.settings = smap;
      state.data.screen = scr.data || null;
      state.lastUpdate = (st.data && st.data.updated_at) || new Date().toISOString();
      state.offline = false;
      state.loading = false;
      state.retryIn = 15;
    } catch (e) {
      state.offline = true;
      state.loading = false;
      state.retryIn = Math.min(60, (state.retryIn || 15));
    }
    render();
  }

  async function loadMoreActivity() {
    if (demo || state.activityDone) return;
    const c = client();
    if (!c) return;
    const from = (state.data.activity || []).length;
    const res = await c.from("desk_activity").select("*").order("ts", { ascending: false }).range(from, from + 29);
    if (res.error) { state.offline = true; render(); return; }
    const rows = res.data || [];
    state.data.activity = (state.data.activity || []).concat(rows);
    if (rows.length < 30) state.activityDone = true;
    render();
  }

  async function sendCommand(action, payload) {
    if (demo) return { error: "Preview only" };
    const c = client();
    if (!c) return { error: "Not signed in" };
    const { error } = await c.from("desk_commands").insert({ action, payload: payload || {} });
    return { error: error ? error.message : null };
  }

  function errorRow() {
    if (!state.offline) return "";
    const t = state.lastUpdate ? when(state.lastUpdate) : "—";
    return `<div class="error-row">Desk offline · retrying in ${esc(state.retryIn)}s · last update ${esc(t)}</div>`;
  }

  function skeleton() {
    return `<div class="screen">
      <div class="skel" style="height:44px;margin-top:8px"></div>
      <div class="skel" style="height:84px;margin-top:16px"></div>
      <div class="skel" style="height:220px;margin-top:12px"></div>
      <div class="skel" style="height:180px;margin-top:12px;border-radius:22px"></div>
    </div>`;
  }

  function odo(text) {
    const chars = String(text).split("");
    return `<div class="odo" aria-label="${esc(text)}">` + chars.map((ch, i) => {
      if (!/[0-9]/.test(ch)) return `<span>${esc(ch)}</span>`;
      const n = Number(ch);
      let strip = "";
      for (let d = 0; d <= 9; d++) strip += `<span>${d}</span>`;
      return `<span class="digit"><span class="strip" style="transform:translateY(-${n}em);transition-delay:${i * 30}ms">${strip}</span></span>`;
    }).join("") + `</div>`;
  }

  function paperBadge(mode) {
    return String(mode || "").toUpperCase() === "PAPER" ? `<span class="paper">PAPER</span>` : "";
  }

  function navbar(title) {
    return `<div class="nav">
      <button class="icon-btn avatar" data-go="account" aria-label="Account">B</button>
      <h1>${esc(title || "Grok Bot")} ›</h1>
      <button class="icon-btn" data-search aria-label="Search">⌕</button>
      <button class="icon-btn" data-go="activity" aria-label="Notifications"><span class="bell-dot"></span>◔</button>
    </div>${errorRow()}
    ${state.searchOpen ? `<div class="search-box"><input class="field" id="search" placeholder="Name, symbol or mint" value="${esc(state.searchQ)}"></div>${searchResults()}` : ""}`;
  }

  function searchResults() {
    const q = state.searchQ.trim().toLowerCase();
    if (!q) return "";
    const hits = (state.data.coins || []).filter((c) => {
      const d = c.data || {};
      return [c.mint, d.name, d.symbol].some((v) => String(v || "").toLowerCase().includes(q));
    });
    if (!hits.length) return `<div class="note">No match</div>`;
    return hits.map((c) => {
      const d = c.data || {};
      return `<button class="row" data-coin="${esc(c.mint)}"><span><div class="title">${esc(d.name || d.symbol || c.mint)}</div><div class="sub">${esc(d.symbol || "")}</div></span></button>`;
    }).join("");
  }

  function activityRow(row) {
    const mint = row.mint;
    const kind = String(row.kind || "").toLowerCase();
    const open = kind === "rejected" ? "audit" : "coin";
    const href = mint ? coinHref(mint) : "";
    return `<div>
      <button class="row" data-${open}="${esc(mint || "")}">
        <span><div class="title">${esc(row.title || kind)}</div><div class="sub">${esc(row.subtitle || "")}</div></span>
        <span class="val">${esc(row.value || "")}</span>
      </button>
      ${mint ? `<a class="fomo-link" href="${esc(href)}" target="_blank" rel="noopener">Open on FOMO</a>` : ""}
    </div>`;
  }

  function decisionsOf(name) {
    return (state.data.decisions || {})[name] || [];
  }

  function symbolOf(mint) {
    const row = coinByMintSafe(mint);
    const d = (row && row.data) || {};
    return d.symbol || d.name || "";
  }

  function coinByMintSafe(mint) {
    return (state.data.coins || []).find((c) => c.mint === mint) || null;
  }

  function botCard(bot, full) {
    const st = state.data.state || {};
    const info = (st.bots || []).find((b) => b.name === bot.name) || {};
    const paused = !!info.paused;
    const decs = decisionsOf(bot.name);
    let head = "";
    let extra = "";
    if (bot.name === "scanner") {
      head = decs.length ? decs.length + " pools" : "— pools";
      extra = decs.slice(0, 4).map((d) => {
        const data = d.data || {};
        const verdict = String(data.verdict || "").toLowerCase();
        const sym = symbolOf(d.mint) || d.mint || "";
        if (verdict === "killed" || verdict === "kill") {
          return `<div class="killed">${esc(sym)} · ${esc(data.reason || "")}</div>`;
        }
        if (verdict === "passed" || verdict === "pass") {
          return `<div class="bot-sub">${esc(sym)} → Analyst</div>`;
        }
        return `<div class="bot-sub">${esc(sym)}${data.reason ? " · " + esc(data.reason) : ""}</div>`;
      }).join("");
    } else if (bot.name === "analyst") {
      head = decs.length ? decs.length + " taken apart" : "— taken apart";
      const last = decs[0] && decs[0].data ? decs[0].data : {};
      const score = last.score;
      const social = last.social_pts != null ? last.social_pts : last.social;
      const layers = state.data.audits[decs[0] && decs[0].mint] || [];
      extra = `<div class="layers">${Array.from({ length: 8 }).map((_, i) => {
        const L = layers.find((x) => Number(x.layer) === i + 1) || layers[i];
        const cls = L && (L.pass === true || L.pass === 1) ? "ok" : L && (L.pass === false || L.pass === 0) ? "bad" : "";
        return `<i class="${cls}"></i>`;
      }).join("")}</div>`;
      if (score != null && Number.isFinite(Number(score))) {
        const n = Math.max(0, Math.min(100, Number(score)));
        extra += `<div class="ring" style="--p:${n};${n >= 70 ? "" : "color:#fff"}">${esc(Math.round(n))}</div>`;
      }
      if (social != null && social !== "") extra += `<div class="bot-sub">Social +${esc(social)}</div>`;
    } else if (bot.name === "brain") {
      head = "Sizing";
      const pos = (st.positions || [])[0];
      if (pos && pos.size_usd != null && st.balance) {
        const share = (Number(pos.size_usd) / Number(st.balance)) * 100;
        extra = `<div class="bot-sub">${esc(money(pos.size_usd))} · ${esc(share.toFixed(0))}% of cash</div>`;
      }
      extra += `<div class="bot-sub">80+ = full size</div><div class="bot-sub">under 80 = half size</div>`;
    } else if (bot.name === "executor") {
      const trades = (state.data.orders || []).filter((o) => o.side === "buy");
      head = trades.length ? trades.length + " trades" : "— trades";
      const last = (state.data.orders || [])[0];
      const dip = state.data.settings["executor.dip_pct"];
      let bar = dip != null && dip !== "" ? "Waiting for a dip -" + dip + "%" : "Waiting for a dip";
      if (last && (last.status === "clicking" || last.status === "queued")) bar = "Clicking Buy...";
      if (last && last.status === "done" && last.side === "buy") bar = "✓ Bought · verified";
      extra = `<div class="bot-sub">${esc(bar)}</div>`;
    } else if (bot.name === "risk") {
      head = "Guarding";
      const stop = state.data.settings["risk.stop_pct"];
      const trail = state.data.settings["executor.trail_pct"];
      extra = `<div class="pills">
        ${stop != null && stop !== "" ? `<span class="pill red">stop -${esc(stop)}%</span>` : ""}
        ${trail != null && trail !== "" ? `<span class="pill green">trail ${esc(trail)}%</span>` : ""}
      </div>`;
    }
    if (paused) head = (head ? head + " · " : "") + "Paused";
    return `<article class="bot-card${full ? " full" : ""}">
      <div class="bot-name" style="color:${bot.color}">${esc(bot.label)}</div>
      <div class="bot-sub">${esc(head)}</div>
      ${extra}
    </article>`;
  }

  function frameSrc() {
    const scr = state.data.screen;
    if (!scr) return null;
    if (scr.jpeg_b64 && String(scr.jpeg_b64).indexOf("Paused") === -1) {
      if (String(scr.jpeg_b64).startsWith("data:")) return scr.jpeg_b64;
      return "data:image/jpeg;base64," + scr.jpeg_b64;
    }
    return null;
  }

  function liveScreen() {
    const scr = state.data.screen;
    const paused = scr && (scr.label === "Paused · private" || scr.jpeg_b64 === "Paused · private");
    const src = paused ? null : frameSrc();
    const age = scr && scr.ts ? (Date.now() - new Date(scr.ts).getTime()) / 1000 : null;
    const fresh = age != null && age < 5;
    const left = fresh
      ? `<span><i class="dot live"></i>Live · Bot's computer</span>`
      : `<span><i class="dot"></i>Last frame ${esc(scr && scr.ts ? when(scr.ts) : "—")}</span>`;
    const last = (state.data.orders || [])[0];
    const checks = last && last.checks ? last.checks : {};
    const chk = (v) => `<i class="check ${v === true || v === 1 ? "ok" : v === false || v === 0 ? "bad" : ""}"></i>`;
    let lane = "Idle";
    let laneColor = "rgba(235,235,245,0.6)";
    if (last && (last.status === "clicking" || last.status === "queued" || last.status === "verifying")) {
      lane = last.side === "sell" ? "Executor · selling" : "Executor · buying";
      laneColor = "#00d35a";
    }
    const sym = last && last.mint ? (symbolOf(last.mint) || "") : "";
    const verb = last && last.side === "sell" ? "Sold" : "Bought";
    const orderText = last
      ? verb + (sym ? " " + sym : "") + " · " + money(last.usd) + (last.status === "done" ? " · verified" : last.status ? " · " + last.status : "")
      : "No order yet";
    const front = state.frameFlip ? "b" : "a";
    const back = state.frameFlip ? "a" : "b";
    return `<div class="live-card" data-fullscreen>
      <div class="frame-wrap">
        ${paused ? `<div class="paused-private">Paused · private</div>` : ""}
        ${src ? `<img class="buf a${front === "a" ? " show" : ""}" alt="" src="${front === "a" ? esc(src) : ""}"><img class="buf b${front === "b" ? " show" : ""}" alt="" src="${front === "b" ? esc(src) : ""}">` : (!paused ? `<div class="paused-private">No frame yet</div>` : "")}
        <div class="frame-meta">${left}<span style="color:${laneColor}">${esc(lane)}</span></div>
      </div>
      <div class="last-order">
        <span>${esc(orderText)}</span>
        <span class="checks" title="screen, api, chain">${chk(checks.screen)}${chk(checks.api)}${chk(checks.chain)}</span>
      </div>
    </div>`;
  }

  function runningCount() {
    const bots = (state.data.state && state.data.state.bots) || [];
    if (!bots.length) return "—";
    return String(bots.filter((b) => !b.paused).length);
  }

  function priceText(n) {
    if (n == null || !Number.isFinite(Number(n))) return "—";
    const v = Number(n);
    if (v !== 0 && Math.abs(v) < 0.01) return "$" + v.toPrecision(4);
    return money(v);
  }

  function ageText(d) {
    if (d.age) return String(d.age);
    const raw = d.created_at || d.migrated_at;
    if (!raw) return "";
    const ms = Date.now() - new Date(raw).getTime();
    if (!Number.isFinite(ms) || ms < 0) return "";
    const h = ms / 3600000;
    if (h < 1) return Math.max(1, Math.round(ms / 60000)) + "m old";
    if (h < 48) return Math.round(h) + "h old";
    return Math.round(h / 24) + "d old";
  }

  function home() {
    if (state.loading && !state.data.state) return skeleton() + tabbar();
    const st = state.data.state || {};
    const hasTrade = (state.data.activity || []).length > 0;
    const bal = st.balance;
    const today = st.today_pct;
    return `<div class="screen">
      ${navbar("Grok Bot")}
      <div class="balance-row">${odo(bal == null ? "—" : money(bal))}${paperBadge(st.mode)}</div>
      <div class="meta-row">
        <span class="today ${Number(today) < 0 ? "down" : "up"}">${esc(pct(today))} today</span>
        <span class="mult">${esc(mult(st.multiplier))}</span>
      </div>
      <canvas class="chart" id="home-chart"></canvas>
      <div class="ranges">${RANGES.map((r) => `<button data-range="${r}" class="${state.range === r ? "on" : ""}">${r}</button>`).join("")}</div>
      ${liveScreen()}
      <div class="section-h"><h2>Bots · ${runningCount()} running</h2></div>
      <div class="carousel">${BOTS.map((b) => botCard(b, false)).join("")}</div>
      <div class="section-h"><h2>Activity · See all</h2><button data-go="activity">See all</button></div>
      ${hasTrade ? (state.data.activity || []).slice(0, 5).map(activityRow).join("") : `<div class="empty">Waiting for the first trade</div>`}
    </div>${tabbar()}`;
  }

  function botsTab() {
    if (state.loading && !state.data.state) return skeleton() + tabbar();
    const positions = ((state.data.state || {}).positions || []).length;
    return `<div class="screen">
      ${navbar("Bots")}
      ${BOTS.map((b) => {
        const info = ((state.data.state || {}).bots || []).find((x) => x.name === b.name) || {};
        const paused = !!info.paused;
        const locked = b.name === "risk" && positions > 0;
        const decs = (state.data.decisions || {})[b.name] || [];
        return `<article class="bot-card full">
          <div style="display:flex;align-items:center;gap:8px">
            <i class="dot ${paused ? "" : "live"}" style="background:${paused ? "#8e8e93" : b.color}"></i>
            <div class="bot-name" style="color:${b.color};flex:1">${esc(b.label)}</div>
            <button class="switch ${paused ? "" : "on"}" data-pause="${b.name}" data-paused="${paused ? "1" : "0"}" ${locked ? "disabled" : ""} aria-label="Pause ${esc(b.label)}"><i></i></button>
          </div>
          <div class="bot-sub">${paused ? "Paused" : "Running"}${locked ? " · locked while a position is open" : ""}</div>
          <button class="fomo-link" data-go="account">Settings</button>
          ${decs.length ? decs.map((d) => {
            const mint = d.mint;
            return `<div class="row"><span><div class="title">${esc((d.data && (d.data.verdict || d.data.reason || d.data.symbol)) || b.label)}</div><div class="sub">${esc(when(d.ts))}</div></span></div>
              ${mint ? `<a class="fomo-link" href="${esc(coinHref(mint))}" target="_blank" rel="noopener">Open on FOMO</a>` : ""}`;
          }).join("") : `<div class="note">No decisions yet</div>`}
        </article>`;
      }).join("")}
    </div>${tabbar()}`;
  }

  function activityTab() {
    if (state.loading && !state.data.state) return skeleton() + tabbar();
    const rows = state.ordersMode ? (state.data.orders || []) : (state.data.activity || []);
    return `<div class="screen">
      ${navbar("Activity")}
      <div class="seg">
        <button data-actmode="activity" class="${state.ordersMode ? "" : "on"}">Activity</button>
        <button data-actmode="orders" class="${state.ordersMode ? "on" : ""}">Orders</button>
      </div>
      ${rows.length === 0 ? `<div class="empty">Nothing yet tonight</div>` : rows.map((row) => {
        if (state.ordersMode) {
          const checks = row.checks || {};
          const chk = (v) => `<i class="check ${v === true || v === 1 ? "ok" : v === false || v === 0 ? "bad" : ""}"></i>`;
          return `<div>
            <button class="row" data-coin="${esc(row.mint || "")}">
              <span><div class="title">${esc((row.side || "") + " " + (row.mint || ""))}</div><div class="sub">${esc(row.status || "")} · ${esc(when(row.ts))}</div></span>
              <span class="val">${esc(money(row.usd))}<span class="checks">${chk(checks.screen)}${chk(checks.api)}${chk(checks.chain)}</span></span>
            </button>
            ${row.mint ? `<a class="fomo-link" href="${esc(coinHref(row.mint))}" target="_blank" rel="noopener">Open on FOMO</a>` : ""}
          </div>`;
        }
        return activityRow(row);
      }).join("")}
      ${!state.ordersMode && !state.activityDone && (state.data.activity || []).length >= 30 ? `<button class="ghost" data-more style="width:100%;margin-top:12px">More</button>` : ""}
    </div>${tabbar()}`;
  }

  function coinByMint(mint) {
    return (state.data.coins || []).find((c) => c.mint === mint) || null;
  }

  function shieldChip(mint) {
    const layers = state.data.audits[mint] || [];
    if (!layers.length) return "";
    const passed = layers.filter((L) => L && (L.pass === true || L.pass === 1)).length;
    return `<span class="pill">${passed}/8</span>`;
  }

  function sinceEntry(d) {
    const pos = d.position;
    if (!pos || pos.entry_price == null || d.price == null) return "";
    const entry = Number(pos.entry_price);
    if (!entry) return "";
    const ch = ((Number(d.price) - entry) / entry) * 100;
    const arrow = ch >= 0 ? "▲" : "▼";
    return `<div class="today ${ch < 0 ? "down" : "up"}">${arrow} ${esc(Math.abs(ch).toFixed(2))}% since entry</div>`;
  }

  function coinView() {
    const mint = state.mint;
    const row = coinByMint(mint);
    const d = (row && row.data) || {};
    const mode = (state.data.state || {}).mode;
    const pos = d.position;
    return `<div class="screen">
      <div class="nav"><button class="icon-btn" data-back aria-label="Back">‹</button><h1>${esc(d.name || d.symbol || "Coin")}</h1>${paperBadge(mode)}</div>
      ${errorRow()}
      <div class="note">${esc(d.symbol || "—")} · Solana${ageText(d) ? " · " + esc(ageText(d)) : ""} ${shieldChip(mint)}</div>
      <div class="coin-price num">${d.price == null ? "—" : esc(priceText(d.price))}</div>
      ${sinceEntry(d)}
      <canvas class="chart" id="coin-chart"></canvas>
      <div class="card">
        <div class="row"><span class="title">Market cap</span><span class="val">${d.market_cap == null ? "—" : esc(money(d.market_cap))}</span></div>
        <div class="row"><span class="title">Liquidity</span><span class="val">${d.liquidity == null ? "—" : esc(money(d.liquidity))}</span></div>
        <div class="row"><span class="title">Holders</span><span class="val">${d.holders == null ? "—" : esc(d.holders)}</span></div>
      </div>
      <div class="note">${pos ? "Your position · " + money(pos.size_usd) + " in · Executor" : "No position"}</div>
      <div class="btn-row">
        <a href="${esc(coinHref(mint))}" target="_blank" rel="noopener">Open on FOMO</a>
        <button data-sell>Sell now</button>
      </div>
    </div>${state.sheet === "sell" ? sellSheet() : ""}${tabbar()}`;
  }

  function sellSheet() {
    return `<div class="sheet-back" data-close-sheet>
      <div class="sheet" data-sheet>
        <div class="seg">${[25, 50, 100].map((p) => `<button data-pct="${p}" class="${state.sellPct === p ? "on" : ""}">${p}%</button>`).join("")}</div>
        <button class="primary" data-confirm-sell>Confirm sell</button>
      </div>
    </div>`;
  }

  function socialLine(d, mint) {
    const social = d.social != null ? d.social : d.social_pts;
    if (social == null || social === "") return "Social: off";
    const u15 = d.u15 != null ? d.u15 : "—";
    const smart = d.smart != null ? d.smart : "—";
    return "Social +" + social + " · " + u15 + " accounts in 15m · " + smart + " top traders hold";
  }

  function auditView() {
    const mint = state.mint;
    const layers = state.data.audits[mint] || [];
    const row = coinByMint(mint);
    const d = (row && row.data) || {};
    const social = d.social;
    return `<div class="screen">
      <div class="nav"><button class="icon-btn" data-back aria-label="Back">‹</button><h1>Audit</h1></div>
      ${errorRow()}
      <div class="beam"></div>
      <div class="discs">${Array.from({ length: 8 }).map((_, i) => {
        const L = layers.find((x) => Number(x.layer) === i + 1) || layers[i];
        const ok = L && (L.pass === true || L.pass === 1);
        const bad = L && (L.pass === false || L.pass === 0);
        return `<div class="disc ${ok ? "ok" : bad ? "bad" : ""}"><div>${L ? (ok ? "✓" : bad ? "✕" : "") : ""}</div><div>${esc(L ? (L.value || L.name || "") : "—")}</div></div>`;
      }).join("")}</div>
      <div class="card" style="margin-top:14px"><div class="row"><span class="title">${socialLine(d, mint)}</span></div></div>
      ${mint ? `<a class="fomo-link" href="${esc(coinHref(mint))}" target="_blank" rel="noopener">Open on FOMO</a>` : ""}
    </div>${tabbar()}`;
  }

  function settingControl(group, key, lo, hi) {
    const val = state.data.settings[key];
    const shown = val == null ? "" : String(val);
    if (key === "desk.mode") {
      return `<div class="setting"><label>${esc(key)}</label><div class="pair"><span class="num">${esc(shown || "—")}</span></div></div>`;
    }
    if (lo == null) {
      return `<div class="setting"><label>${esc(key)}</label><div class="pair"><input type="text" data-setting="${esc(key)}" value="${esc(shown)}"></div></div>`;
    }
    return `<div class="setting"><label>${esc(key)}</label><div class="pair">
      <input type="range" min="${lo}" max="${hi}" step="any" data-setting-range="${esc(key)}" value="${esc(shown || lo)}">
      <input type="number" min="${lo}" max="${hi}" step="any" data-setting="${esc(key)}" value="${esc(shown)}">
    </div></div>`;
  }

  function accountTab() {
    if (state.loading && !state.data.state && !demo) return skeleton() + tabbar();
    const acct = state.data.account || {};
    const mode = String(acct.mode || (state.data.state || {}).mode || "PAPER").toUpperCase();
    const handle = acct.fomo_handle || state.data.settings["desk.fomo_handle"] || "";
    const profile = handle ? links().profileUrl(handle) : links().SIGNUP_URL;
    const invite = links().SIGNUP_URL;
    const groups = ["scanner", "analyst", "social", "brain", "executor", "risk", "desk"];
    return `<div class="screen">
      ${navbar("Account")}
      <div class="seg">
        <button data-mode="PAPER" class="${mode === "PAPER" ? "on" : ""}">PAPER</button>
        <button data-mode="LIVE" class="${mode === "LIVE" ? "on" : ""}">LIVE</button>
      </div>
      ${state.sheet === "live" ? `<div class="sheet-back"><div class="sheet"><p>Type LIVE to switch</p><input id="live-confirm" value="${esc(state.liveConfirm)}"><button class="primary" data-live-go>Switch to LIVE</button></div></div>` : ""}
      <div class="card">
        <div class="row"><span class="title">Cash</span><span class="val">${esc(money(acct.cash))}</span></div>
        <a class="row" href="${esc(profile)}" target="_blank" rel="noopener"><span class="title">Your FOMO profile</span><span class="val">›</span></a>
        <button class="row" data-invite><span class="title">Invite a friend</span><span class="val">${state.copied ? "Link copied" : "Share"}</span></button>
      </div>
      ${groups.map((g) => `<div class="section-h"><h2>${esc(g[0].toUpperCase() + g.slice(1))}</h2></div><div class="card">${SETTINGS.filter((s) => s[0] === g).map((s) => settingControl(s[0], s[1], s[2], s[3])).join("")}</div>`).join("")}
      <div class="section-h"><h2>Copy picks</h2></div>
      <div class="card">
        <div class="seg">${["off", "every 24h", "12h", "6h"].map((x) => `<button data-picks="${esc(x)}" class="${state.picks === x ? "on" : ""}">${esc(x)}</button>`).join("")}</div>
        <div class="note">${esc(state.picksTime || "")}</div>
      </div>
      <div class="section-h"><h2>Notifications</h2></div>
      <div class="card">
        <div class="row"><span class="title">Pushes</span><span class="val">Plan B uses Telegram</span></div>
        <div class="note">Plan B: Telegram only, the row says so.</div>
      </div>
      <button class="ghost" data-signout style="width:100%;margin-top:16px">Sign out</button>
    </div>${tabbar()}`;
  }

  function tabbar() {
    const tabs = [["home", "Home"], ["bots", "Bots"], ["activity", "Activity"], ["account", "Account"]];
    return `<nav class="tabbar">${tabs.map(([id, label]) => `<button data-go="${id}" class="${state.tab === id && !state.view ? "on" : ""}">${label}</button>`).join("")}</nav>`;
  }

  function authScreen() {
    return `<div class="auth">
      <h1>Grok Bot</h1>
      <p>Sign in with a magic link. Only the allowlisted emails can read the desk.</p>
      <input id="email" type="email" autocomplete="email" placeholder="Email">
      <button class="primary" data-magic>Send magic link</button>
      <p class="note">${esc(state.authMsg)}</p>
    </div>`;
  }

  function deniedScreen() {
    return `<div class="auth"><h1>Not allowed</h1><p>This email is not on the desk allowlist.</p><button class="ghost" data-signout>Sign out</button></div>`;
  }

  function rollOdometer(prev) {
    if (reduceMotion || prev == null) return;
    const odoEl = document.querySelector(".odo");
    if (!odoEl) return;
    const next = odoEl.getAttribute("aria-label") || "";
    if (prev === next) return;
    const digits = odoEl.querySelectorAll(".digit .strip");
    const prevDigits = String(prev).replace(/[^0-9]/g, "");
    const nextDigits = String(next).replace(/[^0-9]/g, "");
    digits.forEach((strip, i) => {
      const before = prevDigits[i];
      const after = nextDigits[i];
      if (before == null || before === after) return;
      strip.style.transition = "none";
      strip.style.transform = "translateY(-" + Number(before) + "em)";
      void strip.offsetHeight;
      strip.style.transition = "";
      strip.style.transform = "translateY(-" + Number(after) + "em)";
    });
  }

  function render() {
    const root = document.getElementById("app");
    const prevBal = state.prevBalance;
    if (!demo && !state.session) {
      root.innerHTML = authScreen();
      bind();
      return;
    }
    if (state.denied) {
      root.innerHTML = deniedScreen();
      bind();
      return;
    }
    let html = "";
    if (state.view === "coin") html = coinView();
    else if (state.view === "audit") html = auditView();
    else if (state.tab === "bots") html = botsTab();
    else if (state.tab === "activity") html = activityTab();
    else if (state.tab === "account") html = accountTab();
    else html = home();
    root.innerHTML = html;
    const balNow = state.data.state && state.data.state.balance;
    rollOdometer(prevBal);
    if (balNow != null) state.prevBalance = money(balNow);
    drawCharts();
    bind();
    swapFrame();
  }

  function swapFrame() {
    const src = frameSrc();
    if (!src || src === state.shownFrame) { state.shownFrame = src || state.shownFrame; return; }
    const imgs = document.querySelectorAll(".frame-wrap img.buf");
    if (imgs.length < 2) { state.shownFrame = src; return; }
    const incoming = state.frameFlip ? imgs[0] : imgs[1];
    const outgoing = state.frameFlip ? imgs[1] : imgs[0];
    incoming.onload = () => {
      incoming.classList.add("show");
      outgoing.classList.remove("show");
      state.frameFlip = !state.frameFlip;
      state.shownFrame = src;
    };
    incoming.src = src;
  }

  function drawCharts() {
    const homeCanvas = document.getElementById("home-chart");
    if (homeCanvas && window.DeskChart) {
      const ch = state.data.chart || {};
      const marks = (ch.marks || []).map((m) => Object.assign({}, m, { label: m.title || m.kind || "" }));
      window.DeskChart.line(homeCanvas, ch.points || [], marks);
    }
    const coinCanvas = document.getElementById("coin-chart");
    if (coinCanvas && window.DeskChart) {
      const row = coinByMint(state.mint);
      const d = (row && row.data) || {};
      const candles = d.candles || [];
      const exit = d.position && d.position.stop_price;
      window.DeskChart.candles(coinCanvas, candles, exit);
    }
  }

  function bind() {
    const root = document.getElementById("app");
    root.querySelectorAll("[data-go]").forEach((el) => el.addEventListener("click", () => {
      state.tab = el.getAttribute("data-go");
      state.view = null;
      render();
    }));
    root.querySelectorAll("[data-back]").forEach((el) => el.addEventListener("click", () => { state.view = null; render(); }));
    root.querySelectorAll("[data-search]").forEach((el) => el.addEventListener("click", () => { state.searchOpen = !state.searchOpen; render(); }));
    const search = document.getElementById("search");
    if (search) search.addEventListener("input", () => { state.searchQ = search.value; render(); const again = document.getElementById("search"); if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); } });
    root.querySelectorAll("[data-range]").forEach((el) => el.addEventListener("click", async () => {
      state.range = el.getAttribute("data-range");
      if (!demo && client() && state.session) {
        const ch = await client().from("desk_chart").select("range,points,marks,updated_at").eq("range", state.range).maybeSingle();
        if (!ch.error) state.data.chart = ch.data || { points: [], marks: [] };
      }
      render();
    }));
    root.querySelectorAll("[data-coin]").forEach((el) => el.addEventListener("click", () => {
      const mint = el.getAttribute("data-coin");
      if (!mint) return;
      state.mint = mint; state.view = "coin"; render();
    }));
    root.querySelectorAll("[data-audit]").forEach((el) => el.addEventListener("click", () => {
      const mint = el.getAttribute("data-audit");
      if (!mint) return;
      state.mint = mint; state.view = "audit"; render();
    }));
    const more = root.querySelector("[data-more]");
    if (more) more.addEventListener("click", loadMoreActivity);
    root.querySelectorAll("[data-picks]").forEach((el) => el.addEventListener("click", () => {
      state.picks = el.getAttribute("data-picks");
      state.picksTime = state.picks === "off" ? "" : new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
      render();
    }));
    root.querySelectorAll("[data-actmode]").forEach((el) => el.addEventListener("click", () => {
      state.ordersMode = el.getAttribute("data-actmode") === "orders";
      render();
    }));
    root.querySelectorAll("[data-pause]").forEach((el) => el.addEventListener("click", async () => {
      const name = el.getAttribute("data-pause");
      const paused = el.getAttribute("data-paused") === "1";
      await sendCommand(paused ? "resume" : "pause", { name });
    }));
    root.querySelectorAll("[data-sell]").forEach((el) => el.addEventListener("click", () => { state.sheet = "sell"; render(); }));
    root.querySelectorAll("[data-pct]").forEach((el) => el.addEventListener("click", (ev) => {
      ev.stopPropagation();
      state.sellPct = Number(el.getAttribute("data-pct"));
      render();
    }));
    root.querySelectorAll("[data-confirm-sell]").forEach((el) => el.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      await sendCommand("sell", { mint: state.mint, pct: state.sellPct, confirm: true });
      state.sheet = null;
      render();
    }));
    root.querySelectorAll("[data-mode]").forEach((el) => el.addEventListener("click", async () => {
      const mode = el.getAttribute("data-mode");
      if (mode === "LIVE") { state.sheet = "live"; render(); return; }
      await sendCommand("mode", { mode: "PAPER" });
    }));
    const liveGo = root.querySelector("[data-live-go]");
    if (liveGo) liveGo.addEventListener("click", async () => {
      const input = document.getElementById("live-confirm");
      const typed = input ? input.value : "";
      if (typed !== "LIVE") return;
      await sendCommand("mode", { mode: "LIVE", confirm: "LIVE" });
      state.sheet = null;
      render();
    });
    root.querySelectorAll("[data-setting]").forEach((el) => el.addEventListener("change", async () => {
      await sendCommand("settings", { key: el.getAttribute("data-setting"), value: el.value });
    }));
    root.querySelectorAll("[data-setting-range]").forEach((el) => el.addEventListener("change", async () => {
      await sendCommand("settings", { key: el.getAttribute("data-setting-range"), value: el.value });
    }));
    const invite = root.querySelector("[data-invite]");
    if (invite) invite.addEventListener("click", async () => {
      const url = links().SIGNUP_URL;
      try {
        if (navigator.share) await navigator.share({ url, title: "FOMO" });
        else { await navigator.clipboard.writeText(url); state.copied = true; render(); }
      } catch (e) {
        try { await navigator.clipboard.writeText(url); state.copied = true; render(); } catch (e2) {}
      }
    });
    root.querySelectorAll("[data-signout]").forEach((el) => el.addEventListener("click", async () => {
      if (client()) await client().auth.signOut();
      state.session = null;
      render();
    }));
    const magic = root.querySelector("[data-magic]");
    if (magic) magic.addEventListener("click", async () => {
      const email = (document.getElementById("email") || {}).value || "";
      const c = client();
      if (!c) { state.authMsg = "Sign-in is unavailable"; render(); return; }
      const redirect = location.origin + location.pathname;
      const { error } = await c.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: redirect } });
      state.authMsg = error ? error.message : "Check your email for the magic link.";
      render();
    });
    const fs = root.querySelector("[data-fullscreen]");
    if (fs) fs.addEventListener("click", () => openFull());
  }

  function openFull() {
    const src = frameSrc();
    const mint = ((state.data.orders || [])[0] || {}).mint;
    const wrap = document.createElement("div");
    wrap.className = "fullframe";
    wrap.innerHTML = `<div class="nav" style="padding:0 16px"><button class="icon-btn" data-close-full>✕</button><h1>Live</h1></div>
      <div class="stage"><img alt="" src="${src ? esc(src) : ""}"></div>
      ${mint ? `<a class="fomo-link" style="justify-content:center" href="${esc(coinHref(mint))}" target="_blank" rel="noopener">Open on FOMO</a>` : ""}`;
    document.body.appendChild(wrap);
    let scale = 1;
    const img = wrap.querySelector("img");
    wrap.querySelector("[data-close-full]").addEventListener("click", () => wrap.remove());
    wrap.querySelector(".stage").addEventListener("touchmove", (ev) => {
      if (ev.touches.length === 2) {
        ev.preventDefault();
        const dx = ev.touches[0].clientX - ev.touches[1].clientX;
        const dy = ev.touches[0].clientY - ev.touches[1].clientY;
        scale = Math.max(1, Math.min(4, Math.hypot(dx, dy) / 180));
        img.style.transform = "scale(" + scale + ")";
      }
    }, { passive: false });
  }

  async function boot() {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
    if (demo) {
      state.loading = false;
      render();
      return;
    }
    const c = client();
    if (!c) {
      state.authMsg = "Sign-in library did not load.";
      render();
      return;
    }
    const { data } = await c.auth.getSession();
    state.session = data.session || null;
    c.auth.onAuthStateChange((_e, session) => {
      state.session = session;
      if (session) loadAll();
      else render();
    });
    render();
    if (state.session) {
      await loadAll();
      c.channel("desk-live")
        .on("postgres_changes", { event: "*", schema: "public", table: "desk_state" }, () => loadAll())
        .on("postgres_changes", { event: "*", schema: "public", table: "desk_activity" }, () => loadAll())
        .on("postgres_changes", { event: "*", schema: "public", table: "desk_orders" }, () => loadAll())
        .subscribe();
    }
    pollTimer = setInterval(() => { if (state.session || demo) loadAll(); }, 15000);
    retryTimer = setInterval(() => {
      if (state.offline && state.retryIn > 1) { state.retryIn -= 1; }
    }, 1000);
  }

  boot();
})();
