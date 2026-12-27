// Factory planner: drop machines, splitters and mergers on a canvas and join them
// with belts. It works back from every Collector station to raw dust.
// Run `node planner.js` for the self-check.
(function () {
  // Belt hardware and the end of the line. Machines come from the recipes in data.js.
  const PARTS = {
    split2: { name: "2-way splitter", ins: 1, outs: 2 },
    split3: { name: "3-way splitter", ins: 1, outs: 3 },
    merge2: { name: "2-way merger", ins: 2, outs: 1 },
    merge3: { name: "3-way merger", ins: 3, outs: 1 },
    sink: { name: "Collector station", ins: 1, outs: 0 }
  };
  const ports = (kind, R) => PARTS[kind] || { ins: R[kind].inputs.length, outs: 1 };
  const perMachine = rec => rec.seconds > 0 ? rec.outKg * 60 / rec.seconds : null;
  const count = (flow, per) => per ? Math.ceil(flow / per - 1e-9) : null;

  // Pull model: each Collector asks for `want` kg/min and the request travels upstream.
  // A machine asks for its recipe inputs, a splitter for the sum of its exits, a merger
  // shares the request between the belts that can bring that material.
  // ponytail: no backpressure or throughput simulation; it reports what a layout needs,
  // not what a starved one would actually deliver. Add a flow solver if that's wanted.
  function plan(nodes, edges, R) {
    const byId = {}, inE = {}, outE = {}, deg = {}, order = [], supplies = {}, rate = {}, missing = {};
    nodes.forEach(n => { byId[n.id] = n; inE[n.id] = []; outE[n.id] = []; });
    const flow = edges.map((e, i) => { outE[e.a].push(i); inE[e.b].push(i); return {}; });
    nodes.forEach(n => { deg[n.id] = inE[n.id].length; });
    const queue = nodes.filter(n => !deg[n.id]).map(n => n.id);
    while (queue.length) {
      const id = queue.shift();
      order.push(id);
      outE[id].forEach(i => { if (!--deg[edges[i].b]) queue.push(edges[i].b); });
    }
    const looped = nodes.filter(n => !order.includes(n.id)).map(n => n.id);
    const carried = id => { const s = {}; inE[id].forEach(i => Object.assign(s, supplies[edges[i].a])); return s; };
    order.forEach(id => { const k = byId[id].kind; supplies[id] = R[k] ? { [k]: 1 } : carried(id); });
    const ask = (id, m, kg) => {
      const src = inE[id].filter(i => supplies[edges[i].a][m]);
      src.forEach(i => { flow[i][m] = (flow[i][m] || 0) + kg / src.length; });
      return src.length;
    };
    order.slice().reverse().forEach(id => {
      const n = byId[id], k = n.kind, out = {};
      outE[id].forEach(i => Object.keys(flow[i]).forEach(m => { out[m] = (out[m] || 0) + flow[i][m]; }));
      if (k === "sink") {
        const mats = Object.keys(carried(id));
        mats.forEach(m => ask(id, m, n.want / mats.length));
      } else if (R[k]) {
        rate[id] = out[k] || 0;
        R[k].inputs.forEach(inp => {
          if (!ask(id, inp[0], rate[id] * inp[1] / R[k].outKg)) (missing[id] = missing[id] || []).push(inp[0]);
        });
      } else Object.keys(out).forEach(m => ask(id, m, out[m]));
    });
    return { rate, flow, missing, looped };
  }

  // Starting layout for one product: its whole chain, with a splitter wherever one
  // machine's exit feeds two others. Rows alternate so long belts cross empty cells.
  // With `belt` given, raw dust that one belt can't carry comes from a packager bank per user instead.
  const POS = { dust: [0, 1], sand: [1, 0], stone: [2, 1], gravel: [3, 1], refined: [4, 1], glass: [3, 0], panels: [4, 0] };
  const NODEW = 184, COLW = 400, ROWH = 170, PAD = 36;
  function build(target, want, R, belt) {
    const used = [], users = {}, need = {};
    (function ask(id, kg) { need[id] = (need[id] || 0) + kg; R[id].inputs.forEach(i => ask(i[0], kg * i[1] / R[id].outKg)); })(target, want);
    (function walk(id) {
      if (used.includes(id)) return;
      used.push(id);
      R[id].inputs.forEach((inp, p) => { (users[inp[0]] = users[inp[0]] || []).push([id, p]); walk(inp[0]); });
    })(target);
    users[target] = (users[target] || []).concat([["sink", 0]]);
    const at = (id, dx) => ({ x: PAD + POS[id][0] * COLW + dx, y: PAD + POS[id][1] * ROWH });
    const row = id => POS[id === "sink" ? target : id][1];
    const nodes = used.map(id => Object.assign({ id, kind: id }, at(id, 0))), edges = [];
    nodes.push(Object.assign({ id: "sink", kind: "sink", want }, at(target, COLW)));
    used.forEach(id => {
      const u = users[id].sort((p, q) => row(p[0]) - row(q[0]));
      if (u.length === 1) return edges.push({ a: id, ap: 0, b: u[0][0], bp: u[0][1] });
      if (belt && !R[id].inputs.length && need[id] > belt + 1e-9) {
        // ponytail: raw sources only. An over-full machine exit would need its whole upstream doubled; the belt warning covers it.
        nodes.splice(nodes.findIndex(n => n.id === id), 1);
        return u.forEach((to, i) => {
          nodes.push({ id: id + "-" + i, kind: id, x: PAD + POS[id][0] * COLW, y: PAD + row(to[0]) * ROWH });
          edges.push({ a: id + "-" + i, ap: 0, b: to[0], bp: to[1] });
        });
      }
      // ponytail: today's recipes give at most 3 users per product, so split2/split3 is enough
      const s = "s-" + id;
      nodes.push(Object.assign({ id: s, kind: "split" + u.length }, at(id, NODEW + 44)));
      edges.push({ a: id, ap: 0, b: s, bp: 0 });
      u.forEach((to, i) => edges.push({ a: s, ap: i, b: to[0], bp: to[1] }));
    });
    // any port takes any material, so order each part's inputs top to bottom to keep belts from crossing
    const y = id => nodes.find(n => n.id === id).y;
    nodes.forEach(n => edges.filter(e => e.b === n.id).sort((p, q) => y(p.a) - y(q.a)).forEach((e, i) => { e.bp = i; }));
    return { nodes, edges };
  }

  if (typeof document === "undefined") {
    const assert = require("assert");
    global.window = {};
    require("./data.js");
    const R = {};
    window.MS_DATA.planner.recipes.forEach(r => { R[r.id] = r; });
    const run = (target, want) => { const g = build(target, want, R); return Object.assign(g, plan(g.nodes, g.edges, R)); };
    const s = run("stone", 100);
    assert.deepStrictEqual([s.rate.dust, s.rate.sand, s.rate.stone, s.nodes.length], [100, 50, 100, 5]);
    const p = run("panels", 100); // sand is shared by the press and the furnace
    assert.deepStrictEqual([p.rate.glass, p.rate.stone, p.rate.sand, p.rate.dust], [100, 100, 100, 150]); // furnace: 3 kg in, 2 kg out
    assert.deepStrictEqual(p.looped, []);
    // hand-built: one packager, split to two chambers, merged into one collector
    const nodes = [{ id: "d", kind: "dust" }, { id: "sp", kind: "split2" }, { id: "a", kind: "sand" }, { id: "b", kind: "sand" },
      { id: "m", kind: "merge2" }, { id: "k", kind: "sink", want: 100 }, { id: "x", kind: "stone" }];
    const edges = [{ a: "d", ap: 0, b: "sp", bp: 0 }, { a: "sp", ap: 0, b: "a", bp: 0 }, { a: "sp", ap: 1, b: "b", bp: 0 },
      { a: "a", ap: 0, b: "m", bp: 0 }, { a: "b", ap: 0, b: "m", bp: 1 }, { a: "m", ap: 0, b: "k", bp: 0 }];
    const h = plan(nodes, edges, R);
    assert.deepStrictEqual([h.rate.a, h.rate.b, h.rate.d, h.rate.x, h.flow[5].sand], [50, 50, 100, 0, 100]);
    assert.deepStrictEqual(h.missing.x, ["dust", "sand"]);
    assert.deepStrictEqual(plan(nodes, edges.concat([{ a: "m", ap: 0, b: "sp", bp: 0 }]), R).looped.sort(), ["a", "b", "k", "m", "sp"]);
    assert.strictEqual(count(60, perMachine({ outKg: 2, seconds: 4 })), 2); // exactly 2, not 3
    assert.strictEqual(count(480, perMachine(R.dust)), 3);
    // a full belt of each product: no belt over its limit, and the machine banks it takes
    const full = t => {
      const g = build(t, 480, R, 480), L = plan(g.nodes, g.edges, R), n = {};
      assert.deepStrictEqual([L.missing, L.looped], [{}, []]);
      assert(Math.max(...L.flow.map(f => Object.values(f).reduce((a, b) => a + b, 0))) <= 480, t + " overloads a belt");
      g.nodes.forEach(x => { if (R[x.kind]) n[x.kind] = (n[x.kind] || 0) + count(L.rate[x.id], perMachine(R[x.kind])); });
      return n;
    };
    assert.deepStrictEqual(full("sand"), { sand: 20, dust: 3 });
    assert.deepStrictEqual(full("stone"), { stone: 24, sand: 10, dust: 3 });
    assert.deepStrictEqual(full("refined"), { refined: 32, gravel: 24, stone: 24, sand: 10, dust: 3 });
    assert.deepStrictEqual(full("glass"), { glass: 40, sand: 20, stone: 24, dust: 5 }); // 720 dust: a bank for the chambers, one for the presses
    assert.deepStrictEqual(full("panels"), { panels: 60, glass: 40, sand: 20, stone: 24, dust: 5 });
    console.log("planner self-check passed");
    return;
  }

  const D = window.MS_DATA, KEY = "msfn-planner-v1", DEF = {};
  D.planner.recipes.forEach(r => { DEF[r.id] = r; });
  const $ = id => document.getElementById(id);
  const TAG = { data: "Game data", community: "Community", assumed: "Assumed", yours: "Your value" };
  const grid = $("plGrid"), canvas = $("plCanvas");
  const pos = (v, fallback) => { v = parseFloat(v); return v > 0 ? v : fallback; };
  const fmt = n => (Math.round(n * 10) / 10).toLocaleString("en-US");
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const find = id => state.nodes.find(n => n.id === id);
  const label = n => PARTS[n.kind] ? PARTS[n.kind].name : DEF[n.kind].machine + " (" + DEF[n.kind].out.toLowerCase() + ")";
  let sel = {}, last = null, past = [], future = [], burst = null, state = load();

  function load() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
    const st = {
      target: DEF[s.target] && s.target !== "dust" ? s.target : "stone",
      rate: pos(s.rate, 100),
      belt: pos(s.belt, D.planner.beltKgPerMin),
      diff: D.difficulty[s.diff] ? s.diff : 0,
      ov: s.ov && typeof s.ov === "object" ? s.ov : {},
      seq: s.seq > 0 ? s.seq : 1,
      custom: !!s.custom,
      zoom: s.zoom >= 0.3 && s.zoom <= 2 ? s.zoom : 1
    };
    // saved layouts are untrusted input: keep only parts and belts that still make sense
    const kinds = {};
    st.nodes = Array.isArray(s.nodes) ? s.nodes.filter(n => n && /^[\w-]+$/.test(n.id) && !kinds[n.id] && (DEF[n.kind] || PARTS[n.kind]) &&
      isFinite(n.x) && isFinite(n.y) && (kinds[n.id] = n.kind)) : [];
    st.nodes.forEach(n => { if (n.kind === "sink") n.want = Math.max(0, parseFloat(n.want) || 0); });
    const taken = {};
    st.edges = (Array.isArray(s.edges) ? s.edges : []).filter(e => {
      if (!e || !kinds[e.a] || !kinds[e.b] || e.a === e.b) return false;
      const ok = Number.isInteger(e.ap) && Number.isInteger(e.bp) && e.ap >= 0 && e.bp >= 0 &&
        e.ap < ports(kinds[e.a], DEF).outs && e.bp < ports(kinds[e.b], DEF).ins && !taken["o" + e.a + e.ap] && !taken["i" + e.b + e.bp];
      return ok && (taken["o" + e.a + e.ap] = taken["i" + e.b + e.bp] = true);
    });
    if (!st.nodes.length) Object.assign(st, build(st.target, st.rate, DEF, st.belt), { custom: false });
    return st;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  // defaults with the player's own numbers laid over them
  function effective() {
    const out = {};
    D.planner.recipes.forEach(d => {
      const o = state.ov[d.id] || {};
      let edited = pos(o.outKg, d.outKg) !== d.outKg;
      const inputs = d.inputs.map(i => { const v = pos(o["in:" + i[0]], i[1]); if (v !== i[1]) edited = true; return [i[0], v]; });
      out[d.id] = { machine: d.machine, out: d.out, outKg: pos(o.outKg, d.outKg), seconds: pos(o.seconds, d.seconds),
        price: pos(o.price, d.price), kw: pos(o.kw, d.kw), inputs, src: edited ? "yours" : d.src };
    });
    return out;
  }

  // ---- drawing ----
  function mount() {
    grid.innerHTML = '<svg id="plEdges" aria-hidden="true"></svg>' + state.nodes.map(n => {
      const P = ports(n.kind, DEF), part = PARTS[n.kind];
      const dots = (dir, c) => Array.from({ length: c }, (_, p) =>
        `<span class="pl-port p-${dir}" data-n="${n.id}" data-p="${p}" style="top:${(p + 1) * 100 / (c + 1)}%"></span>`).join("");
      return `<div class="pl-node pl-${part ? n.kind.replace(/\d/, "") : "mach"}" data-id="${n.id}" style="left:${n.x}px;top:${n.y}px">` +
        `<div class="pl-head"><b>${esc(part ? part.name : DEF[n.kind].machine)}</b><span class="pl-x"></span></div>` +
        (n.kind === "sink" ? `<label class="pl-want">wants <input class="pl-in" type="number" min="0" step="10" value="${n.want}" data-want="${n.id}"> kg/min</label>` : "") +
        `<div class="pl-body"></div>${dots("in", P.ins)}${dots("out", P.outs)}</div>`;
    }).join("");
    size(); paint();
  }
  // room the layout needs, unzoomed, with a margin to drag into
  const extent = () => [Math.max(0, ...state.nodes.map(n => n.x + NODEW)) + 60, Math.max(0, ...state.nodes.map(n => n.y)) + 200];
  function size() {
    const z = state.zoom, need = extent();
    grid.style.transform = `scale(${z})`;
    const w = Math.max(canvas.clientWidth / z, need[0]), h = Math.max(canvas.clientHeight / z, need[1]);
    grid.style.width = w + "px"; grid.style.height = h + "px";
    // a transform doesn't change layout size, so a wrapper carries the zoomed size for the scrollbars
    grid.parentNode.style.width = w * z + "px"; grid.parentNode.style.height = h * z + "px";
    $("plZoom").textContent = Math.round(z * 100) + "%";
  }
  const chip = (m, kg, io) => `<div class="pl-chip" style="--c:var(--m-${m})">${io ? `<i>${io}</i>` : ""}${esc(DEF[m].out)}<b>${fmt(kg)}</b></div>`;

  function paint() {
    const R = effective(), res = last = plan(state.nodes, state.edges, R), n = {};
    const totals = state.edges.map((e, i) => Object.values(res.flow[i]).reduce((a, b) => a + b, 0));
    state.nodes.forEach(node => {
      const el = grid.querySelector(`.pl-node[data-id="${node.id}"]`), k = node.kind, body = el.querySelector(".pl-body");
      el.classList.toggle("sel", sel.node === node.id);
      if (R[k]) {
        const r = res.rate[node.id] || 0;
        n[node.id] = r ? count(r, perMachine(R[k])) : 0; // nothing asked of it: zero machines, even with no cycle time
        el.querySelector(".pl-x").textContent = "×" + (n[node.id] == null ? "?" : n[node.id]);
        body.innerHTML = R[k].inputs.map(i => chip(i[0], r * i[1] / R[k].outKg, "in")).join("") + chip(k, r, "out");
      } else {
        const got = {};
        state.edges.forEach((e, i) => { if (e.b === node.id) Object.keys(res.flow[i]).forEach(m => { got[m] = (got[m] || 0) + res.flow[i][m]; }); });
        body.innerHTML = Object.keys(got).map(m => chip(m, got[m])).join("") || '<div class="pl-idle">no flow</div>';
      }
    });
    drawEdges();

    const mach = state.nodes.filter(x => R[x.kind] && x.kind !== "dust"), packs = state.nodes.filter(x => x.kind === "dust");
    const tally = list => {
      const known = list.filter(x => n[x.id] != null);
      return !known.length ? (list.length ? "?" : "0") : known.reduce((a, x) => a + n[x.id], 0) + (known.length < list.length ? " + ?" : "");
    };
    const sum = (field, mult) => {
      const known = mach.filter(x => n[x.id] != null && R[x.kind][field] != null);
      return !known.length ? "—" : fmt(known.reduce((a, x) => a + n[x.id] * R[x.kind][field] * mult, 0)) + (known.length < mach.length ? " + ?" : "");
    };
    const belts = kg => Math.ceil(kg / state.belt - 1e-9), busiest = Math.max(0, ...totals), diff = D.difficulty[state.diff];
    const cell = (k, v) => `<div><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div></div>`;
    $("plTotals").innerHTML =
      cell("Dust needed", fmt(packs.reduce((a, x) => a + (res.rate[x.id] || 0), 0)) + " kg/min") +
      cell("Packagers", tally(packs)) + cell("Machines", tally(mach)) +
      cell("Busiest belt", fmt(busiest) + " kg/min") +
      cell("Power", sum("kw", 1) + " kW") +
      cell("Cost, " + diff.name + " ×" + diff.multiplier, "$" + sum("price", diff.multiplier));

    const checks = [], seen = {};
    if (!state.nodes.some(x => x.kind === "sink")) checks.push("Add a Collector station and set how much it should receive.");
    if (res.looped.length) checks.push("A belt loops back on itself. Loops can't be planned, so those parts are left out.");
    state.nodes.forEach(x => {
      if (res.looped.includes(x.id)) return;
      if (x.kind === "sink") {
        if (!state.edges.some(e => e.b === x.id)) checks.push("Collector station: nothing is connected to it.");
      } else if (R[x.kind]) {
        if (!res.rate[x.id]) return checks.push(label(x) + " isn't feeding a Collector station, so nothing is asked of it.");
        (res.missing[x.id] || []).forEach(m => checks.push(label(x) + " has no belt bringing " + DEF[m].out.toLowerCase() + "."));
        if (n[x.id] == null && !seen[x.kind]) checks.push(label(x) + ": enter its cycle time below to get a machine count.");
        seen[x.kind] = 1;
      }
    });
    state.edges.forEach((e, i) => {
      if (belts(totals[i]) > 1) checks.push(label(find(e.a)) + " to " + label(find(e.b)) + " carries " + fmt(totals[i]) +
        " kg/min: that needs " + belts(totals[i]) + " belts. Split it.");
    });
    const guessed = Object.keys(seen).filter(k => R[k].src === "assumed").length;
    if (guessed) checks.push(guessed + " machine type(s) use an assumed 1:1 yield. Check them against the machine's panel in game.");
    $("plChecks").innerHTML = checks.length ? checks.map(c => "<li>" + esc(c) + "</li>").join("") : "<li>No warnings. The plan balances.</li>";
    $("plDelete").disabled = sel.node == null && sel.edge == null;
    $("plUndo").disabled = !past.length; $("plRedo").disabled = !future.length;

    D.planner.recipes.forEach(d => {
      const row = document.querySelector(`#plTable tr[data-row="${d.id}"]`), per = perMachine(R[d.id]);
      row.querySelector("[data-per]").textContent = per ? fmt(per) + " kg/min" : "—";
      row.querySelector("[data-src]").innerHTML = `<i class="tag ${R[d.id].src}">${TAG[R[d.id].src]}</i>`;
    });
  }

  function portXY(id, dir, p) {
    const r = grid.querySelector(`.pl-port.p-${dir}[data-n="${id}"][data-p="${p}"]`).getBoundingClientRect(), g = grid.getBoundingClientRect();
    return [(r.left + r.width / 2 - g.left) / state.zoom, (r.top + r.height / 2 - g.top) / state.zoom]; // screen px back to layout px
  }
  function curve(a, b) {
    const k = Math.max(Math.abs(b[0] - a[0]) / 2, 36);
    return `M${a[0]} ${a[1]} C${a[0] + k} ${a[1]} ${b[0] - k} ${b[1]} ${b[0]} ${b[1]}`;
  }
  function drawEdges() {
    $("plEdges").innerHTML = state.edges.map((e, i) => {
      const a = portXY(e.a, "out", e.ap), b = portXY(e.b, "in", e.bp), mats = Object.keys(last.flow[i]);
      const total = mats.reduce((s, m) => s + last.flow[i][m], 0), d = curve(a, b);
      return `<path class="pl-hit" data-e="${i}" d="${d}"/>` +
        `<path class="pl-line${sel.edge === i ? " sel" : ""}${total > state.belt + 1e-9 ? " over" : ""}" d="${d}" stroke="${mats.length === 1 ? "var(--m-" + mats[0] + ")" : "var(--muted)"}"/>` +
        (total && b[0] - a[0] > 70 ? `<text x="${(a[0] + b[0]) / 2}" y="${(a[1] + b[1]) / 2 - 7}">${fmt(total)}</text>` : "");
    }).join("") + '<path id="plTemp" class="pl-line"/>';
  }

  // ---- undo ----
  const snap = () => JSON.stringify({ nodes: state.nodes, edges: state.edges, custom: state.custom, seq: state.seq }); // layout only: Product and Rate just say what Build chain makes
  // Call before changing the layout. A run of edits with the same key (typing in one box) is one step.
  function checkpoint(key, before) {
    if (key && key === burst) return;
    burst = key || null;
    past.push(before || snap());
    future = [];
    if (past.length > 100) past.shift();
  }
  function step(from, to) {
    if (!from.length) return;
    to.push(snap());
    burst = null;
    Object.assign(state, JSON.parse(from.pop()));
    sel = {};
    save(); mount();
  }

  // ---- zoom ----
  function zoomTo(z, cx, cy) { // keeps the point (cx, cy) of the view still; the middle by default
    z = Math.min(2, Math.max(0.3, z));
    if (cx == null) { cx = canvas.clientWidth / 2; cy = canvas.clientHeight / 2; }
    const k = z / state.zoom, left = (canvas.scrollLeft + cx) * k - cx, top = (canvas.scrollTop + cy) * k - cy;
    state.zoom = z;
    save(); size();
    canvas.scrollLeft = left; canvas.scrollTop = top;
  }
  function fit() {
    const need = extent();
    zoomTo(Math.min(1, canvas.clientWidth / need[0], canvas.clientHeight / need[1]) * 0.98);
    canvas.scrollLeft = canvas.scrollTop = 0;
  }

  // ---- editing ----
  function changed(remount) { state.custom = true; save(); remount ? mount() : paint(); }
  function add(kind, x, y) {
    if (!DEF[kind] && !PARTS[kind]) return;
    const n = { id: "n" + state.seq++, kind, x: Math.max(0, Math.round(x)), y: Math.max(0, Math.round(y)) };
    if (kind === "sink") n.want = 100;
    checkpoint();
    state.nodes.push(n);
    sel = { node: n.id };
    changed(true);
  }
  function removeSelected() {
    if (sel.node == null && sel.edge == null) return;
    checkpoint();
    if (sel.node != null) {
      state.nodes = state.nodes.filter(n => n.id !== sel.node);
      state.edges = state.edges.filter(e => e.a !== sel.node && e.b !== sel.node);
    } else state.edges.splice(sel.edge, 1);
    sel = {};
    changed(true);
  }
  function rebuild() {
    Object.assign(state, build(state.target, state.rate, DEF, state.belt), { custom: false });
    sel = {};
    save(); mount();
  }
  function drag(move, done) {
    const up = ev => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); done(ev); };
    addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  }

  grid.addEventListener("pointerdown", e => {
    const port = e.target.closest(".pl-port"), node = e.target.closest(".pl-node"), hit = e.target.closest(".pl-hit");
    if (port) { // lay a belt: drag from one port to a port on the other side of another part
      e.preventDefault();
      const from = { n: port.dataset.n, p: +port.dataset.p, out: port.classList.contains("p-out") };
      const a = portXY(from.n, from.out ? "out" : "in", from.p);
      return drag(ev => {
        const g = grid.getBoundingClientRect(), b = [(ev.clientX - g.left) / state.zoom, (ev.clientY - g.top) / state.zoom];
        $("plTemp").setAttribute("d", from.out ? curve(a, b) : curve(b, a));
      }, ev => {
        const under = document.elementFromPoint(ev.clientX, ev.clientY), to = under && under.closest(".pl-port");
        if (!to || to.classList.contains("p-out") === from.out || to.dataset.n === from.n) return paint();
        const t = { n: to.dataset.n, p: +to.dataset.p }, o = from.out ? from : t, i = from.out ? t : from;
        checkpoint();
        // a port holds one belt: a new belt replaces whatever was on either end
        state.edges = state.edges.filter(x => !(x.a === o.n && x.ap === o.p) && !(x.b === i.n && x.bp === i.p));
        state.edges.push({ a: o.n, ap: o.p, b: i.n, bp: i.p });
        sel = {};
        changed(false);
      });
    }
    sel = hit ? { edge: +hit.dataset.e } : node ? { node: node.dataset.id } : {};
    paint();
    if (!node || e.target.closest("input")) return;
    e.preventDefault();
    const n = find(node.dataset.id), z = state.zoom, dx = e.clientX / z - n.x, dy = e.clientY / z - n.y, before = snap();
    drag(ev => {
      n.x = Math.max(0, Math.round((ev.clientX / z - dx) / 4) * 4); n.y = Math.max(0, Math.round((ev.clientY / z - dy) / 4) * 4);
      node.style.left = n.x + "px"; node.style.top = n.y + "px";
      drawEdges();
    }, () => { if (snap() !== before) checkpoint(null, before); size(); save(); paint(); });
  });
  grid.addEventListener("input", e => {
    if (!e.target.dataset.want) return;
    checkpoint("want:" + e.target.dataset.want);
    find(e.target.dataset.want).want = Math.max(0, parseFloat(e.target.value) || 0);
    changed(false);
  });
  document.addEventListener("keydown", e => {
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return; // boxes keep their own undo and delete
    const cmd = e.ctrlKey || e.metaKey, key = e.key.toLowerCase();
    if (cmd && key === "z") { e.preventDefault(); e.shiftKey ? step(future, past) : step(past, future); }
    else if (cmd && key === "y") { e.preventDefault(); step(future, past); }
    else if ((key === "delete" || key === "backspace") && (sel.node != null || sel.edge != null)) { e.preventDefault(); removeSelected(); }
  });

  // parts tray: click to add in the middle of the view, or drag onto the canvas
  const dup = {};
  D.planner.recipes.forEach(r => { dup[r.machine] = (dup[r.machine] || 0) + 1; });
  $("plTray").innerHTML = D.planner.recipes.map(r =>
    `<button type="button" draggable="true" data-kind="${r.id}" style="--c:var(--m-${r.id})">${esc(r.machine + (dup[r.machine] > 1 ? ": " + r.out.toLowerCase() : ""))}</button>`).join("") +
    Object.keys(PARTS).map(k => `<button type="button" draggable="true" data-kind="${k}">${esc(PARTS[k].name)}</button>`).join("");
  $("plTray").addEventListener("click", e => {
    const k = e.target.dataset.kind, nudge = (state.seq % 6) * 18; // nudge so parts added in a row don't stack exactly
    if (k) add(k, (canvas.scrollLeft + canvas.clientWidth / 2) / state.zoom - NODEW / 2 + nudge, (canvas.scrollTop + canvas.clientHeight / 2) / state.zoom - 50 + nudge);
  });
  $("plTray").addEventListener("dragstart", e => { if (e.target.dataset.kind) e.dataTransfer.setData("text/plain", e.target.dataset.kind); });
  canvas.addEventListener("dragover", e => e.preventDefault());
  canvas.addEventListener("drop", e => {
    e.preventDefault();
    const g = grid.getBoundingClientRect();
    add(e.dataTransfer.getData("text/plain"), (e.clientX - g.left) / state.zoom - NODEW / 2, (e.clientY - g.top) / state.zoom - 24);
  });

  // ---- settings and assumptions ----
  function field(id, f, def, text) {
    const v = (state.ov[id] || {})[f];
    return `<input class="pl-in" type="number" min="0" step="any" data-r="${id}" data-f="${f}" value="${v != null ? v : def != null ? def : ""}" placeholder="?" aria-label="${esc(text)}">`;
  }
  function controls() {
    $("plTarget").innerHTML = D.planner.recipes.filter(r => r.id !== "dust").map(r => `<option value="${r.id}">${esc(r.out)}</option>`).join("");
    $("plDiff").innerHTML = D.difficulty.map((d, i) => `<option value="${i}">${esc(d.name)} ×${d.multiplier}</option>`).join("");
    $("plTarget").value = state.target; $("plRate").value = state.rate; $("plBelt").value = state.belt; $("plDiff").value = state.diff;
    $("plTable").innerHTML = "<tr><th>Machine</th><th>Per cycle, kg</th><th>Cycle, s</th><th>Per machine</th><th>Price, $</th><th>kW</th><th>Source</th></tr>" +
      D.planner.recipes.map(d => {
        const ins = d.inputs.map(i => field(d.id, "in:" + i[0], i[1], d.machine + ": kg of " + i[0] + " per cycle") + " " + i[0]).join(" + ");
        return `<tr data-row="${d.id}"><td><b>${esc(d.machine)}</b></td><td class="num">${ins ? ins + " → " : ""}` +
          field(d.id, "outKg", d.outKg, d.machine + ": kg of " + d.id + " per cycle") + " " + d.id + "</td><td>" +
          field(d.id, "seconds", d.seconds, d.machine + " (" + d.id + "): seconds per cycle") + '</td><td class="num" data-per></td><td>' +
          field(d.id, "price", d.price, d.machine + ": Relaxed price") + "</td><td>" + field(d.id, "kw", d.kw, d.machine + ": power in kW") + "</td><td data-src></td></tr>";
      }).join("");
  }
  const retarget = () => { if (state.custom) save(); else rebuild(); };

  controls(); mount();
  $("plTarget").addEventListener("change", e => { if (!state.custom) checkpoint(); state.target = e.target.value; retarget(); });
  $("plRate").addEventListener("input", e => { if (!state.custom) checkpoint("rate"); state.rate = pos(e.target.value, 100); retarget(); });
  $("plBuild").addEventListener("click", () => { checkpoint(); rebuild(); }); // no confirm: Undo brings the old layout back
  $("plPreset").addEventListener("click", () => { // the selected product at one full belt out; changing Product keeps it at a full belt
    checkpoint();
    state.rate = state.belt; $("plRate").value = state.rate;
    rebuild(); fit();
  });
  $("plDelete").addEventListener("click", removeSelected);
  $("plUndo").addEventListener("click", () => step(past, future));
  $("plRedo").addEventListener("click", () => step(future, past));
  $("plZoomIn").addEventListener("click", () => zoomTo(state.zoom * 1.2));
  $("plZoomOut").addEventListener("click", () => zoomTo(state.zoom / 1.2));
  $("plZoom").addEventListener("click", () => zoomTo(1));
  $("plFit").addEventListener("click", fit);
  canvas.addEventListener("wheel", e => { // Ctrl+scroll, which is also what a trackpad pinch sends
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    zoomTo(state.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  $("plDiff").addEventListener("change", e => { state.diff = +e.target.value; save(); paint(); });
  $("plBelt").addEventListener("input", e => { state.belt = pos(e.target.value, D.planner.beltKgPerMin); save(); paint(); });
  $("plTable").addEventListener("input", e => {
    const d = e.target.dataset, v = pos(e.target.value, null);
    if (!d.r) return;
    const o = state.ov[d.r] = state.ov[d.r] || {};
    if (v == null) delete o[d.f]; else o[d.f] = v;
    save(); paint();
  });
  $("plReset").addEventListener("click", () => {
    if (!confirm("Clear your layout and every number you entered?")) return;
    try { localStorage.removeItem(KEY); } catch (e) {}
    state = load(); sel = {}; past = []; future = []; burst = null; controls(); mount();
  });
  addEventListener("resize", () => { size(); drawEdges(); });
})();
