"use strict";
/* Print-job simulation: a stand-in app on the right drives the 3D printer on the left. */
const JOBS = {
  arch:{n:"Arch with peel-off support", mat:"PLA", sup:"Support for PLA", dual:true, air:"cool", tn:220, tb:60, tc:null, g:[38,9], mins:102,
    d:"Two materials. The left nozzle prints the arch, the right nozzle prints the support under it."},
  bracket:{n:"Shelf bracket in ABS", mat:"ABS", sup:null, dual:false, air:"heat", tn:270, tb:100, tc:60, g:[52,0], mins:126,
    d:"One material that needs a warm chamber. The left nozzle prints everything."}
};
const SPEEDS = [["Silent",.5],["Standard",1],["Motion",1.24],["Ludicrous",1.66]];
const SLOTN = ["Orange","Teal","Charcoal","Cream"];
const HGT = 56;
const SIM = {screen:"models", job:"arch", slot:0, lh:.2, group:"Filament-Saving", opt:{level:true, offset:true, flow:true, lapse:false}, sliced:false,
  running:false, paused:false, finished:false, stages:[], si:0, st:0, cy:0, p:0, speed:1, sw:0, T:{nl:25,nr:25,bed:25,ch:25}, tg:{nl:0,nr:0,bed:0,ch:0}, log:[], alert:"", note:"", feed:0, fph:0, was:0};
const hex = n => "#" + n.toString(16).padStart(6, "0");
const fmtMin = m => { m = Math.max(1, Math.round(m)); return m >= 60 ? `${Math.floor(m/60)} h ${String(m%60).padStart(2,"0")} min` : `${m} min`; };
const estMin = () => JOBS[SIM.job].mins * Math.pow(.2/SIM.lh, .9);
const layers = () => Math.ceil(HGT/SIM.lh);
function simLog(t){ SIM.log.unshift(t); if (SIM.log.length > 30) SIM.log.pop(); }

function buildStages(){ const j = JOBS[SIM.job], o = SIM.opt; return [
  {id:"check", n:"Pre-print checks", d:3.5},
  {id:"heat", n:"Heating", d:j.air === "heat" ? 9 : 6},
  {id:"home", n:"Homing", d:3.5},
  {id:"clean", n:"Cleaning the nozzle", d:4.5},
  o.level && {id:"level", n:"Auto bed leveling", d:8},
  o.offset && j.dual && {id:"offset", n:"Nozzle offset calibration", d:8},
  {id:"load", n:"Loading filament and purging", d:5},
  o.flow && {id:"flow", n:"Flow dynamics calibration", d:4},
  {id:"print", n:"Printing", d:0},
  {id:"finish", n:"Unloading and parking", d:5},
  {id:"cool", n:"Cooling down", d:6}].filter(Boolean); }

