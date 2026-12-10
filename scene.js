"use strict";
/* ───────────────────────── Panel rendering ───────────────────────── */
const $ = s => document.querySelector(s);
const esc = s => s.replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const srcHtml = keys => keys && keys.length ? '<p class="src">Sources: ' + keys.map(k => `<a href="${SRC[k].u}" target="_blank" rel="noopener">${esc(SRC[k].t)}</a>`).join("; ") + "</p>" : "";
const GROUPS = {ams:["ams","spools","feeders","hub","dryer"], toolhead:["toolhead","extruder","mainnozzle","auxnozzle","flowblocker","cutterL"], bed:["bed","print"], cutter:["cutter","cutterL"], frame:["frame"]};
const SIZE = {};
let selected = "overview", iso = false;

function renderDetail(){
  const p = PARTS[selected], sz = SIZE[selected];
  const dim = p.dim || (sz ? `About ${sz[0]} × ${sz[1]} × ${sz[2]} mm (width × depth × height in the model)` : "");
  $("#detail").innerHTML = `<p class="kick">${esc(p.k)}</p><h2>${esc(p.n)}</h2>` +
    (dim ? `<div class="dim"><b>Size · ${esc(PROV[p.prov])}</b><span>${esc(dim)}</span></div>` : "") +
    `<p>${esc(p.what)}</p><p>${esc(p.how)}</p>` +
    (p.f.length ? '<ul class="facts">' + p.f.map(x => `<li>${esc(x)}</li>`).join("") + "</ul>" : "") +
    (selected !== "overview" ? `<button class="mini" id="d-iso" aria-pressed="${iso}">${iso ? "Show the whole machine" : "Show this part alone"}</button>` : "") + srcHtml(p.s);
  document.querySelectorAll("#plist button").forEach(b => b.setAttribute("aria-pressed", b.dataset.p === selected));
  document.querySelectorAll(".lab").forEach(l => l.classList.toggle("on", l.dataset.p === selected));
}
(function buildList(){
  const groups = {};
  for (const [id, p] of Object.entries(PARTS)) (groups[p.g] = groups[p.g] || []).push(id);
  let h = '<div class="plist"><button data-p="overview">Whole machine</button></div>';
  for (const g of ["Printer","Toolhead","Rear","AMS 2 Pro"])
    h += `<h3>${g}</h3><div class="plist">` + groups[g].map(id => `<button data-p="${id}">${esc(PARTS[id].n)}</button>`).join("") + "</div>";
  $("#plist").innerHTML = h;
  $("#plist").addEventListener("click", e => { const b = e.target.closest("button"); if (b) selectPart(b.dataset.p, true); });
})();
$("#pane-mech").innerHTML = '<p class="kick">Mechanism</p><h2>Five things to watch in the model</h2><p>Press Play on a card. The model moves, and a caption under it says what is happening.</p>' +
  SCENES.map(s => `<div class="card" data-scene="${s.id}"><h4>${esc(s.h)}</h4><p>${esc(s.p)}</p><ul class="facts">${s.f.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
  <div class="row"><button class="play" data-scene="${s.id}">Play in model</button>${s.seg ? `<span class="seg" data-seg="${s.id}">${s.seg.map((x,i) => `<button data-v="${x[0]}" aria-pressed="${i===0}">${x[1]}</button>`).join("")}</span>` : ""}</div>${srcHtml(s.s)}</div>`).join("");
$("#pane-use").innerHTML = '<p class="kick">Usage</p><h2>From the box to a finished part</h2><p>Select a step to read it and see the parts involved light up.</p><ol class="steps">' +
  STEPS.map((s,i) => `<li><button data-step="${i}" aria-expanded="false"><strong>${esc(s.h)}</strong><span>${esc(s.d)}${srcHtml(s.s)}</span></button></li>`).join("") + "</ol>";
$("#pane-specs").innerHTML = '<p class="kick">Reference</p><h2>Specifications</h2><table>' + SPECS.map(r => `<tr><th scope="row">${esc(r[0])}</th><td>${esc(r[1])}</td></tr>`).join("") +
  '</table><h3>Sources</h3><ol class="srclist">' + Object.values(SRC).map(s => `<li><a href="${s.u}" target="_blank" rel="noopener">${esc(s.t)}</a></li>`).join("") +
  '</ol><p class="note">Figures can change with firmware and regional versions, so check the official spec sheet before relying on one.</p>';
