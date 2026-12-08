// La sesión vive solo en memoria: al salir, cerrar o recargar la página hay que volver a entrar
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
// Borra sesiones que hayan quedado guardadas en el navegador antes de este cambio
Object.keys(localStorage).filter(k => /^sb-.*-auth-token/.test(k)).forEach(k => localStorage.removeItem(k));
// Si se regresa con el botón "Atrás", se recarga para no mostrar los datos anteriores
window.addEventListener("pageshow", e => { if (e.persisted) location.reload(); });
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const LEVELS = ["Pre-A1","A1","A2","B1","B2","C1"];
const NO_GROUP = "__FILTER_NO_GROUP__";
let user, rows = [], editing = null, parsed = [];

// ---------- Avisos dentro del sistema (sustituyen a alert/confirm del navegador) ----------
function aviso(msg, pregunta = false) {
  const d = $("#dM");
  $("#mT").textContent = t(msg);
  $("#mNo").classList.toggle("hide", !pregunta);
  d.returnValue = "";
  d.showModal();
  return new Promise(ok => d.addEventListener("close", () => ok(d.returnValue === "si"), { once: true }));
}
$("#mSi").onclick = () => $("#dM").close("si");
$("#mNo").onclick = () => $("#dM").close();

// ---------- Sesión ----------
const emailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.toLowerCase().endsWith(DOMINIO_PERMITIDO);
let profile = {};
function showLogin(msg) { $("#app").classList.add("hide"); $("#help").classList.add("hide"); $("#login").classList.remove("hide"); $("#lErr").textContent = msg || ""; }
async function boot() {
  const { data } = await sb.auth.getSession();
  data.session ? start(data.session.user) : showLogin();
}
$("#lBtn").onclick = async () => {
  const email = $("#lEmail").value.trim().toLowerCase();
  if (!emailOk(email)) return $("#lErr").textContent = "Escribe tu correo institucional (" + DOMINIO_PERMITIDO + ").";
  const { data, error } = await sb.auth.signInWithPassword({ email, password: $("#lPass").value });
  if (error) return $("#lErr").textContent = "Correo o contraseña incorrectos.";
  start(data.user);
};
["lEmail", "lPass"].forEach(i => $("#" + i).onkeydown = e => { if (e.key === "Enter") $("#lBtn").click(); });
$("#out").onclick = async () => { if (!await aviso("¿Seguro que quieres cerrar sesión?", true)) return; await sb.auth.signOut(); location.reload(); };
async function start(u) {
  // Comprobación de comodidad; el control real lo hacen las reglas (RLS) de la base de datos
  const { data: p } = await sb.from("usuarios").select("nombre,email,rol,activo").eq("id", u.id).maybeSingle();
  if (!emailOk(u.email || "") || !p || !p.activo || !ROLES_PERMITIDOS.includes(p.rol)) {
    await sb.auth.signOut(); return showLogin("No tienes permiso para entrar a este sistema.");
  }
  profile = p; user = u; $("#login").classList.add("hide"); $("#app").classList.remove("hide"); $("#help").classList.remove("hide");
  $("#uMail").textContent = u.email; $("#uAv").textContent = (u.email[0] || "?").toUpperCase(); load();
}

// ---------- Datos ----------
async function load() {
  const { data, error } = await sb.from("alumnados").select("*").order("nombre").limit(5000);
  $("#warn").classList.toggle("hide", !error);
  if (error) $("#warn").textContent = "No se pudieron cargar los alumnos. Revisa tu conexión e inténtalo de nuevo.";
  rows = data || []; fillFilters(); render();
}
// accion solo admite 'Alta', 'Edición' o 'Eliminación' (así lo exige la tabla)
async function log(accion, detalle, alumno_nombre = null) {
  const { error } = await sb.from("historial_cambios").insert({ usuario_id: user.id, accion, alumno_nombre, detalle });
  if (error) console.error("Historial:", error.message);
}