/* ───────────── App screens ───────────── */
const pane = $("#pane-sim");
function renderApp(){
  const j = JOBS[SIM.job];
  let body = "", bar = "";
  if (SIM.screen === "models"){
    bar = "Models";
    body = `<h4>Pick something to print</h4>` + Object.entries(JOBS).map(([id, x]) =>
      `<button class="job" data-job="${id}" aria-pressed="${id === SIM.job}"><strong>${esc(x.n)}</strong><span>${esc(x.d)}</span><span>${x.mat}${x.sup ? " + " + x.sup : ""} · ${x.air === "heat" ? "heating mode" : "strong cooling mode"}</span></button>`).join("") +
      `<div class="btns"><button class="play" data-act="prepare">Prepare to Print</button></div>`;
  } else if (SIM.screen === "prepare"){
    bar = "Prepare";
    body = (SIM.note ? `<div class="alert">${esc(SIM.note)}</div>` : "") + `<h4>${esc(j.n)}</h4>
      <div class="frm">
        <label>Printer</label><span class="val">X2D, 0.4 mm nozzles</span>
        <label>Build plate</label><span class="val">Textured PEI Plate</span>
        <label for="s-lh">Layer height</label><select id="s-lh">${[.12,.2,.28].map(v => `<option value="${v}"${v === SIM.lh ? " selected" : ""}>${v.toFixed(2)} mm</option>`).join("")}</select>
        <label for="s-grp">Filament grouping</label><select id="s-grp"${j.dual ? "" : " disabled"}>${["Filament-Saving","Convenience","Quality","Custom"].map(v => `<option${v === SIM.group ? " selected" : ""}>${v}</option>`).join("")}</select>
        <label for="s-slot">Left nozzle</label><select id="s-slot">${SLOTN.map((n,i) => `<option value="${i}"${i === SIM.slot ? " selected" : ""}>AMS slot ${i+1} · ${n} ${j.mat}</option>`).join("")}</select>
        <label>Right nozzle</label><span class="val">${j.dual ? `<i class="sw" style="background:#f2f0ea"></i>External spool · ${j.sup}` : "Not used in this job"}</span>
      </div>
      <div class="opts">
        <label><input type="checkbox" id="o-level"${SIM.opt.level ? " checked" : ""}>Auto bed leveling</label>
        <label><input type="checkbox" id="o-offset"${SIM.opt.offset ? " checked" : ""}${j.dual ? "" : " disabled"}>Nozzle offset calibration</label>
        <label><input type="checkbox" id="o-flow"${SIM.opt.flow ? " checked" : ""}>Flow dynamics calibration</label>
        <label><input type="checkbox" id="o-lapse"${SIM.opt.lapse ? " checked" : ""}>Timelapse</label>
      </div>` +
      (SIM.sliced ? `<div class="sum">
        <div class="tile"><b>Layers</b><span>${layers()}</span><small>${HGT} mm tall</small></div>
        <div class="tile"><b>Estimated time</b><span>${fmtMin(estMin())}</span><small>at Standard speed</small></div>
        <div class="tile"><b>Filament</b><span>${j.g[0] + j.g[1]} g</span><small>${j.dual ? `${j.g[0]} g part, ${j.g[1]} g support` : "one material"}</small></div>
        <div class="tile"><b>Nozzle switches</b><span>${j.dual ? "2 per support layer" : "0"}</span><small>${j.dual ? "prime tower added" : "no prime tower"}</small></div>
      </div><p>Chamber: ${j.air === "heat" ? `heating mode, ${j.tc} °C target` : "strong cooling mode"}. Nozzle ${j.tn} °C, bed ${j.tb} °C.</p>` : "") +
      `<div class="btns"><button class="mini" data-act="models">Back</button><button class="${SIM.sliced ? "mini" : "play"}" data-act="slice">${SIM.sliced ? "Slice again" : "Slice"}</button>${SIM.sliced ? '<button class="play" data-act="start">Start Print</button>' : ""}</div>`;
  } else {
    bar = "Device · X2D";
    body = `<div id="m-alert"></div><h4 id="m-stage"></h4>
      <div class="bar"><i id="m-bar"></i></div>
      <div class="stat"><span id="m-layer"></span><span id="m-rem"></span></div>
      <div class="sum">
        <div class="tile"><b>Left nozzle</b><span id="m-nl"></span><small id="m-nlt"></small></div>
        <div class="tile"><b>Right nozzle</b><span id="m-nr"></span><small id="m-nrt"></small></div>
        <div class="tile"><b>Heatbed</b><span id="m-bed"></span><small id="m-bedt"></small></div>
        <div class="tile"><b>Chamber</b><span id="m-ch"></span><small id="m-cht"></small></div>
      </div>
      <div class="stat"><span id="m-noz"></span><span id="m-sw"></span></div>
      <div class="row"><span class="seg" id="m-speed">${SPEEDS.map(x => `<button data-v="${x[1]}" aria-pressed="${x[1] === SIM.speed}">${x[0]} ${Math.round(x[1]*100)}%</button>`).join("")}</span></div>
      <div class="btns" id="m-btns"></div>
      <ol class="stg" id="m-stg">${SIM.stages.map(s => `<li>${esc(s.n)}</li>`).join("")}</ol>
      <ul class="log" id="m-log"></ul>
      <div id="m-done"></div>`;
  }
  pane.innerHTML = `<p class="kick">Simulation</p><h2>Run a print from app to finished part</h2>
    <p>Pick a job, slice it and press Start Print. The 3D printer runs the whole job, and this panel and the printer's own screen report it.</p>
    <div class="app"><div class="app-bar"><span>${bar}</span><span>Simulated app</span></div><div class="app-body">${body}</div></div>
    <p class="note">This panel is a simplified stand-in for Bambu Handy and Bambu Studio, not a copy of their screens. Button names, print options, grouping modes and speed modes follow the X2D user manual. On the real touchscreen the same job starts from Print Files, then Next, then Print; in Bambu Studio the buttons are Slice Plate, Print Plate and Send. The manual does not list the pre-print stages one by one, so their order here is a typical one built from the calibrations it names. Stage lengths are compressed, and temperatures, times and filament weights are typical values for illustration.</p>` +
    srcHtml(["manual","wfirst","wintro","wfaq"]);
  if (SIM.screen === "device") { updMonitor(true); }
}

