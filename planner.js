// Factory planner: works back from a target product to raw dust.
// Run `node planner.js` for the solver's self-check.
(function () {
  // Demand per product and flow per link, in kg/min, for `rate` of `target`.
  // Linear, so shared inputs (sand feeds both press and furnace) just add up.
  function solve(recipes, target, rate) {
    var demand = {}, links = {};
    (function need(id, r) {
      var rec = recipes[id];
      demand[id] = (demand[id] || 0) + r;
      rec.inputs.forEach(function (inp) {
        var f = r * inp[1] / rec.outKg, k = inp[0] + ">" + id;
        links[k] = (links[k] || 0) + f;
        need(inp[0], f);
      });
    })(target, rate);
    return { demand: demand, links: links };
  }
  function perMachine(rec) { return rec.seconds > 0 ? rec.outKg * 60 / rec.seconds : null; }
  function count(flow, per) { return per ? Math.ceil(flow / per - 1e-9) : null; }

  if (typeof document === "undefined") {
    var assert = require("assert");
    global.window = {};
    require("./data.js");
    var R = {};
    window.MS_DATA.planner.recipes.forEach(function (r) { R[r.id] = r; });
    var s = solve(R, "stone", 100);
    assert.deepStrictEqual([s.demand.dust, s.demand.sand, s.links["dust>stone"]], [100, 50, 50]);
    var p = solve(R, "panels", 100); // sand is shared by the press and the furnace
    assert.deepStrictEqual([p.demand.glass, p.demand.stone, p.demand.sand, p.demand.dust], [100, 50, 75, 100]);
    assert.strictEqual(count(100, perMachine(R.dust)), 1);
    assert.strictEqual(count(480, perMachine(R.dust)), 3);
    assert.strictEqual(count(60, perMachine({ outKg: 2, seconds: 4 })), 2); // exactly 2, not 3
    assert.strictEqual(perMachine(R.sand), null);
    console.log("planner self-check passed");
    return;
  }

  var D = window.MS_DATA, KEY = "msfn-planner-v1";
  var $ = function (id) { return document.getElementById(id); };
  // column, row of each stage on the canvas; rows alternate so long links pass through empty cells
  var POS = { dust: [0, 1], sand: [1, 0], stone: [2, 1], gravel: [3, 1], refined: [4, 1], glass: [3, 0], panels: [4, 0] };
  var TAG = { data: "Game data", assumed: "Assumed", yours: "Your value" };
  var DEF = {};
  D.planner.recipes.forEach(function (r) { DEF[r.id] = r; });
  var state = load();

  function pos(v, fallback) { v = parseFloat(v); return v > 0 ? v : fallback; }
  function fmt(n) { return (Math.round(n * 10) / 10).toLocaleString("en-US"); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function load() {
    var s = {};
    try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
    return {
      target: DEF[s.target] && s.target !== "dust" ? s.target : "stone",
      rate: pos(s.rate, 100),
      belt: pos(s.belt, D.planner.beltKgPerMin),
      diff: D.difficulty[s.diff] ? s.diff : 0,
      ov: s.ov && typeof s.ov === "object" ? s.ov : {}
    };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  // defaults with the player's own numbers laid over them
  function effective() {
    var out = {};
    D.planner.recipes.forEach(function (d) {
      var o = state.ov[d.id] || {}, edited = pos(o.outKg, d.outKg) !== d.outKg;
      var inputs = d.inputs.map(function (i) {
        var v = pos(o["in:" + i[0]], i[1]);
        if (v !== i[1]) edited = true;
        return [i[0], v];
      });
      out[d.id] = { machine: d.machine, out: d.out, outKg: pos(o.outKg, d.outKg), seconds: pos(o.seconds, d.seconds),
        price: pos(o.price, null), kw: pos(o.kw, null), inputs: inputs, src: edited ? "yours" : d.src };
    });
    return out;
  }

  function chip(id, flow) {
    return '<span class="pl-chip" style="--c:var(--m-' + id + ')">' + esc(DEF[id].out) + " <b>" + fmt(flow) + "</b></span>";
  }

  function render() {
    var R = effective(), res = solve(R, state.target, state.rate), t = state.target;
    var ids = Object.keys(res.demand), n = {};
    ids.forEach(function (id) { n[id] = count(res.demand[id], perMachine(R[id])); });

    $("plGrid").innerHTML = '<svg id="plEdges" aria-hidden="true"></svg>' + ids.map(function (id) {
      var ins = R[id].inputs.map(function (i) { return chip(i[0], res.links[i[0] + ">" + id]); }).join("");
      return '<div class="pl-node" data-id="' + id + '" style="grid-column:' + (POS[id][0] + 1) + ";grid-row:" + (POS[id][1] + 1) + '">' +
        '<div class="pl-head"><b>' + esc(R[id].machine) + '</b><span class="pl-x">×' + (n[id] == null ? "?" : n[id]) + "</span></div>" +
        (ins ? '<div class="pl-io"><i>in</i>' + ins + "</div>" : "") +
        '<div class="pl-io"><i>out</i>' + chip(id, res.demand[id]) + "</div></div>";
    }).join("") +
      '<div class="pl-node pl-end" data-id="ship" style="grid-column:' + (POS[t][0] + 2) + ";grid-row:" + (POS[t][1] + 1) + '">' +
      '<div class="pl-head"><b>Collector station</b></div><div class="pl-io"><i>in</i>' + chip(t, state.rate) + "</div></div>";

    var links = Object.keys(res.links).map(function (k) { var p = k.split(">"); return { a: p[0], b: p[1], f: res.links[k] }; });
    links.push({ a: t, b: "ship", f: state.rate });
    drawEdges(links);

    // totals
    var made = ids.filter(function (id) { return id !== "dust"; });
    function sum(field, mult) {
      var total = 0, known = 0;
      made.forEach(function (id) { if (n[id] != null && R[id][field] != null) { total += n[id] * R[id][field] * mult; known++; } });
      return !known ? "—" : fmt(total) + (known < made.length ? " + ?" : "");
    }
    var counted = made.filter(function (id) { return n[id] != null; });
    var machines = !counted.length ? "?" : counted.reduce(function (a, id) { return a + n[id]; }, 0) + (counted.length < made.length ? " + ?" : "");
    var busiest = links.reduce(function (a, l) { return l.f > a.f ? l : a; });
    var diff = D.difficulty[state.diff];
    function cell(k, v) { return '<div><div class="k">' + esc(k) + '</div><div class="v">' + esc(v) + "</div></div>"; }
    $("plTotals").innerHTML =
      cell("Dust needed", fmt(res.demand.dust) + " kg/min") +
      cell("Packagers", n.dust == null ? "?" : String(n.dust)) +
      cell("Machines", machines) +
      cell("Busiest link", fmt(busiest.f) + " kg/min, " + Math.ceil(busiest.f / state.belt - 1e-9) + " belt(s)") +
      cell("Power", sum("kw", 1) + " kW") +
      cell("Cost, " + diff.name + " ×" + diff.multiplier, "$" + sum("price", diff.multiplier));

    // checks
    var checks = [];
    made.forEach(function (id) {
      if (n[id] == null) checks.push(R[id].machine + " (" + R[id].out.toLowerCase() + "): enter its cycle time below to get a machine count.");
    });
    links.forEach(function (l) {
      var b = Math.ceil(l.f / state.belt - 1e-9);
      if (b > 1) checks.push(DEF[l.a].out + " to " + (l.b === "ship" ? "the Collector station" : R[l.b].machine) + " is " + fmt(l.f) + " kg/min: split it over " + b + " belts.");
    });
    var guessed = made.filter(function (id) { return R[id].src === "assumed"; }).length;
    if (guessed) checks.push(guessed + " stage(s) use an assumed 1:1 yield. Check them against the machine's panel in game.");
    $("plChecks").innerHTML = checks.length ? checks.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") : "<li>No warnings. The plan balances.</li>";

    // per-machine rate and source tag in the assumptions table
    D.planner.recipes.forEach(function (d) {
      var row = document.querySelector('#plTable tr[data-row="' + d.id + '"]'), per = perMachine(R[d.id]);
      row.querySelector("[data-per]").textContent = per ? fmt(per) + " kg/min" : "—";
      row.querySelector("[data-src]").innerHTML = '<i class="tag ' + R[d.id].src + '">' + TAG[R[d.id].src] + "</i>";
    });
  }

  function drawEdges(links) {
    var box = $("plGrid"), el = {}, outs = {}, ins = {};
    Array.prototype.forEach.call(box.querySelectorAll(".pl-node"), function (node) { el[node.dataset.id] = node; });
    links.forEach(function (l) { (outs[l.a] = outs[l.a] || []).push(l); (ins[l.b] = ins[l.b] || []).push(l); });
    // order the ports top to bottom by where the other end sits, so links don't cross at the node
    function top(id) { return el[id].offsetTop; }
    Object.keys(outs).forEach(function (k) { outs[k].sort(function (p, q) { return top(p.b) - top(q.b); }); });
    Object.keys(ins).forEach(function (k) { ins[k].sort(function (p, q) { return top(p.a) - top(q.a); }); });
    $("plEdges").innerHTML = links.map(function (l) {
      var A = el[l.a], B = el[l.b];
      var x1 = A.offsetLeft + A.offsetWidth, y1 = A.offsetTop + A.offsetHeight * (outs[l.a].indexOf(l) + 1) / (outs[l.a].length + 1);
      var x2 = B.offsetLeft, y2 = B.offsetTop + B.offsetHeight * (ins[l.b].indexOf(l) + 1) / (ins[l.b].length + 1), mx = (x1 + x2) / 2;
      return '<path d="M' + x1 + " " + y1 + " C" + mx + " " + y1 + " " + mx + " " + y2 + " " + x2 + " " + y2 + '" stroke="var(--m-' + l.a + ')"/>' +
        '<text x="' + mx + '" y="' + ((y1 + y2) / 2 - 7) + '">' + fmt(l.f) + "</text>";
    }).join("");
  }

  function field(id, f, def, label) {
    var v = (state.ov[id] || {})[f];
    return '<input class="pl-in" type="number" min="0" step="any" data-r="' + id + '" data-f="' + f + '" value="' +
      (v != null ? v : def != null ? def : "") + '" placeholder="?" aria-label="' + esc(label) + '">';
  }
  function controls() {
    $("plTarget").innerHTML = D.planner.recipes.filter(function (r) { return r.id !== "dust"; }).map(function (r) {
      return '<option value="' + r.id + '">' + esc(r.out) + "</option>";
    }).join("");
    $("plDiff").innerHTML = D.difficulty.map(function (d, i) { return '<option value="' + i + '">' + esc(d.name) + " ×" + d.multiplier + "</option>"; }).join("");
    $("plTarget").value = state.target; $("plRate").value = state.rate; $("plBelt").value = state.belt; $("plDiff").value = state.diff;
    $("plTable").innerHTML = "<tr><th>Machine</th><th>Per cycle, kg</th><th>Cycle, s</th><th>Per machine</th><th>Price, $</th><th>kW</th><th>Source</th></tr>" +
      D.planner.recipes.map(function (d) {
        var ins = d.inputs.map(function (i) { return field(d.id, "in:" + i[0], i[1], d.machine + ": kg of " + i[0] + " per cycle") + " " + i[0]; }).join(" + ");
        return '<tr data-row="' + d.id + '"><td><b>' + esc(d.machine) + '</b></td><td class="num">' + (ins ? ins + " → " : "") +
          field(d.id, "outKg", d.outKg, d.machine + ": kg of " + d.id + " per cycle") + " " + d.id + "</td><td>" +
          field(d.id, "seconds", d.seconds, d.machine + " (" + d.id + "): seconds per cycle") + '</td><td class="num" data-per></td><td>' +
          field(d.id, "price", null, d.machine + ": Relaxed price") + "</td><td>" + field(d.id, "kw", null, d.machine + ": power in kW") + "</td><td data-src></td></tr>";
      }).join("");
  }

  controls(); render();
  $("plTarget").addEventListener("change", function () { state.target = this.value; save(); render(); });
  $("plDiff").addEventListener("change", function () { state.diff = +this.value; save(); render(); });
  $("plRate").addEventListener("input", function () { state.rate = pos(this.value, 100); save(); render(); });
  $("plBelt").addEventListener("input", function () { state.belt = pos(this.value, D.planner.beltKgPerMin); save(); render(); });
  $("plTable").addEventListener("input", function (e) {
    var d = e.target.dataset, v = pos(e.target.value, null);
    if (!d.r) return;
    var o = state.ov[d.r] = state.ov[d.r] || {};
    if (v == null) delete o[d.f]; else o[d.f] = v;
    save(); render();
  });
  $("plReset").addEventListener("click", function () {
    try { localStorage.removeItem(KEY); } catch (e) {}
    state = load(); controls(); render();
  });
  window.addEventListener("resize", render);
})();