// ---------- Filtros y tabla ----------
const act = () => rows.filter(r => r.estado === "activo");
const uniq = (k, r = act()) => [...new Set(r.map(x => x[k]).filter(Boolean))].sort();
const allC = () => [...new Set([...CARRERAS, ...uniq("carrera")])];
function opts(sel, first, vals, keep) {
  sel.innerHTML = `<option value="">${t(first)}</option>` + vals.map(v => `<option>${esc(v)}</option>`).join("");
  if (vals.includes(keep)) sel.value = keep;
}
function fillFilters() {
  const selC = [...new Set([...CARRERAS, ...uniq("carrera")])].sort((a, b) => a.localeCompare(b, "es"));
  const selM = [...new Set([...MODALIDADES, ...uniq("modalidad")])];
  const keepC = $("#fC").value;
  opts($("#fC"), "Todas las carreras", selC, keepC);
  $("#fC").add(new Option(t("Sin grupo asignado"), NO_GROUP), 1);
  if (keepC === NO_GROUP) $("#fC").value = NO_GROUP;
  opts($("#fM"), "Todas las modalidades", selM, $("#fM").value);
  opts($("#fN"), "Todos los niveles", LEVELS, $("#fN").value);
  groups();
  ["sCarrera", "iCar"].forEach(id => opts($("#" + id), "Selecciona una carrera", selC, $("#" + id).value));
  ["sMod", "iMod"].forEach(id => opts($("#" + id), "Selecciona una modalidad", selM, $("#" + id).value));
}
function groups() {
  const c = $("#fC").value, g = $("#fG"), keep = g.value;
  const pool = c ? act().filter(r => r.carrera === c) : act();   // sin carrera elegida: todos los alumnos
  g.disabled = c === NO_GROUP;
  if (g.disabled) { g.innerHTML = ""; return g.add(new Option(t("Sin grupo"), "")); }
  opts(g, "Todos los grupos", uniq("grupo", pool), keep);
  if (pool.some(r => !r.grupo)) {
    g.add(new Option(t("Sin grupo"), NO_GROUP), 1);              // "Sin grupo" justo debajo de "Todos los grupos"
    if (keep === NO_GROUP) g.value = NO_GROUP;
  }
}
["fQ", "fM", "fN", "fG"].forEach(i => $("#" + i).oninput = render);
$("#fC").onchange = () => { $("#fG").value = ""; groups(); render(); };

function render() {
  const q = $("#fQ").value.toLowerCase(), f = { carrera: $("#fC").value, grupo: $("#fG").value, modalidad: $("#fM").value, nivel_cefr: $("#fN").value };
  const list = act().filter(r => Object.keys(f).every(k => !f[k] || (k === "carrera" && f[k] === NO_GROUP ? !r.grupo : k === "grupo" && f[k] === NO_GROUP ? !r.grupo : r[k] === f[k])) &&
    (!q || [r.nombre, r.grupo, r.carrera, r.nivel_cefr].join(" ").toLowerCase().includes(q)));
  const n = v => v == null ? "–" : v;
  $("#tb").innerHTML = list.map((r, i) => `<tr>
    <td class="n">${r.numero ?? i + 1}</td><td><b>${esc(r.nombre)}</b></td><td>${esc(r.carrera)}<div class="sm">${r.grupo ? esc(r.grupo) : t("Sin grupo")} · ${esc(r.modalidad)}</div></td>
    <td class="n">${n(r.total_listening)}</td><td class="n">${n(r.toeic_listening)}</td><td class="n">${n(r.total_reading)}</td><td class="n">${n(r.toeic_reading)}</td>
    <td class="n"><b>${n(r.total_toeic)}</b>${r.corregido ? '<span class="cb">C</span>' : ""}</td>
    <td>${r.nivel_cefr ? `<span class="badge L-${esc(r.nivel_cefr)}">${esc(r.nivel_cefr)}</span>` : "–"}</td>
    <td><button class="btn" data-edit="${r.id}">${t("Editar")}</button></td></tr>`).join("");
  $("#emp").classList.toggle("hide", list.length > 0);
  $("#cnt").textContent = `Mostrando ${list.length} de ${act().length} alumnos`;
  const sc = list.map(r => r.total_toeic).filter(v => v != null), cnt = {};
  list.forEach(r => r.nivel_cefr && (cnt[r.nivel_cefr] = (cnt[r.nivel_cefr] || 0) + 1));
  $("#k1").textContent = list.length;
  $("#k2").textContent = sc.length ? Math.round(sc.reduce((a, b) => a + +b, 0) / sc.length) : 0;
  $("#k3").textContent = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || "–";
  $("#k4").textContent = cnt.C1 || 0;
}