function updMonitor(force){
  if (SIM.screen !== "device" || !$("#m-stage")) return;
  const j = JOBS[SIM.job], s = SIM.stages[SIM.si] || {}, N = layers(), T_ = SIM.T, tg = SIM.tg;
  const pct = SIM.finished ? 100 : Math.round(SIM.p*100), prepLeft = SIM.stages.slice(SIM.si).some(x => x.id === "print") && s.id !== "print";
  $("#m-stage").textContent = SIM.finished ? "Print finished" : SIM.paused ? "Paused · " + s.n : s.n;
  $("#m-bar").style.width = pct + "%";
  $("#m-layer").textContent = `Layer ${Math.min(N, Math.floor(SIM.p*N + (SIM.p > 0 ? 1 : 0)))} / ${N} · ${pct}%`;
  $("#m-rem").textContent = SIM.finished ? "Done" : "About " + fmtMin(estMin()*(1-SIM.p)/SIM.speed + (prepLeft ? 6 : 0)) + " left";
  const set = (id, v, t) => { $("#m-"+id).textContent = Math.round(v) + " °C"; $("#m-"+id+"t").textContent = t ? "target " + t + " °C" : "heater off"; };
  set("nl", T_.nl, tg.nl); set("nr", T_.nr, tg.nr); set("bed", T_.bed, tg.bed);
  $("#m-ch").textContent = Math.round(T_.ch) + " °C"; $("#m-cht").textContent = tg.ch ? "target " + tg.ch + " °C" : j.air === "cool" ? "strong cooling" : "not heated";
  $("#m-noz").textContent = "Active nozzle: " + (G.aux > .5 ? "right, auxiliary" : "left, main");
  $("#m-sw").textContent = j.dual ? "Nozzle switches: " + SIM.sw : "Filament: slot " + (SIM.slot+1);
  drawScreen({tag:SIM.finished ? "Print finished" : SIM.paused ? "Paused" : s.n, pct:SIM.finished ? 1 : SIM.p, l1:`Left ${Math.round(T_.nl)}°C   Right ${Math.round(T_.nr)}°C`, l2:`Bed ${Math.round(T_.bed)}°C   Chamber ${Math.round(T_.ch)}°C`});
  $("#m-alert").innerHTML = SIM.alert ? `<div class="alert">${esc(SIM.alert)}</div>` : "";
  const key = [SIM.si, SIM.paused, SIM.finished, SIM.running, SIM.log.length, s.id].join();
  if (force || key !== SIM.was){ SIM.was = key;
    document.querySelectorAll("#m-stg li").forEach((li, i) => { li.className = SIM.finished || i < SIM.si ? "done" : i === SIM.si ? "now" : ""; });
    $("#m-btns").innerHTML = SIM.finished ? '<button class="play" data-act="again">Back to models</button>' :
      `<button class="play" data-act="pause">${SIM.paused ? "Resume" : "Pause"}</button><button class="mini" data-act="stop">Stop</button><button class="mini" data-act="skip">Skip ahead</button>` +
      (s.id === "print" && !SIM.paused ? '<button class="mini" data-act="tangle">Simulate a filament tangle</button>' : "");
    $("#m-log").innerHTML = SIM.log.map(x => `<li>${esc(x)}</li>`).join("");
    $("#m-done").innerHTML = SIM.finished ? `<div class="alert"><strong>What to do now</strong><br>1. Wait until the bed and the part reach room temperature.<br>2. Lift the plate out and flex it gently to free the part.<br>3. ${j.dual ? "Remove the prime tower, scrape off the prime line and peel the support away." : "Scrape off the prime line."}<br>4. Put the plate back against the stopper and empty the waste bin.</div>` : ""; }
}