document.querySelectorAll(".tabs button").forEach(b => b.addEventListener("click", () => showTab(b.dataset.tab)));
function showTab(t){
  document.querySelectorAll(".tabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === t));
  document.querySelectorAll(".pane").forEach(p => p.classList.toggle("on", p.id === "pane-" + t));
}

/* ───────────────────────── 3D helpers ───────────────────────── */
const T = THREE, stage = $("#stage");
let renderer;
try { renderer = new T.WebGLRenderer({antialias:true, alpha:true}); } catch (e) { renderer = null; }
if (!renderer) { $("#nogl").style.display = "grid"; $("#hint").style.display = "none"; }
const scene = new T.Scene(), camera = new T.PerspectiveCamera(32, 1, 10, 12000);
const V = (x,y,z) => new T.Vector3(x,y,z);
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const lin = h => new T.Color(h).convertSRGBToLinear();
let ACC = lin(css("--accent") || "#c94f17");
scene.add(new T.HemisphereLight(0xffffff, 0x59646f, 1.0));
const sun = new T.DirectionalLight(0xffffff, .9); sun.position.set(700, 1300, 900); scene.add(sun);
const fill = new T.DirectionalLight(0xbfd4ff, .35); fill.position.set(-800, 500, -900); scene.add(fill);
const root = new T.Group(); scene.add(root);

function mat(color, o){ o = o || {};
  return new T.MeshStandardMaterial({color:lin(color), roughness:o.r ?? .65, metalness:o.m ?? .1, transparent:o.a !== undefined, opacity:o.a ?? 1,
    depthWrite:o.a === undefined || o.a > .6, emissive:lin(o.e ?? 0x000000), side:o.ds ? T.DoubleSide : T.FrontSide}); }
const glow = (color, op) => new T.MeshBasicMaterial({color:lin(color), transparent:true, opacity:op ?? 0});
function add(geo, m, x, y, z, parent){ const o = new T.Mesh(geo, m); o.position.set(x, y, z); (parent || root).add(o); return o; }
function box(w,h,d,m,x,y,z,parent){ return add(new T.BoxGeometry(w,h,d), m, x,y,z, parent); }
function cyl(r,h,m,x,y,z,axis,parent,rTop){ const o = add(new T.CylinderGeometry(rTop ?? r, r, h, 28), m, x,y,z, parent);
  if (axis === "x") o.rotation.z = Math.PI/2; if (axis === "z") o.rotation.x = Math.PI/2; return o; }
function edges(mesh, op){ mesh.add(new T.LineSegments(new T.EdgesGeometry(mesh.geometry, 20), new T.LineBasicMaterial({color:lin(0xaab6c1), transparent:true, opacity:op ?? .5}))); return mesh; }
function rr(w,d,r,cx,cy){ cx = cx || 0; cy = cy || 0; const s = new T.Shape(), x = cx-w/2, y = cy-d/2, P = Math.PI;
  s.moveTo(x+r,y); s.lineTo(x+w-r,y); s.absarc(x+w-r,y+r,r,-P/2,0,false); s.lineTo(x+w,y+d-r); s.absarc(x+w-r,y+d-r,r,0,P/2,false);
  s.lineTo(x+r,y+d); s.absarc(x+r,y+d-r,r,P/2,P,false); s.lineTo(x,y+r); s.absarc(x+r,y+r,r,P,P*1.5,false); return s; }
const EXT = h => ({depth:h, bevelEnabled:false, curveSegments:6});
/* slab: rounded footprint in x/z, height h, base at y */
function slab(w,d,r,h,m,x,y,z,parent,hole){ const s = rr(w,d,r); if (hole) s.holes.push(hole); const g = new T.ExtrudeGeometry(s, EXT(h)); g.rotateX(-Math.PI/2); return add(g, m, x,y,z, parent); }
/* panel: rounded outline in x/y, thickness t along z, centred */
function panel(w,h,r,t,m,x,y,z,parent,hole){ const s = rr(w,h,r); if (hole) s.holes.push(hole); const g = new T.ExtrudeGeometry(s, EXT(t)); g.translate(0,0,-t/2); return add(g, m, x,y,z, parent); }
function tubeGeo(pts, r){ return new T.TubeGeometry(new T.CatmullRomCurve3(pts, false, "centripetal"), Math.max(16, pts.length*8), r, 8); }
function tube(pts, r, m, parent){ return add(tubeGeo(pts, r), m, 0,0,0, parent); }
function retube(mesh, pts, r){ mesh.geometry.dispose(); mesh.geometry = tubeGeo(pts, r); }

const reg = {}, shell = [], EXL = [];
function part(id, objs, anchorObj, anchorV){ const r = reg[id] = reg[id] || {meshes:[]};
  (Array.isArray(objs) ? objs : [objs]).forEach(o => o.traverse(c => { if (c.isMesh && !c.userData.part) { c.userData.part = id; r.meshes.push(c); } }));
  if (anchorObj) r.anchor = {o:anchorObj, v:anchorV || V(0,0,0)}; }
function asShell(mesh, ax){ mesh.material.transparent = true; shell.push({m:mesh.material, a0:mesh.material.opacity, ax}); mesh.userData.glass = true; return mesh; }
function exo(o, dx, dy, dz){ EXL.push({o, b:o.position.clone(), d:V(dx,dy,dz)}); return o; }
const grp = (x,y,z,parent) => { const g = new T.Group(); g.position.set(x||0, y||0, z||0); (parent || root).add(g); return g; };
const pt = (parent, x,y,z) => { const o = new T.Object3D(); o.position.set(x,y,z); parent.add(o); return o; };
const wp = o => o.getWorldPosition(V(0,0,0));

const C = {body:0x353b42, body2:0x464d55, steel:0xb9c2ca, dark:0x1b1f24, pei:0x7d6a34, glass:0x9fb4c4, main:0xf07d26, sup:0xf2f0ea, teal:0x1c9aa8, silver:0xa9b1b8, ptfe:0xf4f4f1, hot:0xff5a1f, amber:0xf2a03a};
const SPOOLC = [C.main, 0x1c9aa8, 0x3c444d, 0xe9d8a6];
const ground = new T.Mesh(new T.CircleGeometry(1300, 64), glow(0x7d8a96, .12)); ground.rotation.x = -Math.PI/2; ground.position.y = -1; scene.add(ground);
const grid = new T.GridHelper(2400, 24, 0x8794a0, 0x8794a0); grid.material.transparent = true; grid.material.opacity = .2; grid.position.y = -.5; scene.add(grid);

/* ───────────────────────── Printer: 392 (x) × 406 (z) × 478 (y) mm, front faces +z ───────────────────────── */
const NOZ = 320, BEDZ = 12;      // main-nozzle tip height; bed centre
const frame = grp();
[[-168,-175],[168,-175],[-168,175],[168,175]].forEach(a => cyl(15,8, mat(0x111316), a[0],4,a[1],"y", frame));
edges(slab(392,406,24,62, mat(C.body), 0,8,0, frame, rr(360,374,10)));
slab(386,400,22,10, mat(C.body), 0,8,0, frame);
edges(slab(392,406,24,38, mat(C.body), 0,440,0, frame, rr(340,352,14)));
[[1,1],[1,-1],[-1,1],[-1,-1]].forEach(([sx,sz]) => { const X = 196, Z = 203, r = 24, t = 14, L = 30, s = new T.Shape();
  s.moveTo(sx*X, sz*(Z-L)); s.lineTo(sx*X, sz*(Z-r)); s.quadraticCurveTo(sx*X, sz*Z, sx*(X-r), sz*Z); s.lineTo(sx*(X-L), sz*Z);
  s.lineTo(sx*(X-L), sz*(Z-t)); s.lineTo(sx*(X-t), sz*(Z-t)); s.lineTo(sx*(X-t), sz*(Z-L)); s.lineTo(sx*X, sz*(Z-L));
  const g = new T.ExtrudeGeometry(s, EXT(370)); g.rotateX(-Math.PI/2); add(g, mat(C.body), 0,70,0, frame); });
[-1,1].forEach(s => box(3,16,130, mat(0x0d0f11), s*196.5,36,10, frame));     // lift handle / outside-air intake
part("frame", frame, frame, V(196,40,150));

const enc = grp();
const backP = exo(grp(0,255,-199,enc), 0,0,-110);
edges(asShell(panel(346,370,4,4, mat(C.body2,{a:1}), 0,0,0, backP), .07), .35);
box(38,214,1, mat(0x15181c), -125,-113,-2.6, backP);                         // ventilation holes
[-1,1].forEach(sx => { const g = exo(grp(sx*194,255,0,enc), sx*170,0,0); g.rotation.y = Math.PI/2;
  edges(asShell(panel(346,370,4,4, mat(C.body2,{a:1}), 0,0,0, g, rr(222,126,14,-10,88)), .05), .35);
  asShell(panel(222,126,14,2, mat(C.glass,{a:.18,r:.1}), -10,88,0, g), .03); });
const door = exo(grp(-173,70,199,enc), 0,0,330);
asShell(panel(346,370,10,4, mat(C.glass,{a:.16,r:.1}), 173,185,0, door), .04);
edges(asShell(panel(346,370,10,5, mat(0x15181c,{a:1}), 173,185,0, door, rr(312,336,6)), .12), .6);
asShell(box(8,38,12, mat(C.silver,{m:.5,r:.35,a:1}), 341,185,8, door), .2);
const topG = exo(grp(0,474,0,enc), 0,110,0);
edges(asShell(slab(338,350,13,4, mat(C.glass,{a:.16,r:.1}), 0,0,0, topG), .04), .6);
part("enclosure", enc, door, V(300,300,4));

/* Touchscreen: 5-inch 16:9. It hangs in front of the top front edge, on the left, from a round pivot at its left end */
const scr = exo(grp(-82,452,224), 0,40,120); scr.rotation.x = -.26;
edges(panel(126,82,8,12, mat(C.dark), 0,0,0, scr), .5); cyl(12,18, mat(C.silver,{m:.4,r:.4}), -72,-4,-10,"x", scr);
box(30,24,14, mat(C.body), -146,451,209).userData.part = "screen";              // pivot mount on the frame
const scrCv = document.createElement("canvas"); scrCv.width = 444; scrCv.height = 250;
const scrTx = new T.CanvasTexture(scrCv); scrTx.encoding = T.sRGBEncoding;
function drawScreen(o){ o = o || {tag:"Ready", pct:null, l1:"Left 25°C   Right 25°C", l2:"Bed 25°C   Chamber 25°C"}; const g = scrCv.getContext("2d");
  g.fillStyle = "#0d1a22"; g.fillRect(0,0,444,250); g.fillStyle = "#e8f1f5"; g.font = "600 34px sans-serif"; g.fillText("X2D", 24, 52);
  g.font = "21px sans-serif"; g.fillStyle = "#8fb3c2"; g.fillText(o.l1, 24, 94); g.fillText(o.l2, 24, 126);
  g.strokeStyle = "#24424f"; g.lineWidth = 16; g.beginPath(); g.arc(360,150,52,0,7); g.stroke();
  if (o.pct !== null){ g.strokeStyle = "#f07d26"; g.beginPath(); g.arc(360,150,52,-1.5708,-1.5708 + Math.max(.02, o.pct)*6.2832); g.stroke();
    g.fillStyle = "#e8f1f5"; g.font = "600 27px sans-serif"; const t = Math.round(o.pct*100) + "%"; g.fillText(t, 360 - g.measureText(t).width/2, 160); }
  g.font = "600 20px sans-serif"; const w = Math.min(280, g.measureText(o.tag).width + 28); g.fillStyle = "#f07d26"; g.fillRect(24,176,w,42); g.fillStyle = "#0d1a22"; g.fillText(o.tag, 38, 204, 252); scrTx.needsUpdate = true; }
drawScreen();
{ const f = add(new T.PlaneGeometry(110.7,62.3), new T.MeshBasicMaterial({map:scrTx}), 0,0,6.2, scr); f.userData.part = "screen"; reg.screen = {meshes:[f]}; }
part("screen", scr, scr, V(0,30,7));
/* USB-A port: on the top surface at the front left corner; the drive goes in from above */
const usbSlot = box(15,1.2,7, mat(0x0d0f11), -168,478.4,190);
const usbD = exo(grp(-168,478,190), 0,70,0);
box(12.5,6,4.6, mat(C.steel,{m:.8,r:.3}), 0,3,0, usbD); edges(box(17,26,8, mat(C.silver,{m:.5,r:.4}), 0,19,0, usbD), .6); box(17,5,8.2, mat(C.teal,{e:0x0a3940}), 0,30,0, usbD);
part("usb", [usbSlot, usbD], usbD, V(0,36,0));

/* CoreXY: motors at the rear corners, Y rods at the sides, X beam with two rods */
const mot = grp();
[-172,172].forEach(x => cyl(4,340, mat(C.steel,{m:.8,r:.25}), x,NOZ+74,0,"z", mot));
const pulleys = [];
[-140,140].forEach(x => { edges(box(42,40,42, mat(0x15181c,{m:.3}), x,NOZ+80,-165, mot), .4);
  const p = cyl(9,10, mat(C.steel,{m:.7,r:.3}), x,NOZ+105,-165,"y", mot); box(3,10.5,9, mat(C.hot), 0,0,4.5, p); pulleys.push(p);
  cyl(7,8, mat(C.steel,{m:.7,r:.3}), x*1.2,NOZ+105,172,"y", mot); box(2,6,340, mat(0x0c0d0f), x*1.2,NOZ+105,3, mot); });
[[130,400],[-135,380]].forEach(a => box(26,28,8, mat(C.body2), a[0],a[1],-207, mot));          // belt tensioners (rear)
const gantry = grp(), gan = grp(0,0,0,gantry);
[NOZ+57, NOZ+91].forEach(y => cyl(4,340, mat(C.steel,{m:.8,r:.25}), 0,y,-14,"x", gan));
[-172,172].forEach(x => edges(box(24,58,44, mat(C.body2), x,NOZ+74,-8, gan), .4));
box(330,6,2, mat(0x0c0d0f), 0,NOZ+105,10, gan);
const chain = tube([V(0,0,0),V(0,1,0)], 6, mat(0x15181c));
part("corexy", [mot, gan, chain], mot, V(140,NOZ+112,-165));

/* Toolhead. Local origin: main-nozzle tip plane, midway between nozzles, on the nozzle axis */
const head = grp(0,NOZ,0,gantry);
const hb = grp(0,0,0,head);
edges(box(60,61,40, mat(0x30363d), 0,72.5,-14, hb), .5);
[-10.25,10.25].forEach((x,i) => { cyl(4.5,10, mat(i ? C.amber : C.steel,{m:.6}), x,108,-4,"y", hb); });
[-1,1].forEach(s => edges(box(8,22,24, mat(0x23282e), s*27,31,-2, hb), .4));                 // hotend cooling fans
const cover = exo(grp(0,0,0,head), 0,0,52);
edges(panel(64,84,13,15, mat(0x454d56), 0,64,30.5, cover), .5);
cyl(20,3, mat(0x14171a), 0,60,38.6,"z", cover); cyl(6,3.6, mat(C.steel,{m:.6}), 0,60,38.8,"z", cover);
for (let i=0;i<7;i++){ const b = box(2,13,1, mat(0x3a4148), 0,60,40.2, cover); b.rotation.z = i*Math.PI*2/7; b.translateY(11); }
box(34,9,2, mat(0xd9dee2), 0,98,38.4, cover);
const hcam = exo(grp(0,0,0,head), 20,0,10); box(13,10,10, mat(0x15181c), 27,24,30, hcam); cyl(2.6,2, mat(0x6fb6ff,{e:0x15324f}), 27,24,35.5,"z", hcam);
const ext = exo(grp(0,0,0,head), 0,0,26);
edges(box(30,36,18, mat(0x596370), -10.25,66,15, ext), .5);
const gears = [-7,7].map(dx => cyl(6.5,6, mat(C.amber,{m:.7,r:.3}), -10.25+dx,64,25.5,"z", ext));
cyl(14,15, mat(0x15181c,{m:.4}), -10.25,66,-1,"z", ext); cyl(5,3, mat(C.hot), -10.25,66,-9.5,"z", ext);
function hotend(parent){ const g = grp(0,0,0,parent);
  box(15,16,15, mat(C.steel,{m:.7,r:.3}), 0,30,0, g); for (let i=0;i<4;i++) box(17,1.2,17, mat(C.steel,{m:.7,r:.3}), 0,24+i*4,0, g);
  edges(box(17,18,17, mat(0x23282e,{r:.9}), 0,12,0, g), .4); [-5,0,5].forEach(dx => box(2.4,2.4,.6, mat(0xf2c230,{e:0x4a3a05}), dx,16,8.7, g));
  cyl(.9,4, mat(0xc9a24a,{m:.8,r:.3}), 0,2,0,"y", g, 3.4); return g; }
const hMainG = exo(grp(-10.25,0,0,head), 0,-34,0); hotend(hMainG);
const auxLift = grp(10.25,0,0,head); hotend(auxLift);
const blocker = edges(box(16,1.4,16, mat(0x101214,{r:.5}), 10.25,1.6,0, head), .9);
const swA = exo(grp(0,0,0,head), 0,0,-34);
edges(box(46,10,12, mat(0x3a4148), 0,30,-30, swA), .5);
const swGears = [[-7,5],[2,3.6]].map(a => cyl(a[1],4, mat(C.amber,{m:.6}), a[0],30,-22.5,"z", swA));
const lever = box(5,22,7, mat(C.hot,{r:.4,e:0x3a1204}), 6,15,-32, head);
const cutL = [-1,1].map(s => exo(box(4,12,18, mat(C.amber,{m:.4}), s*32,56,-6, head), s*16,0,0));
const tipGlow = add(new T.SphereGeometry(2.2,12,10), glow(C.main, 1), 0,0,0, head);
const A = {headMain:pt(head,-10.25,113,-4), headAux:pt(head,10.25,113,-4), headTop:pt(head,0,104,-22)};
part("mainnozzle", hMainG, hMainG, V(0,8,9)); part("auxnozzle", auxLift, auxLift, V(0,8,9)); part("flowblocker", blocker, blocker);
part("extruder", ext, ext, V(-10.25,84,24)); part("cutterL", cutL);
const pushBlock = edges(box(14,14,12, mat(C.hot,{r:.4,e:0x3a1204}), 90,NOZ+13,-184), .5);
part("switcher", [lever, swA, pushBlock], pushBlock, V(0,8,0));
part("toolhead", [hb, cover, hcam], head, V(0,106,36));
const stopper = grp(0,NOZ+56,-182); edges(box(22,18,26, mat(0x3a4148), 0,0,0, stopper), .5); cyl(3,14, mat(C.steel,{m:.7}), 0,0,18,"z", stopper);
part("cutter", stopper, stopper, V(0,10,14));

/* Heatbed, plate and Z axis */
const bed = grp(0,0,BEDZ);
const plate = exo(grp(0,0,0,bed), 0,46,0);
slab(257,257,5,1.2, mat(C.pei,{r:.9,m:.35}), 0,-1.2,0, plate); box(70,1.2,9, mat(C.pei,{r:.9,m:.35}), 0,-.6,132, plate);
edges(slab(266,266,8,6, mat(0x24282d), 0,-7.4,0, bed), .4);
[[-85,-75],[85,-75],[-85,75],[85,75]].forEach(a => box(12,.3,12, mat(0xe9edf0), a[0],-1.3,a[1], bed));   // camera markers
box(64,6,10, mat(0x3a4148), 0,-3,-138, bed); box(22,5,10, mat(C.amber,{m:.5}), 100,-3,-138, bed); box(8,3,60, mat(C.steel,{m:.7}), 137,-2.5,-50, bed);
edges(slab(300,240,10,8, mat(C.body2), 0,-17,0, bed), .3);
[[-160,138],[160,138],[0,-170]].forEach(a => { box(Math.abs(a[0]) ? 46 : 60, 10, Math.abs(a[0]) ? 30 : 76, mat(C.body2), a[0]*.9, -14, a[1] > 0 ? a[1] : a[1]+30, bed); cyl(10,14, mat(0x3a4148), a[0],-16,a[1],"y", bed); });
const bedGlow = add(new T.BoxGeometry(258,.6,258), glow(C.hot), 0,.5,0, plate);
part("bed", bed, bed, V(110,4,112));
const prt = grp(0,0,0,plate);
function grow(w,h,d,color,x,y0,z,main){ const g = new T.BoxGeometry(w,h,d); g.translate(0,h/2,0); const m = add(g, mat(color,{r:.6}), x,y0,z, prt); m.userData.h = h; m.userData.y0 = y0; m.userData.main = !!main; return m; }
const PRINTS = {
  arch:[grow(22,40,50,C.main,-42,0,0,1), grow(22,40,50,C.main,42,0,0,1), grow(60,40,44,C.sup,0,0,0), grow(106,16,50,C.main,0,40,0,1), grow(16,56,16,0x8d99a5,104,0,86)],
  bracket:[grow(96,8,60,C.main,0,0,0,1), grow(12,48,60,C.main,-42,8,0,1), grow(30,10,8,C.main,-22,8,-26,1), grow(30,10,8,C.main,-22,8,26,1)] };
let prtBits = PRINTS.arch, mainCol = C.main;
const primeLine = (() => { const g = new T.BoxGeometry(150,.5,1.6); g.translate(75,.25,0); return add(g, mat(C.main,{r:.6}), -75,0,118, prt); })();
const simFx = {heat:0, air:0, bed:0, extrude:false, prime:0};
function setPrint(name, color){ prtBits = PRINTS[name]; mainCol = color; const c = lin(color);
  Object.values(PRINTS).forEach(set => set.forEach(b => { if (b.userData.main) { b.material.color.copy(c); } })); primeLine.material.color.copy(c); }
part("print", prt, prt, V(0,58,0));
const zs = grp(), zRear = [];
[[-160,138+BEDZ,-1],[160,138+BEDZ,1],[0,-170+BEDZ,0]].forEach(a => { const s1 = cyl(5,292, mat(C.steel,{m:.8,r:.35}), a[0],166,a[1],"y", zs),
  s2 = cyl(4,292, mat(C.steel,{m:.9,r:.2}), a[0] + (a[2] ? -a[2]*20 : 24),166,a[1],"y", zs); if (!a[2]) zRear.push(s1, s2); });
box(42,30,42, mat(0x15181c,{m:.3}), 120,34,-150, zs);
part("zaxis", zs, zs, V(160,300,150));

/* Adaptive airflow units, filter, wiper, camera */
const heater = exo(grp(-184,200,-10), -85,0,0);
edges(box(20,200,170, mat(0x3b4148), 0,0,0, heater), .5); for (let i=0;i<7;i++) box(1,3,60, mat(0x15181c), 10.5,-80+i*7,40, heater);
box(1,10,6, mat(0x7fe3ff,{e:0x1a5a70}), 10.6,60,70, heater);
const heatGlow = add(new T.BoxGeometry(1,52,66), glow(C.hot), 11.2,-59,40, heater);
part("heater", heater, heater, V(11,40,0));
const rfan = grp();
const rf1 = exo(grp(184,230,-20,rfan), 85,0,0); edges(box(20,150,130, mat(0x3b4148), 0,0,0, rf1), .5); for (let i=0;i<8;i++) box(1,3,70, mat(0x15181c), -10.5,-30+i*7,0, rf1);
const rf2 = exo(grp(118,250,-180,rfan), 0,0,-58); edges(box(78,140,32, mat(0x4a535c), 0,0,0, rf2), .5); for (let i=0;i<12;i++) box(62,2,1, mat(0x15181c), 0,-55+i*10,16.5, rf2);
part("rfan", rfan, rf1, V(-11,50,0));
const purgeIn = grp(-66,NOZ-13,-162); edges(box(56,22,26, mat(0x3b4148), 0,0,0, purgeIn), .5); [-8,8].forEach(x => box(8,3,12, mat(0x8a2b1f), x+16,10,2, purgeIn)); box(20,2,18, mat(C.steel,{m:.6}), -14,11.5,0, purgeIn);
const camG = exo(grp(-150,430,172), 0,0,60); edges(box(34,16,20, mat(C.silver,{m:.5,r:.35}), 0,0,0, camG), .5); cyl(5,3, mat(0x6fb6ff,{e:0x15324f}), 6,-2,-11,"z", camG);
const led = add(new T.BoxGeometry(4,4,170), glow(0xfff6dd, 1), 190,432,0); led.userData.part = "camera"; reg.camera = {meshes:[led]};
part("camera", camG, camG, V(0,10,0));

/* Rear panel hardware. Positions and face sizes are scaled from the user manual's rear-view drawing */
const REAR = -250;                                   // exploded offset for rear hardware
const auxE = exo(grp(-94,415,-229), 0,0,REAR);
edges(slab(56,50,10,97, mat(C.silver,{m:.35,r:.45}), 0,-48.5,0, auxE), .5); for (let i=0;i<4;i++) box(2,30,1, mat(0x5b6570), -15+i*10,-10,-25.4, auxE);
cyl(5,8, mat(C.amber,{m:.6}), -22,40,-8,"x", auxE);
A.auxIn = pt(auxE, 0,-50,0); A.auxOut = pt(auxE, -30,40,-8);
part("auxextruder", auxE, auxE, V(0,50,-26));
const buffer = exo(grp(26,288,-219), 0,0,REAR);
edges(box(93,64,30, mat(0x30363d), 0,0,0, buffer), .5);
[13,-13].forEach(y => { box(40,11,1, mat(C.amber,{e:0x5a2c05}), 6,y,-15.4, buffer); box(26,3,1, mat(0xd9dee2), -30,y,-15.4, buffer);
  [48,-48].forEach(x => cyl(3.6,6, mat(C.steel,{m:.6}), x,y,0,"x", buffer)); });
[-14,14].forEach(x => box(12,5,8, mat(0x0d0f11), x,33,0, buffer));
A.bufInU = pt(buffer,50,13,0); A.bufInL = pt(buffer,50,-13,0); A.bufOutU = pt(buffer,-50,13,0); A.bufOutL = pt(buffer,-50,-13,0);
part("buffer", buffer, buffer, V(0,34,-16));
const exh = exo(grp(38,183,-223), 0,0,REAR);
edges(panel(148,131,14,38, mat(0x596370), 0,0,0, exh), .5); box(95,95,2, mat(0x15181c), -23,0,-19.6, exh); cyl(38,3, mat(0x2b3036), -23,0,-21,"z", exh);
for (let i=0;i<6;i++){ box(95,2,2, mat(0x8794a0), -23,-40+i*16,-22.6, exh); box(2,95,2, mat(0x8794a0), -63+i*16,0,-22.6, exh); }
part("exhaust", exh, exh, V(0,66,-20));
const chute = exo(grp(-66,200,-219), 0,0,REAR); edges(panel(53,98,8,30, mat(0x3b4148), 0,0,0, chute), .5); box(40,4,22, mat(0x0d0f11), 0,-49.5,0, chute);
part("purge", [purgeIn, chute], chute, V(0,50,-16));
const rearBits = exo(grp(0,0,0), 0,0,-110);
box(32,46,6, mat(0x0d0f11), 126,62,-205, rearBits); [360,127].forEach(y => edges(box(44,20,10, mat(C.body2), 132,y,-207, rearBits), .4));
[[-157,467],[-135,441]].forEach(a => cyl(6,10, mat(C.steel,{m:.6}), a[0],a[1],-206,"z", rearBits));
A.brMain = pt(rearBits,-157,467,-212); A.brAux = pt(rearBits,-135,441,-212); A.inMain = pt(rearBits,-157,465,-190); A.inAux = pt(rearBits,-135,441,-190);
part("enclosure", rearBits);

/* Spool: 200 mm across, 66 mm wide. The holder arm is approximated */
function spool(color, parent, x, y, z){ const g = grp(x,y,z,parent), s = grp(0,0,0,g); s.rotation.z = Math.PI/2;
  cyl(86,56, mat(color,{r:.5}), 0,0,0,"y", s); [-31,31].forEach(o => cyl(100,4, mat(0x23282e,{a:.82}), 0,o,0,"y", s));
  cyl(27,66, mat(0x111316), 0,0,0,"y", s); for (let i=0;i<3;i++){ const b = box(8,67,30, mat(0x2f353c), 0,0,0, s); b.rotation.y = i*Math.PI*2/3; b.translateZ(46); }
  return g; }
const extG = exo(grp(0,0,0), 150,0,-70);
const extSp = spool(C.sup, extG, 246,362,-226);
cyl(13,190, mat(C.body2), 201,362,-226,"x", extG); cyl(17,6, mat(C.body2), 293,362,-226,"x", extG);          // holder arm and end stop
cyl(6,96, mat(C.body2), 196,464,-216,"x", extG); cyl(4,12, mat(C.steel,{m:.6}), 146,464,-216,"x", extG);    // filament guide above the spool
tube([V(246,448,-226), V(245,459,-221), V(242,464,-216)], 1.1, mat(C.sup), extG);
A.spool = pt(extG, 140,464,-216);
part("extspool", extG, extG, V(284,447,-226));

/* AMS 2 Pro: 372 × 280 × 226 mm, standing on the top glass */
const ams = grp(0,478,-25);
edges(asShell(slab(372,280,22,104, mat(0x3a4148,{a:.62}), 0,0,0, ams), .1), .5);
const lid = exo(grp(0,0,0,ams), 0,175,0);
(function(){ const s = new T.Shape(); s.moveTo(140,104); s.lineTo(140,180); s.quadraticCurveTo(140,226,96,226); s.lineTo(-20,226); s.quadraticCurveTo(-140,226,-140,104); s.lineTo(140,104);
  const g = new T.ExtrudeGeometry(s, {depth:364, bevelEnabled:false, curveSegments:14}); g.rotateY(Math.PI/2); g.translate(-182,0,0);
  edges(asShell(add(g, mat(C.glass,{a:.2,r:.1}), 0,0,0, lid), .04), .7); })();
const SX = [-139.5,-46.5,46.5,139.5], amsSpools = [];
const spoolG = exo(grp(0,0,0,ams), 0,100,0), feedG = exo(grp(0,0,0,ams), 0,0,70), hubG = exo(grp(0,0,0,ams), 0,0,-70), dryG = grp(0,0,0,ams);
SX.forEach((x,i) => { amsSpools.push(spool(SPOOLC[i], spoolG, x,122,-5));
  [-42,42].forEach(z => cyl(7,60, mat(C.steel,{m:.6,r:.4}), x,26,z-5,"x", spoolG));
  edges(box(34,34,40, mat(0x4a535c), x,50,112, feedG), .5); cyl(3,9, mat(0xf4f4f1), x,71,100,"y", feedG, 7); box(8,3,1, mat(0xffffff,{e:0x888888}), x,60,132.4, feedG); });
[-93,93].forEach(x => box(2,70,70, mat(0x2d6a4f), x,62,-5, spoolG));        // RFID coils
edges(box(72,30,34, mat(C.teal,{e:0x083036}), 0,36,-118, hubG), .5); cyl(13,26, mat(0x15181c,{m:.4}), 50,36,-118,"x", hubG); cyl(5,10, mat(C.steel,{m:.6}), 0,40,-140,"z", hubG);
A.amsOut = pt(hubG, 0,40,-146);
const dryGlows = [];
[-126,126].forEach(x => { edges(box(84,22,150, mat(0x4a535c), x,14,-10, dryG), .4); cyl(22,3, mat(0x15181c), x,26.5,-50,"y", dryG); dryGlows.push(add(new T.BoxGeometry(70,1.5,60), glow(C.hot), x,26,20, dryG)); });
box(46,3,26, mat(C.teal), 60,1.5,70, dryG); box(34,18,3, mat(C.teal), 120,56,-139.5, dryG);
[-93,93].forEach(x => box(56,18,26, mat(0xe7c94a), x,92,-118, dryG));         // desiccant
add(new T.BoxGeometry(28,12,2), glow(0x7fe3ff, 1), 0,58,140.5, dryG).userData.part = "dryer";
const amsTubes = SX.map((x,i) => tube([V(0,0,0),V(0,1,0)], 2, mat(0xd7dde2), ams)), strands = SX.map((x,i) => tube([V(0,0,0),V(0,1,0)], 1.1, mat(SPOOLC[i]), ams));
part("spools", [spoolG, ...strands]); reg.spools.anchor = {o:spoolG, v:V(-139.5,226,-5)};
part("feeders", [feedG, ...amsTubes], feedG, V(46.5,70,130)); part("hub", hubG, hubG, V(0,54,-136)); part("dryer", dryG, dryG, V(126,28,60));
part("ams", ams, ams, V(170,150,138));

/* PTFE tubes follow their end points, so they stretch in the exploded view */
const mTube = () => mat(C.ptfe,{a:.78,r:.4});
const tubes = Array.from({length:6}, () => tube([V(0,0,0),V(0,1,0)], 2.3, mTube()));
tubes[2].material.color.copy(lin(0x8c959e));                         // the 555 mm main tube is grey, the others white
part("ptfe", tubes, buffer, V(-70,20,-20));
const L = (a,b,t,ox,oy,oz) => V(a.x+(b.x-a.x)*t+(ox||0), a.y+(b.y-a.y)*t+(oy||0), a.z+(b.z-a.z)*t+(oz||0));
const O = (a,x,y,z) => V(a.x+x, a.y+y, a.z+z);
function routes(){ const p = {}; for (const k in A) p[k] = wp(A[k]);
  const inside = (a,h) => [a, O(a,10,2,28), L(a,h,.55,0,14,0), O(h,0,30,-8), h];
  return [
    [p.amsOut, O(p.amsOut,0,-4,-40), L(p.amsOut,p.bufInU,.7,18,0,-34), O(p.bufInU,26,6,-6), p.bufInU],          // 0 AMS → buffer upper inlet
    [p.bufOutU, O(p.bufOutU,-24,4,-14), L(p.bufOutU,p.brMain,.5,-18,0,-44), O(p.brMain,0,-12,-26), p.brMain],  // 1 buffer → main bracket
    [...inside(p.inMain, p.headMain)],                                                                           // 2 bracket → main inlet
    [p.spool, L(p.spool,p.bufInL,.35,0,0,-44), L(p.spool,p.bufInL,.8,24,-4,-26), O(p.bufInL,24,-4,-6), p.bufInL], // 3 spool → buffer lower inlet
    [p.bufOutL, O(p.bufOutL,-22,-2,-16), L(p.bufOutL,p.auxIn,.5,-6,-22,-26), O(p.auxIn,0,-24,-2), p.auxIn],    // 4 buffer → auxiliary extruder
    [p.auxOut, O(p.auxOut,-10,6,0), O(p.brAux,2,10,-22), p.brAux, ...inside(p.inAux, p.headAux)]               // 5 extruder → right inlet
  ]; }
const amsLocal = i => { const x = SX[i], e = S.ex; return {
  strand:[V(x,60+100*e,60), V(x,62+50*e,84+35*e), V(x,76,100+70*e)],
  tube:[V(x,40,100+70*e), V(x,22,60+40*e), V(x*.6,20,-30), V(x*.22,28,-96-50*e), V(0,36,-112-70*e), V(0,40,-146-70*e)] }; };

/* Air tint and moving markers */
const air = add(new T.BoxGeometry(336,360,356), new T.MeshBasicMaterial({color:lin(C.teal), transparent:true, opacity:0, depthWrite:false}), 0,250,0);
function flow(n, color, kind, size){ const g = new T.Group(); scene.add(g); g.visible = false;
  const geo = kind === "arrow" ? new T.ConeGeometry(size, size*2.8, 10) : new T.SphereGeometry(size, 12, 10); if (kind === "arrow") geo.rotateX(Math.PI/2);
  const m = new T.MeshBasicMaterial({color:lin(color)}), it = []; for (let i=0;i<n;i++){ const o = new T.Mesh(geo, m); g.add(o); it.push(o); }
  const p = V(0,0,0), tg = V(0,0,0);
  return {g, m, set(pts, phase, closed){ const c = new T.CatmullRomCurve3(pts, !!closed, "centripetal");
    it.forEach((o,i) => { const u = (((i/n + phase) % 1) + 1) % 1; c.getPointAt(u, p); o.position.copy(p); if (kind === "arrow"){ c.getTangentAt(u, tg); o.lookAt(p.x+tg.x, p.y+tg.y, p.z+tg.z); } }); g.visible = true; }}; }
const fMain = flow(30, C.main, "bead", 4), fAux = flow(24, C.teal, "bead", 4), fAir1 = flow(14, C.teal, "arrow", 9), fAir2 = flow(14, C.teal, "arrow", 9), fAms = flow(12, C.main, "bead", 4), fDry = flow(10, C.hot, "arrow", 6);

const allMeshes = []; root.traverse(o => { if (o.isMesh) allMeshes.push(o); });
const setOf = id => GROUPS[id] || [id];
function boxOf(id){ const b = new T.Box3(); setOf(id).forEach(k => reg[k] && reg[k].meshes.forEach(m => { if (m.material.opacity !== 0 || !m.material.transparent) b.expandByObject(m); })); return b; }

/* Labels */
const LBASE = ["ams","screen","usb","toolhead","bed","corexy","switcher","auxextruder","buffer","exhaust","extspool","purge"];
const LEX = ["enclosure","frame","zaxis","heater","rfan","camera","extruder","mainnozzle","auxnozzle","flowblocker","cutter","spools","feeders","hub","dryer"];
const REARL = {auxextruder:1, buffer:1, exhaust:1, purge:1}, FRONTL = {screen:1, usb:1};
const LABELS = [...LBASE, ...LEX].filter(id => reg[id] && reg[id].anchor);
const labEls = LABELS.map(id => { const b = document.createElement("button"); b.className = "lab"; b.dataset.p = id; b.innerHTML = `<i></i><b>${esc(PARTS[id].n)}</b>`; b.setAttribute("aria-label", PARTS[id].n);
  b.addEventListener("click", () => selectPart(id, !iso)); $("#labels").appendChild(b); return b; });

/* ───────────────────────── State ───────────────────────── */
const S = {tx:-60, gz:-40, h:75, ph:56, aux:0, door:0, xray:0, ex:0, mode:"idle", t:0, sub:{climate:"cool", ams:"feed"}};
const G = {tx:-60, gz:-40, h:75, ph:56, aux:0, door:0, xray:0, ex:0};
let labelsOn = true, autoRot = !matchMedia("(prefers-reduced-motion: reduce)").matches, hi = [], isoSet = null;
const cam = {th:.65, ph:1.12, r:2000, t:V(0,350,0)}; let goal = null;
function fly(v){ if (!v) return; const t = v.t === "head" ? wp(head).add(V(0,45,0)) : V(v.t[0],v.t[1],v.t[2]); let th = v.th; while (th - cam.th > Math.PI) th -= 2*Math.PI; while (th - cam.th < -Math.PI) th += 2*Math.PI;
  goal = {th, ph:v.ph, r:v.r, t}; autoRot = false; }
function flyFit(id){ root.updateMatrixWorld(true); const b = boxOf(id); if (b.isEmpty()) return; const c = b.getCenter(V(0,0,0)), rad = b.getSize(V(0,0,0)).length()/2;
  goal = {th:cam.th, ph:Math.min(cam.ph, 1.2), r:Math.max(160, rad / Math.sin(16*Math.PI/180) * 1.15), t:c}; autoRot = false; }
const setTog = (id, on) => $(id).setAttribute("aria-pressed", !!on);
function setXray(on){ G.xray = on ? 1 : 0; setTog("#t-xray", on); }
function setDoor(on){ G.door = on ? 1 : 0; setTog("#t-door", on); }
function setEx(v){ G.ex = Math.max(0, Math.min(1, v)); setTog("#t-ex", G.ex > .02); $("#ex-range").value = Math.round(G.ex*100); if (G.ex > .02 && S.mode !== "idle") setMode("idle"); }
function setIso(on){ iso = !!on && selected !== "overview"; isoSet = iso ? new Set(setOf(selected)) : null; setTog("#t-iso", iso); if (iso) highlight([]); if (iso && S.mode !== "idle") setMode("idle"); renderDetail(); if (iso) flyFit(selected); }
function highlight(ids){
  hi.forEach(id => reg[id] && reg[id].meshes.forEach(m => { if (m.material.emissive && m.userData.e0) m.material.emissive.copy(m.userData.e0); }));
  hi = ids.filter(id => reg[id]);
  hi.forEach(id => reg[id].meshes.forEach(m => { if (m.material.emissive && !m.userData.e0) m.userData.e0 = m.material.emissive.clone(); })); }
function selectPart(id, move){
  if (!PARTS[id]) return; selected = id; showTab("parts");
  if (iso) { if (id === "overview") { iso = false; isoSet = null; setTog("#t-iso", false); } else isoSet = new Set(setOf(id)); }
  renderDetail(); highlight(id === "overview" || iso ? [] : setOf(id));
  if (iso) { flyFit(id); return; }
  if (move) { const p = PARTS[id]; if (S.ex > .3) flyFit(id); else { if (p.xray !== undefined) setXray(p.xray); else if (id === "overview") setXray(false); fly(p.view); } } }

const CAP = {n:$("#cap-n"), t:$("#cap-t"), box:$("#caption")}; let capKey = "";
function caption(n, t){ const k = n + t; if (k === capKey) return; capKey = k; CAP.n.textContent = n; CAP.t.textContent = t; CAP.box.classList.toggle("show", !!t); }
const flows = [fMain,fAux,fAir1,fAir2,fAms,fDry];
function setMode(m){
  S.mode = m; S.t = 0; flows.forEach(f => f.g.visible = false); caption("", "");
  document.querySelectorAll("#pane-mech .card").forEach(c => { const on = c.dataset.scene === m; c.classList.toggle("on", on); c.querySelector(".play").textContent = on ? "Stop" : "Play in model"; });
  if (m === "idle"){ Object.assign(G, {tx:-60, gz:-40, h:75, ph:56, aux:0}); Object.assign(simFx, {heat:0, air:0, bed:0, extrude:false, prime:0}); setPrint("arch", C.main); drawScreen(); return; }
  highlight([]); autoRot = false; setDoor(false); G.ex = 0; setTog("#t-ex", false); $("#ex-range").value = 0;
  if (iso) { iso = false; isoSet = null; setTog("#t-iso", false); renderDetail(); }
  setXray(true);
  if (m === "print") fly({th:.55,ph:1.05,r:1250,t:[0,310,0]});
  if (m === "switch"){ G.h = 24; G.ph = 24; fly({th:2.95,ph:1.4,r:560,t:[50,NOZ+6,-90]}); }
  if (m === "paths"){ G.h = 75; G.ph = 56; fly({th:2.55,ph:.98,r:1900,t:[0,420,-80]}); }
  if (m === "climate"){ G.h = 110; G.ph = 56; fly({th:.85,ph:1.12,r:1650,t:[0,270,-20]}); }
  if (m === "ams") fly({th:.6,ph:.95,r:900,t:[0,590,-25]}); }

/* ───────────────────────── Animation ───────────────────────── */
const amsWorld = i => { const p = amsLocal(i); return [...p.strand, ...p.tube].map(v => ams.localToWorld(v)); };
function drawAir(kind, t){
  if (kind === "cool"){ fAir1.m.color.copy(lin(C.teal)); fAir2.m.color.copy(lin(C.teal)); air.material.color.copy(lin(C.teal));
    fAir1.set([V(280,36,10),V(200,40,10),V(180,150,-10),V(170,235,-20),V(80,255,0),V(0,250,-80),V(30,190,-190),V(36,183,-260),V(36,183,-360)], t*.1);
    fAir2.set([V(-280,36,10),V(-200,40,10),V(-178,90,10),V(-170,140,30),V(-70,250,10),V(-10,240,-90),V(40,180,-190),V(40,178,-260),V(40,178,-360)], t*.1 + .04);
  } else { fAir1.m.color.copy(lin(C.hot)); fAir2.m.color.copy(lin(C.hot)); air.material.color.copy(lin(C.hot));
    fAir1.set([V(-168,140,30),V(-60,150,60),V(60,220,60),V(-20,330,-20),V(-150,290,-40)], t*.1, true);
    fAir2.set([V(118,250,-160),V(150,250,-90),V(168,230,-20),V(90,170,40),V(20,150,-80),V(90,200,-150)], t*.1 + .05, true); } }
const sm = (a,b,x) => { x = Math.min(1, Math.max(0, (x-a)/(b-a))); return x*x*(3-2*x); };
function kf(t, k){ if (t <= k[0][0]) return k[0][1]; for (let i=1;i<k.length;i++) if (t <= k[i][0]) return k[i-1][1] + (k[i][1]-k[i-1][1]) * sm(k[i-1][0], k[i][0], t); return k[k.length-1][1]; }
let prevTx = S.tx, prevGz = S.gz, tubeKey = "", amsKey = "";
function step(dt, now){
  const k = 1 - Math.exp(-dt*7); S.t += dt; const t = S.t; let wig = 0;
  if (S.mode === "print"){ const u = t % 24;
    if (u < 4){ G.tx = 105*Math.sin(u/4*Math.PI*2); G.gz = 5; G.h = 1; G.ph = .5; caption("X", "Both belt motors turn the same way, so the toolhead travels left and right."); }
    else if (u < 8){ G.tx = 0; G.gz = 5 + 100*Math.sin((u-4)/4*Math.PI*2); G.h = 1; G.ph = .5; caption("Y", "The motors turn against each other, so the toolhead travels front to back."); }
    else { const q = (u-8)/16; G.h = 1 + q*56; G.ph = G.h; G.tx = 50*Math.sin(u*3.3); G.gz = BEDZ + 22*Math.sin(u*1.7); caption("Z", "The toolhead draws a layer, then the bed drops by one layer height and the part grows upward."); }
    G.aux = 0;
  } else if (S.mode === "switch"){ const u = t % 16;
    G.tx = kf(u, [[0,-32],[3,-32],[4.5,74.5],[5.5,86.5],[7,-10],[10,-10],[11.5,105.5],[12.5,93.5],[14,-32],[16,-32]]);
    G.gz = kf(u, [[0,BEDZ],[3,BEDZ],[4.5,-150],[5.5,-150],[7,BEDZ],[10,BEDZ],[11.5,-150],[12.5,-150],[14,BEDZ],[16,BEDZ]]);
    G.aux = kf(u, [[0,0],[4.5,0],[5.5,1],[11.5,1],[12.5,0],[16,0]]);
    if (u < 3 || (u > 7 && u < 10) || u > 14) wig = 1;
    if (u < 3 || u > 14) caption("1", "Seen from behind, with the rear-panel parts hidden. The main nozzle prints the part. The auxiliary nozzle is raised and the black flow blocker covers it.");
    else if (u < 4.5) caption("2", "The toolhead drives to the push block.");
    else if (u < 5.5) caption("3", "The lever taps the block. Gears lower the auxiliary nozzle and swing the flow blocker under the main nozzle.");
    else if (u < 7) caption("4", "The bed drops about 4 mm and the head returns for a short prime.");
    else if (u < 10) caption("5", "The auxiliary nozzle prints the white support at up to 200 mm/s.");
    else if (u < 11.5) caption("6", "Back to the push block, this time from the other side.");
    else if (u < 12.5) caption("7", "A second tap raises the auxiliary nozzle and moves the blocker back.");
    else caption("8", "The main nozzle carries on with the part.");
  } else if (S.mode === "paths" || S.mode === "climate"){ G.tx = 60*Math.sin(t*.9); G.gz = BEDZ + 40*Math.sin(t*.6); G.aux = 0; }
  else if (S.mode === "sim" && typeof simStep === "function") simStep(dt, now);
  const fast = S.mode === "switch" || S.mode === "sim";
  for (const key of ["tx","gz","h","ph","aux"]) S[key] += (G[key] - S[key]) * (fast ? Math.min(1, k*2.5) : k);
  for (const key of ["door","xray","ex"]) S[key] += (G[key] - S[key]) * (1 - Math.exp(-dt*5));
  const e = S.ex < .002 ? 0 : S.ex;
  const tx = S.tx + (wig ? 9*Math.sin(now*.011) : 0), gz = S.gz + (wig ? 7*Math.sin(now*.007) : 0);

  EXL.forEach(x => x.o.position.copy(x.b).addScaledVector(x.d, e));
  gantry.position.z = gz; head.position.set(tx, NOZ, 250*e);
  auxLift.position.y = 3.5 - 7.5*S.aux - 34*e;
  blocker.position.set(10.25 - 20.5*S.aux, 1.6 - 3*S.aux - 54*e, 0);
  lever.position.set(6 - 12*S.aux, 15, -32 - 34*e); swGears.forEach((g,i) => g.rotation.y = (i ? -1 : 1)*S.aux*2.4);
  const act = S.aux > .5; tipGlow.position.set(act ? 10.25 : -10.25, act ? -4 : 0, 0); tipGlow.material.color.copy(lin(act ? 0xffffff : mainCol));
  tipGlow.visible = S.mode === "print" ? (S.t % 24) > 8 : S.mode === "switch" ? !!wig : S.mode === "sim" ? simFx.extrude : false;
  bed.position.y = NOZ - S.h - 4*S.aux;
  Object.values(PRINTS).forEach(set => set.forEach(b => { b.scale.y = Math.min(1, Math.max(.0001, (S.ph - b.userData.y0) / b.userData.h)); b.visible = set === prtBits && S.ph > b.userData.y0 + .05; }));
  primeLine.scale.x = Math.max(.0001, simFx.prime); primeLine.visible = simFx.prime > .01;
  const dx = tx - prevTx, dz = gz - prevGz; prevTx = tx; prevGz = gz; pulleys[0].rotation.y += (dx + dz)*.05; pulleys[1].rotation.y += (dx - dz)*.05;
  if (S.mode === "print" && (S.t % 24) > 8) gears.forEach((g,i) => g.rotation.y += (i ? -1 : 1)*dt*3);
  ams.position.y = 478 + 330*e; door.rotation.y = -S.door*1.9;
  shell.forEach(s => { const o = s.a0 + (s.ax - s.a0)*S.xray; s.m.opacity = o; s.m.depthWrite = o > .6; });
  const rearOn = S.mode !== "switch"; [exh, auxE, buffer, chute, extG, rf2, stopper, purgeIn, ...zRear, tubes[0], tubes[1], tubes[3], tubes[4]].forEach(o => o.visible = rearOn);

  root.updateMatrixWorld(true);
  const key = tx.toFixed(1) + "|" + gz.toFixed(1) + "|" + e.toFixed(3);
  if (key !== tubeKey){ tubeKey = key; const R = routes(); tubes.forEach((m,i) => retube(m, R[i], 2.3));
    const a = V(-105,436,-168), h = wp(A.headTop); retube(chain, [a, O(a,20,6,40), L(a,h,.6,0,26,0), O(h,0,24,-4), h], 6); }
  const ak = e.toFixed(3);
  if (ak !== amsKey){ amsKey = ak; SX.forEach((x,i) => { const p = amsLocal(i); retube(strands[i], p.strand, 1.1); retube(amsTubes[i], p.tube, 2); }); }

  if (S.mode === "paths"){ const R = routes();
    fMain.set([...amsWorld(0), ...R[0].slice(1), ...R[1], ...R[2]], t*.06); fAux.set([...R[3], ...R[4], wp(A.auxOut), ...R[5].slice(1)], t*.07);
    amsSpools[0].children[0].rotation.x -= dt*.6; extSp.children[0].rotation.x -= dt*.6; gears.forEach((g,i) => g.rotation.y += (i ? -1 : 1)*dt*3);
    caption("→", "Orange: AMS feeder, hub, upper buffer channel, main extruder. Teal: external spool, lower buffer channel, rear extruder, right hotend."); }
  let heatT = 0, airT = 0;
  if (S.mode === "climate"){
    drawAir(S.sub.climate, t);
    if (S.sub.climate === "cool"){ airT = .05; caption("Cool", "Outside air enters at the side intakes. The fans on both walls blow it across the print, and the exhaust fan sends it out the back."); }
    else { airT = .09; heatT = 1; caption("Heat", "No outside air. The left unit heats and circulates the chamber air, up to 65 °C, while the right fan passes it through the filter."); } }
  let bedT = heatT;
  if (S.mode === "sim"){ heatT = simFx.heat; airT = simFx.air; bedT = simFx.bed; }
  air.material.opacity += (airT - air.material.opacity)*k;
  heatGlow.material.opacity += (heatT*.9 - heatGlow.material.opacity)*k; bedGlow.material.opacity += (bedT*.3 - bedGlow.material.opacity)*k;
  let dryT = 0;
  if (S.mode === "ams"){
    if (S.sub.ams === "feed"){ const u = t % 12, a = u < 6 ? 0 : 2, back = (u % 6) > 4, ph = back ? -(u % 6 - 4)*.35 : (u % 6)*.16;
      fAms.m.color.copy(lin(SPOOLC[a])); fAms.set([...amsWorld(a), ...routes()[0].slice(1)], ph); amsSpools[a].children[0].rotation.x += (back ? 2.2 : -1)*dt;
      caption(back ? "←" : "→", back ? "Filament change: the feeder rewinds the strand onto its spool so the hub is clear." : "The front feeder pushes filament under the spools to the hub, and the hub motor pushes it on to the printer.");
    } else { const y = ams.position.y, z = ams.position.z; dryT = 1;
      fDry.set([V(60,y-30,z+70),V(60,y+20,z+60),V(-40,y+150,z+40),V(40,y+205,z-30),V(110,y+120,z-110),V(120,y+56,z-150),V(120,y+56,z-240)], t*.12);
      amsSpools.forEach(s => s.children[0].rotation.x = Math.floor(t/1.5)*Math.PI/6 + sm(0,.4,(t % 1.5))*Math.PI/6);
      caption("65 °C", "Heaters warm the bay, the bottom vent lets air in and the rear vent lets moist air out. The spools turn in 30° steps."); } }
  fAms.g.visible = S.mode === "ams" && S.sub.ams === "feed"; fDry.g.visible = S.mode === "ams" && S.sub.ams === "dry";
  dryGlows.forEach(g => g.material.opacity += (dryT*.9 - g.material.opacity)*k);

  const pulse = .35 + .25*Math.sin(now*.005);
  hi.forEach(id => reg[id].meshes.forEach(m => { if (m.material.emissive) m.material.emissive.copy(ACC).multiplyScalar(pulse); }));
  allMeshes.forEach(m => { const want = !isoSet || isoSet.has(m.userData.part); if (!want) { m.visible = false; m.userData.hid = 1; } else if (m.userData.hid) { m.visible = true; m.userData.hid = 0; } });
  if (isoSet) tipGlow.visible = false;

  if (goal){ const c = 1 - Math.exp(-dt*4.5); cam.th += (goal.th-cam.th)*c; cam.ph += (goal.ph-cam.ph)*c; cam.r += (goal.r-cam.r)*c; cam.t.lerp(goal.t, c);
    if (Math.abs(goal.th-cam.th) + Math.abs(goal.ph-cam.ph) + Math.abs(goal.r-cam.r)/900 + cam.t.distanceTo(goal.t)/400 < .004) goal = null; }
  else if (autoRot) cam.th += dt*.1;
  const sp = Math.sin(cam.ph); camera.position.set(cam.t.x + cam.r*sp*Math.sin(cam.th), cam.t.y + cam.r*Math.cos(cam.ph), cam.t.z + cam.r*sp*Math.cos(cam.th)); camera.lookAt(cam.t);
}

const pv = V(0,0,0), LB = $("#labels");
function placeLabels(w, h){ const behind = camera.position.z < -120, exOn = S.ex > .5; LB.classList.toggle("compact", exOn);
  if (S.mode === "idle") caption(exOn && !isoSet ? "i" : "", exOn && !isoSet ? "Each dot is a part. Point at a dot or select it to see its name; drag the slider to close the machine up again." : "");
  labEls.forEach((el, i) => { const id = LABELS[i], a = reg[id].anchor;
    let ok = labelsOn && S.mode === "idle";
    if (ok && isoSet) ok = false;
    if (ok && !exOn) ok = LBASE.includes(id) && !(REARL[id] && !behind) && !(FRONTL[id] && behind) && !(id === "switcher" && S.xray < .5);
    if (!ok) { el.style.display = "none"; return; }
    pv.copy(a.v); a.o.localToWorld(pv); pv.project(camera);
    if (pv.z > 1 || Math.abs(pv.x) > 1.05 || Math.abs(pv.y) > 1.05) { el.style.display = "none"; return; }
    el.style.display = "flex"; el.style.left = ((pv.x*.5+.5)*w).toFixed(1) + "px"; el.style.top = ((-pv.y*.5+.5)*h).toFixed(1) + "px"; }); }

/* Sizes measured from the model at rest, for parts with no published figure */
step(0, 0); root.updateMatrixWorld(true);
Object.keys(PARTS).forEach(id => { if (id === "overview" || !reg[setOf(id)[0]]) return; const s = boxOf(id).getSize(V(0,0,0)); SIZE[id] = [Math.round(s.x), Math.round(s.z), Math.round(s.y)]; });

/* ───────────────────────── Input ───────────────────────── */
if (renderer){
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.outputEncoding = T.sRGBEncoding; renderer.setClearColor(0x000000, 0);
  const el = renderer.domElement; stage.insertBefore(el, stage.firstChild);
  el.setAttribute("role", "img"); el.setAttribute("aria-label", "Interactive 3D model of the Bambu Lab X2D with an AMS 2 Pro on top");
  let W = 1, H = 1;
  const resize = () => { W = stage.clientWidth || 1; H = stage.clientHeight || 1; renderer.setSize(W, H, false); camera.aspect = W/H; camera.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(stage); resize();
  const ptrs = new Map(); let moved = 0, pinch = 0; const right = V(0,0,0), up = V(0,0,0);
  function pan(dx, dy){ camera.matrixWorld.extractBasis(right, up, pv); const s = cam.r*.0011; cam.t.addScaledVector(right, -dx*s).addScaledVector(up, dy*s); }
  el.addEventListener("pointerdown", e => { el.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, {x:e.clientX, y:e.clientY}); moved = 0; goal = null; autoRot = false; pinch = 0; });
  el.addEventListener("pointermove", e => { const p = ptrs.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (ptrs.size === 1){ if ((e.buttons & 2) || e.shiftKey) pan(dx, dy); else { cam.th -= dx*.006; cam.ph = Math.min(1.55, Math.max(.15, cam.ph - dy*.005)); } }
    else if (ptrs.size === 2){ const a = [...ptrs.values()], d = Math.hypot(a[0].x-a[1].x, a[0].y-a[1].y); if (pinch) cam.r = Math.min(5200, Math.max(120, cam.r * pinch / d)); pinch = d; pan(dx*.5, dy*.5); } });
  const upH = e => { if (ptrs.size === 1 && moved < 6 && e.type === "pointerup") pick(e); ptrs.delete(e.pointerId); pinch = 0; };
  el.addEventListener("pointerup", upH); el.addEventListener("pointercancel", upH);
  el.addEventListener("wheel", e => { e.preventDefault(); goal = null; autoRot = false; cam.r = Math.min(5200, Math.max(120, cam.r * Math.exp(e.deltaY*.0011))); }, {passive:false});
  el.addEventListener("contextmenu", e => e.preventDefault());
  const ray = new T.Raycaster(), nd = new T.Vector2(), ALIAS = {cutterL:"cutter"};
  function pick(e){ const r = el.getBoundingClientRect(); nd.set((e.clientX-r.left)/r.width*2-1, -(e.clientY-r.top)/r.height*2+1); ray.setFromCamera(nd, camera);
    const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    const hits = ray.intersectObjects(root.children, true).filter(h => h.object.isMesh && h.object.userData.part && shown(h.object));
    if (!hits.length) return; const solid = hits.find(h => !(h.object.userData.glass && h.object.material.opacity < .5)) || hits[0];
    if (S.mode === "sim") return; if (S.mode !== "idle") setMode("idle"); const id = solid.object.userData.part; selectPart(ALIAS[id] || id, false); }
  let last = performance.now();
  (function loop(now){ const dt = Math.min(.05, (now - last)/1000); last = now; step(dt, now); renderer.render(scene, camera); placeLabels(W, H); requestAnimationFrame(loop); })(last);
}

/* ───────────────────────── Controls ───────────────────────── */
$("#t-xray").addEventListener("click", () => setXray(!G.xray));
$("#t-door").addEventListener("click", () => setDoor(!G.door));
$("#t-ex").addEventListener("click", () => { const on = G.ex < .02; setEx(on ? 1 : 0); if (!iso) fly(on ? {th:.8,ph:1.08,r:3100,t:[40,520,-90]} : PARTS.overview.view); });
$("#ex-range").addEventListener("input", e => { setEx(e.target.value/100); goal = null; });
$("#t-iso").addEventListener("click", () => { if (!iso && selected === "overview") selectPart("toolhead", false); setIso(!iso); if (!iso) { highlight(setOf(selected)); fly(S.ex > .3 ? {th:.8,ph:1.08,r:3100,t:[40,520,-90]} : PARTS[selected].view); } });
$("#detail").addEventListener("click", e => { if (e.target.id === "d-iso") $("#t-iso").click(); });
$("#t-labels").addEventListener("click", () => { labelsOn = !labelsOn; setTog("#t-labels", labelsOn); });
$("#t-reset").addEventListener("click", () => { setMode("idle"); setXray(false); setDoor(false); setEx(0); iso = false; isoSet = null; setTog("#t-iso", false); selected = "overview"; highlight([]); renderDetail(); fly(PARTS.overview.view); clearSteps(); });
$("#pane-mech").addEventListener("click", e => {
  const pb = e.target.closest(".play"); if (pb) { setMode(S.mode === pb.dataset.scene ? "idle" : pb.dataset.scene); clearSteps(); return; }
  const sb = e.target.closest(".seg button"); if (sb) { const id = sb.parentNode.dataset.seg; S.sub[id] = sb.dataset.v; sb.parentNode.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b === sb)); if (S.mode !== id) setMode(id); } });
function clearSteps(){ document.querySelectorAll("ol.steps button").forEach(b => b.setAttribute("aria-expanded", "false")); }
$("#pane-use").addEventListener("click", e => { if (e.target.closest("a")) return; const b = e.target.closest("button[data-step]"); if (!b) return;
  const open = b.getAttribute("aria-expanded") === "true"; clearSteps(); if (S.mode !== "idle") setMode("idle"); setEx(0); if (iso) setIso(false);
  if (open) { highlight([]); return; } b.setAttribute("aria-expanded", "true"); const s = STEPS[+b.dataset.step];
  setXray(!!s.xray); setDoor(!!s.door); highlight(s.hi.flatMap(setOf)); fly(s.view); });
const themeWatch = () => { ACC = lin(css("--accent") || "#c94f17"); };
new MutationObserver(themeWatch).observe(document.documentElement, {attributes:true, attributeFilter:["data-theme"]});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", themeWatch);
renderDetail();