// ---------- Alta / edición ----------
document.querySelectorAll("[data-x]").forEach(b => b.onclick = () => b.closest("dialog").close());
const F = { nombre: "sNombre", carrera: "sCarrera", grupo: "sGrupo", modalidad: "sMod", periodo: "sPer", total_listening: "sTL", toeic_listening: "sSL", total_reading: "sTR", toeic_reading: "sSR", total_toeic: "sTT" };
const normKey = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
const keyOf = (nombre, periodo) => normKey(nombre) + "|" + normKey(periodo);
const num = v => (v === "" || v == null || isNaN(+v)) ? null : +v;
function periodoActual(d = new Date()) {
  return ["ENE-ABR", "MAY-AGO", "SEP-DIC"][Math.floor(d.getMonth() / 4)] + " " + d.getFullYear();
}
function open(r) {
  editing = r; $("#sT").textContent = r ? "Editar alumno" : "Agregar alumno"; $("#sDel").classList.toggle("hide", !r);
  for (const k in F) $("#" + F[k]).value = r ? (r[k] ?? "") : (k === "periodo" ? periodoActual() : "");
  $("#dS").showModal();
}
function updateTotalToeic() {
  const l = num($("#sSL").value), r = num($("#sSR").value);
  $("#sTT").value = l == null || r == null ? "" : l + r;
}
["sSL", "sSR"].forEach(id => $("#" + id).addEventListener("input", updateTotalToeic));
$("#tb").onclick = e => { const b = e.target.closest("[data-edit]"); if (b) open(rows.find(r => r.id === +b.dataset.edit)); };
$("#bAdd").onclick = () => open(null);
$("#sOk").onclick = async () => {
  const o = {};
  for (const k in F) { const v = $("#" + F[k]).value.trim(); o[k] = ["nombre", "carrera", "grupo", "modalidad", "periodo"].includes(k) ? v : num(v); }
  if (!o.nombre) return aviso("Escribe el nombre del alumno.");
  if (!o.grupo || [o.total_listening, o.toeic_listening, o.total_reading, o.toeic_reading].includes(null)) return aviso("Llena el grupo y todas las calificaciones.");
  if (!o.carrera || !o.modalidad || !o.periodo) return aviso("Selecciona carrera y modalidad, y escribe el periodo.");
  o.clave = keyOf(o.nombre, o.periodo);
  if (!editing && rows.some(r => r.clave === o.clave) && !await aviso("Este alumno ya existe en ese periodo. ¿Actualizar el registro existente?", true)) return;
  o.total_toeic = (o.toeic_listening ?? 0) + (o.toeic_reading ?? 0);
  if (!okRow(o) || SCORES.some(k => !Number.isInteger(o[k]))) return aviso("Revisa los datos: Total Listening/Reading 0–100 y TOEIC Listening/Reading 0–495, sin decimales; nombre de máximo 120 caracteres.");
  let error;
  if (editing) { o.corregido = true; ({ error } = await sb.from("alumnados").update(o).eq("id", editing.id)); if (!error) await log("Edición", { id: editing.id, antes: editing, despues: o }, o.nombre); }
  else { ({ error } = await sb.from("alumnados").upsert({ ...o, estado: "activo", fecha_baja: null }, { onConflict: "clave" })); if (!error) await log("Alta", o, o.nombre); }
  if (error) return aviso("No se pudo guardar: " + error.message);
  $("#dS").close(); await load();
  if (!editing) return aviso("Alumno agregado: " + o.nombre);
  const campos = { nombre: "Nombre", carrera: "Carrera", grupo: "Grupo", modalidad: "Modalidad", periodo: "Periodo", total_listening: "Total Listening", toeic_listening: "TOEIC Listening", total_reading: "Total Grammar/Reading", toeic_reading: "TOEIC Grammar/Reading", total_toeic: "Total TOEIC" };
  const cambios = Object.keys(campos).filter(k => String(editing[k] ?? "") !== String(o[k] ?? "")).map(k => `${t(campos[k])}: ${editing[k] ?? "–"} → ${o[k] ?? "–"}`);
  aviso("Alumno actualizado: " + o.nombre + "\n" + (cambios.join("\n") || t("Sin cambios en los datos.")));
};
$("#sDel").onclick = async () => {
  if (!await aviso("¿Dar de baja a este alumno? Dejará de mostrarse, pero su registro se conserva.", true)) return;
  const { error } = await sb.from("alumnados").update({ estado: "baja", fecha_baja: new Date().toISOString() }).eq("id", editing.id);
  if (error) return aviso("No se pudo dar de baja: " + error.message);
  await log("Eliminación", { id: editing.id, tipo: "baja" }, editing.nombre); $("#dS").close(); await load(); aviso("Alumno dado de baja: " + editing.nombre);
};