function startJob(){
  const j = JOBS[SIM.job];
  Object.assign(SIM, {screen:"device", running:true, paused:false, finished:false, stages:buildStages(), si:0, st:0, cy:0, p:0, sw:0, log:[], alert:"", note:"", feed:0, was:""});
  SIM.T = {nl:25,nr:25,bed:25,ch:25}; SIM.tg = {nl:0,nr:0,bed:0,ch:0};
  setMode("sim"); setPrint(SIM.job, SPOOLC[SIM.slot]); Object.assign(G, {tx:-60, gz:-40, h:75, ph:0, aux:0}); S.ph = 0;
  fly({th:.5, ph:1.38, r:1400, t:[0,285,0]});
  simLog(`Job sent: ${j.n}, ${layers()} layers`); if (SIM.opt.lapse) simLog("Timelapse on: one frame per layer");
  simLog(SIM.stages[0].n); renderApp();
}
function endSim(note){ SIM.running = false; SIM.finished = false; SIM.paused = false; SIM.screen = "prepare"; SIM.note = note || ""; fMain.g.visible = fAux.g.visible = fAir1.g.visible = fAir2.g.visible = false; renderApp(); }
function nextStage(){ SIM.si++; SIM.st = 0; if (SIM.si >= SIM.stages.length){ SIM.running = false; SIM.finished = true; simLog("Print finished"); caption("✓", "Finished. Let the bed cool, then lift the plate out and flex it to release the part."); return; } simLog(SIM.stages[SIM.si].n); }

pane.addEventListener("click", e => {
  const jb = e.target.closest("[data-job]"); if (jb) { SIM.job = jb.dataset.job; SIM.sliced = false; renderApp(); return; }
  const sp = e.target.closest("#m-speed button"); if (sp) { SIM.speed = +sp.dataset.v; sp.parentNode.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b === sp)); simLog("Speed: " + sp.textContent); return; }
  const a = e.target.closest("[data-act]"); if (!a) return; const act = a.dataset.act;
  if (act === "prepare") { SIM.screen = "prepare"; SIM.sliced = false; SIM.note = ""; renderApp(); }
  else if (act === "models") { SIM.screen = "models"; renderApp(); }
  else if (act === "slice") { SIM.sliced = true; SIM.note = ""; renderApp(); }
  else if (act === "start") startJob();
  else if (act === "pause") { SIM.paused = !SIM.paused; if (!SIM.paused) SIM.alert = ""; simLog(SIM.paused ? "Paused" : "Resumed"); }
  else if (act === "stop") { setMode("idle"); endSim("Print stopped. Nothing was changed; you can slice and start again."); }
  else if (act === "skip") { const s = SIM.stages[SIM.si]; if (s.id === "print") SIM.p = Math.min(1, SIM.p + .34); else SIM.st = s.d; }
  else if (act === "tangle") { SIM.paused = true; SIM.alert = "Paused: the filament buffer's slider moved out of range, which points to a tangled spool. Free the filament, then press Resume."; simLog("Alert: filament tangle"); }
  else if (act === "again") { setMode("idle"); SIM.screen = "models"; SIM.finished = false; SIM.sliced = false; renderApp(); }
});
pane.addEventListener("change", e => { const t = e.target;
  if (t.id === "s-lh") SIM.lh = +t.value; else if (t.id === "s-grp") SIM.group = t.value; else if (t.id === "s-slot") SIM.slot = +t.value;
  else if (t.id === "o-level") SIM.opt.level = t.checked; else if (t.id === "o-offset") SIM.opt.offset = t.checked; else if (t.id === "o-flow") SIM.opt.flow = t.checked; else if (t.id === "o-lapse") SIM.opt.lapse = t.checked; else return;
  if (SIM.sliced) { SIM.sliced = false; SIM.note = "Settings changed. Slice again to refresh the estimate."; renderApp(); } });
setInterval(() => { if ((SIM.running || SIM.finished) && S.mode !== "sim") endSim("The simulation stopped because another view was opened."); else updMonitor(false); }, 140);