// ---------- Importación Excel / Google Sheets ----------
$("#bImp").onclick = () => { parsed = []; $("#iPrev").textContent = ""; $("#iF").value = ""; $("#iU").value = ""; $("#iPer").value = periodoActual(); $("#dI").showModal(); };
const norm = c => String(c ?? "").toUpperCase().replace(/\s+/g, " ").trim();
// Celda vacía = null; texto, comas o decimales = NaN (la fila se rechaza)
const toN = v => { const s = String(v ?? "").trim(); return !s ? null : /^-?\d+$/.test(s) ? Number(s) : NaN; };
const MESES = [[/SEPT?(EMBER|IEMBRE)?\W+(TO\W+)?DEC|SEP\w*\W+DIC/, "SEP-DIC"], [/JAN\w*\W+APR|ENE\w*\W+ABR/, "ENE-ABR"], [/MAY\w*\W+AUG|MAY\w*\W+AGO/, "MAY-AGO"]];
const COLS = { tl: "TOTAL LISTENING", sl: "TOEIC SCORE LISTENING", tr: "TOTAL GRAMMAR/READING", sr: "TOEIC SCORE GRAMMAR/READING" };
let sheetPeriod = "", missing = [];
const MAXIMOS = { total_listening: 100, toeic_listening: 495, total_reading: 100, toeic_reading: 495, total_toeic: 990 };
let adjusted = 0;
function topar(r) {
  const pasados = Object.keys(MAXIMOS).filter(k => r[k] > MAXIMOS[k]);
  pasados.forEach(k => r[k] = MAXIMOS[k]);
  // si se recortó un puntaje TOEIC, el total se vuelve a sumar
  if (pasados.some(k => k === "toeic_listening" || k === "toeic_reading")) r.total_toeic = Math.min((r.toeic_listening || 0) + (r.toeic_reading || 0), 990);
  if (pasados.length) adjusted++;
  return r;
}
function parseWB(wb) {
  const out = [];
  sheetPeriod = ""; missing = []; adjusted = 0;
  for (const name of wb.SheetNames) {
    const a = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: "" });
    let h = -1, grupo = "", teacher = "";
    for (let i = 0; i < Math.min(a.length, 30); i++) {
      const row = a[i].map(norm);
      const text = row.join(" "), year = text.match(/\b20\d\d\b/), term = MESES.find(([re]) => re.test(text));
      if (!sheetPeriod && year && term) sheetPeriod = term[1] + " " + year[0];
      const gi = row.findIndex(c => c.startsWith("GROUP"));
      if (gi >= 0 && !grupo) grupo = (row[gi].split(":")[1] || "").trim() || row.slice(gi + 1).find(Boolean) || "";
      const ti = row.findIndex(c => c.startsWith("TEACHER"));
      if (ti >= 0 && !teacher) teacher = (row[ti].split(":")[1] || "").trim() || row.slice(ti + 1).find(Boolean) || "";
      if (h < 0 && row.includes("NAME")) h = i;
    }
    if (h < 0) continue;
    const H = a[h].map(norm), col = {};
    H.forEach((t, i) => {
      if (t === "NO." || t === "NO") col.no = i;
      else if (t === "NAME") col.nombre = i;
      else if (t.includes("TOTAL TOEIC")) col.tt = i;
      else if (t.includes("LISTENING") && t.includes("SCORE")) col.sl = i;
      else if (t.includes("LISTENING") && t.includes("TOTAL")) col.tl = i;
      else if (/GRAMMAR|READING/.test(t) && t.includes("SCORE")) col.sr = i;
      else if (/GRAMMAR|READING/.test(t) && t.includes("TOTAL")) col.tr = i;
    });
    const faltan = Object.keys(COLS).filter(k => col[k] === undefined).map(k => COLS[k]);
    if (faltan.length) { missing.push(...faltan); continue; }   // evita guardar puntajes vacíos sobre los existentes
    for (let i = h + 1; i < a.length; i++) {
      const nombre = String(a[i][col.nombre] ?? "").trim();
      if (!nombre || !isNaN(+nombre)) continue;
      const sl = toN(a[i][col.sl]), sr = toN(a[i][col.sr]); let tt = toN(a[i][col.tt]);
      if (tt === null) tt = sl + sr;
      out.push(topar({ nombre, numero: toN(a[i][col.no]) || null, teacher, grupo: grupo || "", total_listening: toN(a[i][col.tl]), toeic_listening: sl, total_reading: toN(a[i][col.tr]), toeic_reading: sr, total_toeic: tt }));
    }
  }
  return out;
}
const SCORES = ["total_listening", "toeic_listening", "total_reading", "toeic_reading"];
// Devuelve por qué una fila no se puede guardar, o "" si está bien
function motivo(r) {
  if (r.nombre.length > 120) return "nombre de más de 120 caracteres";
  const v = [...SCORES, "total_toeic"].map(k => r[k]);
  if (v.some(Number.isNaN)) return "tiene texto, comas o decimales en una calificación";
  if (SCORES.some(k => r[k] == null)) return "le faltan calificaciones";
  if (Object.keys(MAXIMOS).some(k => r[k] < 0 || r[k] > MAXIMOS[k])) return "tiene una calificación fuera de rango";
  if (r.total_toeic !== r.toeic_listening + r.toeic_reading) return "el total no coincide con la suma";
  return "";
}
const okRow = r => !motivo(r);
function show(list) {
  if (list.length > 2000) { parsed = []; return $("#iPrev").textContent = "El archivo tiene demasiadas filas (máximo 2000)."; }
  if (missing.length) { parsed = []; return $("#iPrev").textContent = "Faltan columnas en la hoja: " + [...new Set(missing)].join(", "); }
  if (sheetPeriod) $("#iPer").value = sheetPeriod;
  parsed = list.filter(okRow); const malas = list.filter(r => !okRow(r));
  const ok = list.filter(r => r.total_toeic).length;
  $("#iPrev").textContent = list.length ? `Se leyeron ${list.length} alumnos (${ok} con puntaje TOEIC).${adjusted ? " " + adjusted + " tenían puntajes arriba del máximo y se ajustaron." : ""}` : "No se encontró una tabla con la columna NAME.";
  if (malas.length) $("#iPrev").append("\n" + t("No se importarán:") + " " + malas.length + "\n" + malas.slice(0, 10).map(r => `• ${r.nombre.slice(0, 60)}: ${t(motivo(r))}`).join("\n") + (malas.length > 10 ? "\n…" : ""));
 
}
$("#iF").onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  if (f.size > 5 * 1024 * 1024) { e.target.value = ""; return $("#iPrev").textContent = "El archivo pesa más de 5 MB."; }
  try { show(parseWB(XLSX.read(await f.arrayBuffer(), { type: "array", raw: true }))); } catch { $("#iPrev").textContent = "No se pudo leer el archivo."; }
};
$("#iU").oninput = () => { parsed = []; $("#iF").value = ""; $("#iPrev").textContent = ""; };
$("#iLoad").onclick = async () => {
  const url = $("#iU").value.trim();
  const m = url.match(/\/d\/([\w-]+)/), gid = url.match(/gid=(\d+)/);
  parsed = [];
  if (!m) return $("#iPrev").textContent = "Enlace no válido.";
  try {
    // "export" entrega las celdas tal cual; "gviz" adivina encabezados y puede borrar columnas
    const r = await fetch(`https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv${gid ? "&gid=" + gid[1] : ""}`);
    // Si la hoja no es pública, Google responde con una página de inicio de sesión (HTML)
    if (!r.ok || (r.headers.get("content-type") || "").includes("text/html")) throw new Error("Sin acceso: " + r.status);
    show(parseWB(XLSX.read(await r.text(), { type: "string", raw: true })));
  } catch (err) {
    console.error(err);
    $("#iPrev").textContent = "No se pudo leer. Comparte la hoja con «cualquiera con el enlace» o descárgala como .xlsx y súbela.";
  }
};
$("#iOk").onclick = async () => {
  const base = { carrera: $("#iCar").value.trim(), modalidad: $("#iMod").value.trim(), periodo: $("#iPer").value.trim() };
  if (!parsed.length) {
    if ($("#iF").files.length) return aviso($("#iPrev").textContent || "No se pudo leer el archivo.");
    return aviso($("#iU").value.trim() ? "Presiona «Leer» y verifica que el enlace se haya leído antes de importar." : "Es necesario adjuntar un archivo o pegar un enlace de Google Sheets.");
  }
  if (!base.carrera || !base.modalidad || !base.periodo) return aviso("Selecciona carrera y modalidad, y escribe el periodo.");
  if (!$("#iGru").value.trim() && parsed.some(r => !r.grupo)) return aviso("El archivo no trae el grupo. Escríbelo antes de importar.");
  const seen = new Map();
  parsed.forEach(r => { const k = keyOf(r.nombre, base.periodo); seen.set(k, { ...r, ...base, grupo: r.grupo || $("#iGru").value.trim(), clave: k, corregido: false, estado: "activo", fecha_baja: null }); });
  const prev = [...seen.keys()].map(k => rows.find(r => r.clave === k)).filter(Boolean);
  const existentes = prev.length, reactivados = prev.filter(r => r.estado === "baja").length;
  const { error } = await sb.from("alumnados").upsert([...seen.values()], { onConflict: "clave" });
  if (error) return $("#iPrev").textContent = "Error al importar: " + error.message;
  await log("Alta", { tipo: "importación", alumnos: seen.size, ...base });
  $("#dI").close(); load();
  aviso(`Importación lista: ${seen.size - existentes} nuevos, ${existentes - reactivados} actualizados y ${reactivados} reactivados.`);
};

// ---------- Perfil ----------
function openProfile() {
  $("#pN").textContent = profile.nombre || ""; $("#pE").textContent = profile.email || user.email; $("#pR").textContent = profile.rol || "";
  const by = {};
  act().forEach(r => { if (!r.carrera) return; const g = r.grupo || NO_GROUP; (by[r.carrera] ??= {})[g] = (by[r.carrera][g] || 0) + 1; });
  const cars = Object.keys(by).sort((a, b) => a.localeCompare(b, "es"));
  $("#pC").innerHTML = cars.length ? cars.map(c => {
    const gs = Object.keys(by[c]).sort(), tot = gs.reduce((s, g) => s + by[c][g], 0);
    return `<details><summary>${esc(c)} <span class="badge">${tot}</span></summary><div class="grps">
      <button class="btn" data-car="${esc(c)}" data-gru="">${t("Ver toda la carrera")}</button>
      ${gs.map(g => `<button class="btn" data-car="${esc(c)}" data-gru="${esc(g)}">${g === NO_GROUP ? t("Sin grupo") : esc(g)} · ${by[c][g]}</button>`).join("")}</div></details>`;
  }).join("") : `<div class="sm">${t("Aún no hay carreras con alumnos registrados.")}</div>`;
  $("#dP").showModal();
}
$("#uAv").onclick = openProfile;
$("#pC").onclick = e => {
  const b = e.target.closest("[data-car]"); if (!b) return;
  $("#fQ").value = ""; $("#fM").value = ""; $("#fN").value = "";
  $("#fC").value = b.dataset.car; groups(); $("#fG").value = b.dataset.gru; render();
  $("#dP").close(); $("#fQ").scrollIntoView({ behavior: "smooth", block: "center" });
};