/* ───────────── Printer choreography, called every frame while S.mode is "sim" ───────────── */
const XS = [-96,-32,32,96];
function simStep(dt, now){
  const j = JOBS[SIM.job], fx = simFx, s = SIM.stages[SIM.si];
  fx.extrude = false; SIM.feed = 0;
  if (!SIM.running || !s){ fMain.g.visible = fAux.g.visible = false; fx.air = 0; fx.heat = 0; fAir1.g.visible = fAir2.g.visible = false; temps(dt); return; }
  if (SIM.paused){ caption("Ⅱ", SIM.alert || "Paused. The nozzle lifts clear and the heaters hold temperature until you resume."); fx.extrude = false; temps(dt); beads(dt, now); return; }
  const id = s.id; if (id !== "print") { SIM.st += dt; }
  const u = s.d ? Math.min(1, SIM.st/s.d) : 0, tg = SIM.tg, n = String(SIM.si+1);
  let airKind = null;
  if (id === "check"){ Object.assign(G, {tx:-60, gz:-40, h:75, ph:0, aux:0});
    caption(n, "The job arrives over Wi-Fi. The printer checks that the camera is clear and that the plate matches the sliced job."); }
  else if (id === "heat"){ tg.bed = j.tb; tg.nl = 140; tg.nr = j.dual ? 140 : 0; tg.ch = j.tc || 0; G.h = 75;
    if (j.air === "heat") airKind = "heat";
    caption(n, j.air === "heat" ? `The bed heats to ${j.tb} °C and the left wall unit starts warming the chamber toward ${j.tc} °C. The nozzle waits at a lower temperature.` : `The bed heats to ${j.tb} °C. The nozzles wait at a lower temperature so they do not ooze.`); }
  else if (id === "home"){ G.tx = kf(u, [[0,-60],[.4,118],[.7,118],[1,0]]); G.gz = kf(u, [[0,-40],[.4,-150],[.7,-150],[1,BEDZ]]); G.h = u > .5 ? 3 : 75;
    caption(n, "The toolhead finds its home position, then the bed rises to just under the nozzles."); }
  else if (id === "clean"){ if (u < .55){ G.tx = -56 + 9*Math.sin(now*.02); G.gz = -160; G.h = 6; caption(n, "Rough wipe: the nozzle rubs across the silicone pad of the purge wiper at the back."); }
    else { G.tx = 106 + 8*Math.sin(now*.02); G.gz = BEDZ - 100; G.h = .4; caption(n, "Fine wipe: the tip scrapes a millimetre or two across the plate so it is clean for probing."); } }
  else if (id === "level"){ const q = u*16, i = Math.min(15, Math.floor(q)), f = q - i, row = Math.floor(i/4), col = row % 2 ? 3 - i%4 : i%4;
    G.tx = XS[col] + 10.25; G.gz = BEDZ + XS[row]; G.h = f > .4 && f < .8 ? .2 : 4;
    caption(n, `The printer probes the plate at a grid of points, ${i+1} of 16, and maps its tilt. There is no Z offset to set by hand.`); }
  else if (id === "offset"){ const t = u*8;
    G.tx = kf(t, [[0,0],[1,110.25],[1.6,110.25],[2.5,74.5],[3.2,86.5],[4.2,89.75],[5,89.75],[6,105.5],[6.7,93.5],[8,0]]);
    G.gz = kf(t, [[0,BEDZ],[1,-126],[1.6,-126],[2.5,-150],[3.2,-150],[4.2,-126],[5,-126],[6,-150],[6.7,-150],[8,BEDZ]]);
    G.aux = kf(t, [[0,0],[2.5,0],[3.2,1],[6,1],[6.7,0],[8,0]]); G.h = (t > 1 && t < 1.6) || (t > 4.3 && t < 5) ? .3 : 4;
    caption(n, t < 2.5 ? "The main nozzle is measured over the calibration coil at the back of the bed." : t < 5 ? "A tap on the push block brings the auxiliary nozzle down, and it is measured over the same coil." : "A second tap raises it again. The printer now knows the exact offset between the two nozzles."); }
  else if (id === "load"){ tg.nl = j.tn; tg.nr = j.dual ? j.tn : 0; G.tx = -56; G.gz = -160; G.h = 12; G.aux = 0; SIM.feed = 1; fx.extrude = u > .5;
    caption(n, `The nozzle heats to ${j.tn} °C. The AMS feeder pushes slot ${SIM.slot+1} through the buffer to the extruder, and the first plastic is purged down the chute.`); }
  else if (id === "flow"){ G.tx = -64.75 + 150*u; G.gz = BEDZ + 118; G.h = .3; fx.prime = u; fx.extrude = true; SIM.feed = 1;
    caption(n, "A prime line goes down at the front of the plate while the extruder servo measures pressure and sets the flow compensation."); }
  else if (id === "print"){ if (j.air === "cool") airKind = "cool"; else airKind = "heat";
    const sup = j.dual && SIM.p*HGT < 40, N = layers(), ly = Math.min(N, Math.floor(SIM.p*N) + 1);
    if (SIM.cy >= 3.2 || sup) SIM.cy += dt*SIM.speed; if (SIM.cy >= 11) SIM.cy = 0;
    const c = SIM.cy, mC = j.dual ? 10.25 : 10.25, work = c < 3.2 || (c > 6.2 && c < 8.4), auxPh = c > 6.2 && c < 8.4;
    const wasAux = G.aux > .5;
    G.tx = kf(c, [[0,mC],[3.2,mC],[4.4,74.5],[5.2,86.5],[6.2,-10.25],[8.4,-10.25],[9.4,105.5],[10.2,93.5],[11,mC]]) + (c < 3.2 ? 50*Math.sin(now*.004) : auxPh ? 24*Math.sin(now*.005) : 0);
    G.gz = kf(c, [[0,BEDZ],[3.2,BEDZ],[4.4,-150],[5.2,-150],[6.2,BEDZ],[8.4,BEDZ],[9.4,-150],[10.2,-150],[11,BEDZ]]) + (c < 3.2 ? 20*Math.sin(now*.0027) : auxPh ? 16*Math.sin(now*.0031) : 0);
    G.aux = kf(c, [[0,0],[4.4,0],[5.2,1],[9.4,1],[10.2,0],[11,0]]);
    if ((G.aux > .5) !== wasAux) SIM.sw++;
    if (work && SIM.p < 1) SIM.p = Math.min(1, SIM.p + dt*SIM.speed/(24*Math.pow(.2/SIM.lh, .6)));
    G.h = SIM.p*HGT + .2; G.ph = SIM.p*HGT; fx.extrude = work; SIM.feed = work ? 1 : 0;
    caption(n, c < 3.2 ? `Layer ${ly} of ${N}. The main nozzle prints the part${j.air === "heat" ? " in a heated, closed chamber" : " while the side fans cool it"}.` : auxPh ? `Layer ${ly} of ${N}. The auxiliary nozzle prints the support from the external spool.` : "Nozzle switch: the lever taps the push block, then a short prime on the tower.");
    if (SIM.p >= 1 && c < 3.2) nextStage(); }
  else if (id === "finish"){ tg.nl = tg.nr = 0; G.tx = -56; G.gz = -160; G.aux = 0; G.h = HGT + 70; SIM.feed = u < .65 ? -1 : 0; if (j.air === "heat") airKind = "heat";
    caption(n, "The filament is cut and pulled back into the AMS. The bed lowers and the toolhead parks at the back."); }
  else if (id === "cool"){ tg.bed = tg.ch = 0; if (j.air === "heat" && u < .7) airKind = "cool";
    caption(n, j.air === "heat" ? "Heaters off. With Purify Air at Print End switched on, the exhaust fan clears the chamber through the filter." : "Heaters off. The part releases more easily once the bed has cooled."); }
  fx.heat = airKind === "heat" ? 1 : 0; fx.air = airKind === "heat" ? .09 : airKind === "cool" ? .05 : 0;
  if (airKind) drawAir(airKind, now*.001); else fAir1.g.visible = fAir2.g.visible = false;
  temps(dt); beads(dt, now);
  if (SIM.running && id !== "print" && SIM.st >= s.d) nextStage();
}
function temps(dt){ const T_ = SIM.T, tg = SIM.tg, j = JOBS[SIM.job], amb = j.air === "cool" && SIM.running ? 31 : 25;
  const go = (k, rate) => { const goal = tg[k] || (k === "ch" ? amb : 25); T_[k] += (goal - T_[k]) * (1 - Math.exp(-dt*rate)); };
  go("nl", 1.1); go("nr", 1.1); go("bed", .75); go("ch", .4); simFx.bed = Math.max(0, Math.min(1, (T_.bed - 30)/70)); }
function beads(dt, now){
  if (!SIM.feed){ fMain.g.visible = fAux.g.visible = false; return; }
  SIM.fph += dt*.09*SIM.feed; const R = routes(), aux = G.aux > .5 && SIM.feed > 0;
  if (aux){ fMain.g.visible = false; fAux.set([...R[3], ...R[4], wp(A.auxOut), ...R[5].slice(1)], SIM.fph); extSp.children[0].rotation.x -= dt*.6; }
  else { fAux.g.visible = false; fMain.m.color.copy(lin(SPOOLC[SIM.slot])); fMain.set([...amsWorld(SIM.slot), ...R[0].slice(1), ...R[1], ...R[2]], SIM.fph);
    amsSpools[SIM.slot].children[0].rotation.x -= dt*.7*SIM.feed; gears.forEach((g,i) => g.rotation.y += (i ? -1 : 1)*dt*3*SIM.feed); } }

renderApp();