// ---------- Ayuda: rangos permitidos ----------
// Los rangos de nivel deben coincidir con schema.sql (columna nivel_cefr)
const RANGOS_NIVEL = [["Pre-A1", "< 120"], ["A1", "120 – 224"], ["A2", "225 – 549"], ["B1", "550 – 784"], ["B2", "785 – 944"], ["C1", "945 – 990"]];
function openHelp() {
  const campos = [["Total Listening", "0 – 100"], ["Total Grammar/Reading", "0 – 100"], ["TOEIC Listening", "0 – 495"], ["TOEIC Grammar/Reading", "0 – 495"],
    ["Total TOEIC", "0 – 990"], ["Nombre", t("1 a 120 caracteres")], ["Modalidad", MODALIDADES.join(" / ")]];
  const tb = (h, r) => `<table class="rt"><thead><tr><th>${t(h[0])}</th><th>${t(h[1])}</th></tr></thead><tbody>${r.map(x => `<tr><td>${t(x[0])}</td><td>${esc(x[1])}</td></tr>`).join("")}</tbody></table>`;
  $("#hC").innerHTML = tb(["Campo", "Rango permitido"], campos)
    + `<p style="margin:18px 0 6px"><b>${t("Nivel CEFR (se asigna solo según el Total TOEIC)")}</b></p>` + tb(["Nivel", "Puntaje Total TOEIC"], RANGOS_NIVEL)
    + `<p class="sm">${t("Archivos importados: máximo 5 MB y 2000 filas.")}</p>`;
  $("#dH").showModal();
}
$("#help").onclick = openHelp;

applyLang();
boot();
