const FIREBASE_DB_URL = "https://todo-por-el-cloud-default-rtdb.europe-west1.firebasedatabase.app/";

let catalogoCartas = [];
let comandantes = [];
let cartasMazoBase = [];
let liderSeleccionado = null;
let historialDuelo = [];

let mazoEditando = {};
let filtroDeckActual = "TODOS";

const online = {
  activo: false,
  codigoSala: "",
  rol: null,
  pollingId: null,
  ultimaVersion: 0
};

const DADOS_ORDEN = ["D4", "D6", "D8", "D10", "D12", "D20"];

const estado = {
  turno: 1,
  esTurnoJugador: true,
  intentosUsados: 0,
  atacanteSeleccionado: null,
  aliado: null,
  rival: null
};

// ==========================================
// MOTOR DE AUDIO SINTETIZADO (WEB AUDIO API)
// ==========================================
let audioCtx = null;
let sonidoActivo = true;

function initAudio() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) audioCtx = new AudioContext();
  }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
}

function playSFX(tipo) {
  if (!sonidoActivo) return;
  initAudio();
  if (!audioCtx) return;

  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(audioCtx.destination);

  if (tipo === "click") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.06);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.start(now);
    osc.stop(now + 0.07);
  } else if (tipo === "dado") {
    osc.type = "square";
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.setValueAtTime(360, now + 0.05);
    osc.frequency.setValueAtTime(480, now + 0.1);
    osc.frequency.exponentialRampToValueAtTime(740, now + 0.18);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.start(now);
    osc.stop(now + 0.2);
  } else if (tipo === "invocar") {
    osc.type = "sine";
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.22);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.start(now);
    osc.stop(now + 0.25);
  } else if (tipo === "dano") {
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.32);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.start(now);
    osc.stop(now + 0.35);
  } else if (tipo === "cura") {
    osc.type = "sine";
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.28);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.start(now);
    osc.stop(now + 0.3);
  } else if (tipo === "fallo") {
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.linearRampToValueAtTime(110, now + 0.28);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.start(now);
    osc.stop(now + 0.3);
  } else if (tipo === "victoria") {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = "triangle";
      o.connect(g);
      g.connect(audioCtx.destination);
      o.frequency.setValueAtTime(freq, now + idx * 0.11);
      g.gain.setValueAtTime(0.18, now + idx * 0.11);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.35);
      o.start(now + idx * 0.11);
      o.stop(now + idx * 0.11 + 0.36);
    });
  }
}

function lanzarParticulas(x, y, color = "#ebff00", cantidad = 16) {
  for (let i = 0; i < cantidad; i++) {
    const p = document.createElement("div");
    p.className = "particula-impacto";
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    p.style.background = color;
    p.style.boxShadow = `0 0 8px ${color}`;
    const ang = (Math.PI * 2 * i) / cantidad + (Math.random() - 0.5) * 0.4;
    const dist = 35 + Math.random() * 65;
    p.style.setProperty("--dx", `${Math.cos(ang) * dist}px`);
    p.style.setProperty("--dy", `${Math.sin(ang) * dist}px`);
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 680);
  }
}

// ==========================================
// VISTA PREVIA AL PASAR EL RATÓN (HOVER PC)
// ==========================================
function activarHoverCarta(elemento, carta) {
  elemento.addEventListener("mouseenter", () => {
    const prev = document.getElementById("hover-preview");
    if (!prev) return;
    document.getElementById("hover-img").src = carta.imgUrl;
    document.getElementById("hover-nombre").textContent = carta.nombre;
    document.getElementById("hover-stats").textContent = `${carta.tipo_clase} · Coste: ${carta.coste_o_cloud} · Dado: ${carta.dadoActual || carta.dado_combate}`;
    document.getElementById("hover-efecto").textContent = carta.texto_efecto;
    document.getElementById("hover-humor").textContent = `"${carta.texto_gracioso}"`;
    prev.classList.remove("oculto");
  });
  elemento.addEventListener("mouseleave", () => {
    const prev = document.getElementById("hover-preview");
    if (prev) prev.classList.add("oculto");
  });
}

// ==========================================
// FEEDBACK VISUAL (CHOQUE DADOS, SHAKE, FLOAT)
// ==========================================
let choqueTimer = null;
function mostrarChoqueVisual(titulo, lblIzq, numIzq, lblDer, numDer, textoResultado, ganoIzq, subtitulo = "") {
  const ov = document.getElementById("overlay-choque");
  document.getElementById("choque-titulo").textContent = titulo;
  document.getElementById("choque-subtitulo").textContent = subtitulo;
  document.getElementById("choque-lbl-izq").textContent = lblIzq;
  document.getElementById("choque-lbl-der").textContent = lblDer;

  const elIzq = document.getElementById("choque-num-izq");
  const elDer = document.getElementById("choque-num-der");
  elIzq.textContent = numIzq;
  elDer.textContent = numDer;

  elIzq.className = "choque-num " + (ganoIzq === true ? "gana" : ganoIzq === false ? "pierde" : "");
  elDer.className = "choque-num " + (ganoIzq === false ? "gana" : ganoIzq === true ? "pierde" : "");
  document.getElementById("choque-resultado").textContent = textoResultado;

  ov.classList.remove("oculto");
  if (choqueTimer) clearTimeout(choqueTimer);
  choqueTimer = setTimeout(() => ov.classList.add("oculto"), 1650);
}

function sacudirTablero(tipoFlash = "flash-dano") {
  const tab = document.getElementById("pantalla-juego");
  tab.classList.remove("tablero-shake", "flash-dano", "flash-cura");
  void tab.offsetWidth;
  tab.classList.add("tablero-shake", tipoFlash);
  if (navigator.vibrate) navigator.vibrate(50);
}

function mostrarFlotanteCloud(esAliado, cantidad) {
  if (!cantidad) return;
  const box = document.getElementById(esAliado ? "aliado-cloud-box" : "rival-cloud-box");
  if (!box) return;
  const rect = box.getBoundingClientRect();
  lanzarParticulas(rect.left + rect.width / 2, rect.top + rect.height / 2, cantidad > 0 ? "#00ff9d" : "#ff007f", 16);

  const span = document.createElement("span");
  span.className = `float-cloud ${cantidad > 0 ? "pos" : "neg"}`;
  span.textContent = `${cantidad > 0 ? "+" : ""}${cantidad} CLOUD`;
  box.appendChild(span);
  setTimeout(() => span.remove(), 1350);
}

function logAccion(msg) {
  document.getElementById("log-banner").textContent = msg;
  historialDuelo.unshift(`[T${estado.turno}] ${msg}`);
  if (historialDuelo.length > 30) historialDuelo.pop();
}

function esperar(ms) {
  return new Promise(res => setTimeout(res, ms));
}

// ==========================================
// UTILIDADES DE DADOS Y BANDO
// ==========================================
function crearBando(lider, mazoCustom = null) {
  return {
    lider,
    cloud: 20,
    mazo: mazoCustom ? barajar([...mazoCustom]) : construirMazo20Auto(lider),
    mano: [],
    mesa: [],
    cementerio: [],
    habilidadLiderUsada: false,
    kinitoPasivaUsada: false,
    descuentoArtista: 0,
    descuentoGlobal: 0,
    bonusProximoDado: 0,
    bloqueoArtistasTurnos: 0,
    bloqueoGanarCloudTurnos: 0,
    toqueDeQuedaTurnos: 0,
    sabotajeD20: false
  };
}

function rutaImagenCarta(carta) {
  const limpio = carta.nombre
    .split("")
    .filter(c => /[a-zA-Z0-9áéíóúÁÉÍÓÚñÑüÜ _]/.test(c))
    .join("")
    .replace(/ /g, "_");
  const idxStr = String(carta.idx).padStart(3, "0");
  return `cartas/${idxStr}_${limpio}.png`;
}

function tirarDado(dadoStr) {
  if (!dadoStr || dadoStr === "-") return 0;
  const caras = parseInt(dadoStr.replace("D", ""), 10) || 4;
  return Math.floor(Math.random() * caras) + 1;
}

function subirNivelDado(dadoStr) {
  const idx = DADOS_ORDEN.indexOf(dadoStr);
  if (idx !== -1 && idx < DADOS_ORDEN.length - 1) return DADOS_ORDEN[idx + 1];
  return dadoStr;
}

function bajarNivelDado(dadoStr) {
  const idx = DADOS_ORDEN.indexOf(dadoStr);
  if (idx > 0) return DADOS_ORDEN[idx - 1];
  return dadoStr;
}

function barajar(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ==========================================
// CARGA CSV Y SELECTOR DE COMANDANTE
// ==========================================
async function cargarCSV() {
  const resp = await fetch("mazo_cloud.csv?v=5");
  const texto = await resp.text();
  const lineas = texto.split(/\r?\n/).filter(l => l.trim().length > 0);
  const cabeceras = lineas[0].split(";");

  catalogoCartas = lineas.slice(1).map((linea, i) => {
    const cols = linea.split(";");
    const obj = { idx: i + 1 };
    cabeceras.forEach((h, j) => {
      obj[h.trim()] = (cols[j] || "").trim();
    });
    obj.costeNum = parseInt(obj.coste_o_cloud, 10) || 0;
    obj.imgUrl = rutaImagenCarta(obj);
    return obj;
  });

  comandantes = catalogoCartas.filter(c => c.es_comandante === "SI");
  cartasMazoBase = catalogoCartas.filter(c => c.es_comandante !== "SI");
  renderSelectorComandantes();
}

function renderSelectorComandantes() {
  const grid = document.getElementById("grid-comandantes");
  grid.innerHTML = "";
  comandantes.forEach(cmd => {
    const div = document.createElement("div");
    div.className = "card-lider-select";
    div.innerHTML = `
      <img src="${cmd.imgUrl}" onerror="this.style.display='none'" />
      <h3>${cmd.nombre}</h3>
      <p>DEF: ${cmd.dado_combate}</p>
    `;
    activarHoverCarta(div, cmd);
    div.onclick = () => {
      playSFX("click");
      document.querySelectorAll(".card-lider-select").forEach(el => el.classList.remove("seleccionado"));
      div.classList.add("seleccionado");
      liderSeleccionado = cmd;
      document.getElementById("btn-iniciar-ia").disabled = false;
      document.getElementById("btn-abrir-deckbuilder").disabled = false;
      document.getElementById("btn-crear-sala").disabled = false;
      document.getElementById("btn-unirse-sala").disabled = false;
      actualizarResumenMazoGuardado();
    };
    grid.appendChild(div);
  });
}

// ==========================================
// CONSTRUCTOR DE MAZOS
// ==========================================
function claveStorageLider(lider) {
  return `tpc_mazo_${lider.nombre}`;
}

function obtenerMazoGuardado(lider) {
  const raw = localStorage.getItem(claveStorageLider(lider));
  if (!raw) return null;
  try {
    const mapa = JSON.parse(raw);
    const lista = [];
    Object.entries(mapa).forEach(([idxStr, cant]) => {
      const base = cartasMazoBase.find(c => c.idx === parseInt(idxStr, 10));
      if (base) {
        for (let i = 0; i < cant; i++) lista.push({ ...base, uid: crypto.randomUUID() });
      }
    });
    return lista.length === 20 ? lista : null;
  } catch {
    return null;
  }
}

function actualizarResumenMazoGuardado() {
  if (!liderSeleccionado) return;
  const guardado = obtenerMazoGuardado(liderSeleccionado);
  document.getElementById("contador-mazo-home").textContent = guardado ? "CUSTOM 20/20" : "AUTO";
  document.getElementById("resumen-mazo-activo").textContent = `${liderSeleccionado.nombre} (${liderSeleccionado.dado_combate}) · ${liderSeleccionado.texto_efecto}`;
}

function abrirDeckbuilder() {
  if (!liderSeleccionado) return;
  playSFX("click");
  document.getElementById("db-titulo-lider").textContent = `MAZO DE ${liderSeleccionado.nombre}`;
  const raw = localStorage.getItem(claveStorageLider(liderSeleccionado));
  mazoEditando = raw ? JSON.parse(raw) : {};
  renderCatalogoDeckbuilder();
  document.getElementById("pantalla-inicio").classList.remove("activa");
  document.getElementById("pantalla-deckbuilder").classList.add("activa");
}

function totalCartasEditando() {
  return Object.values(mazoEditando).reduce((a, b) => a + b, 0);
}

function renderCatalogoDeckbuilder() {
  const cont = document.getElementById("db-catalogo");
  cont.innerHTML = "";
  const total = totalCartasEditando();
  document.getElementById("db-total").textContent = total;
  document.getElementById("btn-guardar-mazo").disabled = total !== 20;

  const filtradas = cartasMazoBase.filter(c => filtroDeckActual === "TODOS" || c.tipo_clase.includes(filtroDeckActual));

  filtradas.forEach(c => {
    const cant = mazoEditando[c.idx] || 0;
    const item = document.createElement("div");
    item.className = `db-item ${cant > 0 ? "en-mazo" : ""}`;
    item.innerHTML = `
      <img src="${c.imgUrl}" onerror="this.style.display='none'" />
      <div class="db-item-nombre">${c.coste_o_cloud} · ${c.nombre}</div>
      <div class="db-controles">
        <button class="btn-menos">-</button>
        <span>${cant} / 2</span>
        <button class="btn-mas">+</button>
      </div>
    `;
    activarHoverCarta(item, c);
    item.querySelector("img").onclick = () => abrirInspector(c);
    item.querySelector(".btn-menos").onclick = () => {
      if (cant > 0) {
        playSFX("click");
        mazoEditando[c.idx] = cant - 1;
        if (mazoEditando[c.idx] === 0) delete mazoEditando[c.idx];
        renderCatalogoDeckbuilder();
      }
    };
    item.querySelector(".btn-mas").onclick = () => {
      if (cant < 2 && totalCartasEditando() < 20) {
        playSFX("click");
        mazoEditando[c.idx] = cant + 1;
        renderCatalogoDeckbuilder();
      }
    };
    cont.appendChild(item);
  });
}

function construirMazo20Auto(cmd) {
  const tags = cmd.tipo_clase.replace("Comandante // ", "").split("/").map(t => t.trim());
  let afines = cartasMazoBase.filter(c => tags.some(t => c.tipo_clase.includes(t)));
  if (afines.length < 10) {
    const resto = cartasMazoBase.filter(c => !afines.includes(c));
    afines = afines.concat(barajar([...resto]));
  }
  const pesadas = barajar(afines.filter(c => c.costeNum >= 12)).slice(0, 2);
  const ligeras = barajar(afines.filter(c => !pesadas.includes(c))).slice(0, 10 - pesadas.length);
  const mazo20 = [];
  [...pesadas, ...ligeras].forEach(c => {
    mazo20.push({ ...c, uid: crypto.randomUUID() });
    mazo20.push({ ...c, uid: crypto.randomUUID() });
  });
  return barajar(mazo20);
}

// ==========================================
// ONLINE 1v1 (FIREBASE REST)
// ==========================================
function generarCodigo4() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let res = "";
  for (let i = 0; i < 4; i++) res += chars[Math.floor(Math.random() * chars.length)];
  return res;
}

async function fbPut(ruta, datos) {
  const url = `${FIREBASE_DB_URL.replace(/\/$/, "")}/${ruta}.json`;
  const resp = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(datos)
  });
  return resp.json();
}

async function fbGet(ruta) {
  const url = `${FIREBASE_DB_URL.replace(/\/$/, "")}/${ruta}.json`;
  const resp = await fetch(url);
  return resp.json();
}

async function crearSalaOnline() {
  if (!FIREBASE_DB_URL) return alert("Falta configurar FIREBASE_DB_URL.");
  playSFX("click");
  const codigo = generarCodigo4();
  online.activo = true;
  online.codigoSala = codigo;
  online.rol = "host";

  const mazoHost = obtenerMazoGuardado(liderSeleccionado) || construirMazo20Auto(liderSeleccionado);
  const bandoHost = crearBando(liderSeleccionado, mazoHost);
  for (let i = 0; i < 4; i++) robarCarta(bandoHost, "Host");

  await fbPut(`salas/${codigo}`, {
    estadoPartida: "ESPERANDO",
    turnoDe: "host",
    turnoNum: 1,
    version: 1,
    ultimoLog: `Sala ${codigo} creada por ${liderSeleccionado.nombre}`,
    host: bandoHost,
    guest: null
  });

  document.getElementById("estado-sala").textContent = `⏳ Sala ${codigo} creada. Pasa el código al rival...`;
  iniciarEscuchaSala();
}

async function unirseSalaOnline() {
  if (!FIREBASE_DB_URL) return alert("Falta configurar FIREBASE_DB_URL.");
  playSFX("click");
  const codigo = document.getElementById("input-codigo-sala").value.trim().toUpperCase();
  if (codigo.length !== 4) return alert("Introduce el código de 4 letras.");
  const sala = await fbGet(`salas/${codigo}`);
  if (!sala || !sala.host) return alert("Sala no encontrada.");

  online.activo = true;
  online.codigoSala = codigo;
  online.rol = "guest";

  const mazoGuest = obtenerMazoGuardado(liderSeleccionado) || construirMazo20Auto(liderSeleccionado);
  const bandoGuest = crearBando(liderSeleccionado, mazoGuest);
  for (let i = 0; i < 4; i++) robarCarta(bandoGuest, "Invitado");

  sala.guest = bandoGuest;
  sala.estadoPartida = "JUGANDO";
  sala.version = (sala.version || 1) + 1;
  sala.ultimoLog = `🔥 ${liderSeleccionado.nombre} entró a la sala ${codigo}!`;
  await fbPut(`salas/${codigo}`, sala);

  cargarEstadoDesdeSala(sala);
  iniciarEscuchaSala();
}

function cargarEstadoDesdeSala(sala) {
  estado.turno = sala.turnoNum || 1;
  estado.esTurnoJugador = sala.turnoDe === online.rol;
  if (online.rol === "host") {
    estado.aliado = sala.host;
    estado.rival = sala.guest;
  } else {
    estado.aliado = sala.guest;
    estado.rival = sala.host;
  }
  ["mesa", "mano", "mazo", "cementerio"].forEach(k => {
    estado.aliado[k] = estado.aliado[k] || [];
    estado.rival[k] = estado.rival[k] || [];
  });

  document.getElementById("pantalla-inicio").classList.remove("activa");
  document.getElementById("pantalla-juego").classList.add("activa");
  if (sala.ultimoLog) logAccion(sala.ultimoLog);
  actualizarUI();
  comprobarVictoria();
}

async function sincronizarSalaOnline(nuevoTurnoDe = null) {
  if (!online.activo) return;
  online.ultimaVersion++;
  await fbPut(`salas/${online.codigoSala}`, {
    estadoPartida: "JUGANDO",
    turnoDe: nuevoTurnoDe || (estado.esTurnoJugador ? online.rol : online.rol === "host" ? "guest" : "host"),
    turnoNum: estado.turno,
    version: online.ultimaVersion,
    ultimoLog: document.getElementById("log-banner").textContent,
    host: online.rol === "host" ? estado.aliado : estado.rival,
    guest: online.rol === "guest" ? estado.aliado : estado.rival
  });
}

function iniciarEscuchaSala() {
  if (online.pollingId) clearInterval(online.pollingId);
  online.pollingId = setInterval(async () => {
    const sala = await fbGet(`salas/${online.codigoSala}`);
    if (sala && sala.estadoPartida === "JUGANDO" && sala.guest && sala.version > online.ultimaVersion) {
      online.ultimaVersion = sala.version;
      cargarEstadoDesdeSala(sala);
    }
  }, 1500);
}

// ==========================================
// PASIVA DE KINITO (DESCARTE -> ROBO O +2 CLOUD)
// ==========================================
function activarPasivaKinito(bando, nombreBando) {
  if (!bando || bando.lider.nombre !== "KINITO" || bando.kinitoPasivaUsada) return;
  bando.kinitoPasivaUsada = true;
  if (bando === estado.aliado) {
    pedirSeleccion(
      "🍾 KINITO (Pasiva): Una carta fue al descarte. Elige recompensa:",
      ["ROBAR", "CLOUD"],
      op => op === "ROBAR" ? "🃏 Robar 1 carta del mazo" : "☁️ Ganar +2 Cloud",
      op => {
        if (op === "ROBAR") robarCarta(estado.aliado, "Tú");
        else modificarCloud(estado.aliado, 2, "Tú");
        logAccion(`🍾 Pasiva de KINITO activada (${op}).`);
      }
    );
  } else {
    modificarCloud(bando, 2, nombreBando);
  }
}

// ==========================================
// REGLAS Y COMBATE
// ==========================================
function robarCarta(bando, nombreBando) {
  if (bando.mazo.length === 0) {
    if (bando.cementerio.length === 0) return null;
    bando.mazo = barajar([...bando.cementerio]);
    bando.cementerio = [];
    logAccion(`♻️ ${nombreBando} baraja su descarte (${bando.mazo.length} cartas).`);
  }
  const carta = bando.mazo.pop();
  bando.mano.push(carta);
  return carta;
}

function girandoUnidad(unidad, bandoOponente, nombreOponente) {
  if (unidad.girada) return;
  unidad.girada = true;
  if (unidad.contrato360) {
    modificarCloud(bandoOponente, 2, nombreOponente);
    logAccion(`📜 Contrato 360°: ${nombreOponente} gana +2 Cloud.`);
  }
}

function modificarCloud(bando, cantidad, nombreBando) {
  const esAliado = bando === estado.aliado;
  if (cantidad > 0 && bando.bloqueoGanarCloudTurnos > 0) return 0;

  if (cantidad < 0) {
    if (bando.mesa.some(u => u.nombre === "BÚNKER DEL RESERVADO")) {
      logAccion(`🏰 Búnker del Reservado bloquea el daño a ${nombreBando}.`);
      return 0;
    }
    let dmg = Math.abs(cantidad);
    if (bando.mesa.some(u => u.nombre === "ABOGADO DE SELLO FANTASMA")) dmg = Math.floor(dmg / 2);
    if (bando.mesa.some(u => u.nombre === "PUERTA BLINDADA DE RESERVADO")) dmg = Math.max(0, dmg - 1);
    bando.cloud = Math.max(0, bando.cloud - dmg);
    if (dmg > 0) {
      playSFX("dano");
      mostrarFlotanteCloud(esAliado, -dmg);
      sacudirTablero("flash-dano");
    }
    return -dmg;
  } else {
    bando.cloud = Math.min(40, bando.cloud + cantidad);
    if (cantidad > 0) {
      playSFX("cura");
      mostrarFlotanteCloud(esAliado, cantidad);
      sacudirTablero("flash-cura");
    }
    return cantidad;
  }
}

function destruirUnidadAliada(u) {
  if (u.estampitaAbuela) {
    u.estampitaAbuela = false;
    logAccion(`🙏 Estampita de la Abuela salva a ${u.nombre}.`);
    return;
  }
  if (u.nombre === "GATO CALLEJERO DEL REALEJO" && !u.vidaExtraUsada) {
    u.vidaExtraUsada = true;
    u.girada = true;
    u.dadoActual = u.dado_combate;
    u.bonusDado = 0;
    u.granadaNegra = false;
    logAccion(`🐈 Gato Callejero vuelve girado con su vida extra.`);
    return;
  }
  playSFX("dano");
  sacudirTablero("flash-dano");
  estado.aliado.mesa = estado.aliado.mesa.filter(x => x.uid !== u.uid);
  estado.aliado.cementerio.push(u);
  activarPasivaKinito(estado.aliado, "Tú");
  if (u.nombre === "GUARDIA JURADO NOCTURNO") modificarCloud(estado.aliado, 2, "Tú");
}

function destruirUnidadRival(u) {
  if (u.estampitaAbuela) {
    u.estampitaAbuela = false;
    logAccion(`🙏 Estampita de la Abuela salva a ${u.nombre} rival.`);
    return;
  }
  if (u.nombre === "GATO CALLEJERO DEL REALEJO" && !u.vidaExtraUsada) {
    u.vidaExtraUsada = true;
    u.girada = true;
    u.dadoActual = u.dado_combate;
    u.bonusDado = 0;
    u.granadaNegra = false;
    logAccion(`🐈 Gato Callejero rival revive girado.`);
    return;
  }
  playSFX("dano");
  sacudirTablero("flash-dano");
  estado.rival.mesa = estado.rival.mesa.filter(x => x.uid !== u.uid);
  estado.rival.cementerio.push(u);
  activarPasivaKinito(estado.rival, "Rival");
  if (u.nombre === "GUARDIA JURADO NOCTURNO") modificarCloud(estado.rival, 2, "Rival");
  if (u.nombre === "ESPECTRO DEL BOTELLÓN") modificarCloud(estado.aliado, -1, "Tú");
}

function iniciarPartidaIA() {
  playSFX("invocar");
  online.activo = false;
  historialDuelo = [];
  estado.turno = 1;
  estado.esTurnoJugador = true;
  estado.intentosUsados = 0;
  estado.atacanteSeleccionado = null;

  const rivalesPosibles = comandantes.filter(c => c.nombre !== liderSeleccionado.nombre);
  const liderRival = rivalesPosibles[Math.floor(Math.random() * rivalesPosibles.length)];

  estado.aliado = crearBando(liderSeleccionado, obtenerMazoGuardado(liderSeleccionado) || construirMazo20Auto(liderSeleccionado));
  estado.rival = crearBando(liderRival);

  for (let i = 0; i < 4; i++) {
    robarCarta(estado.aliado, "Tú");
    robarCarta(estado.rival, "Rival");
  }

  document.getElementById("pantalla-inicio").classList.remove("activa");
  document.getElementById("pantalla-juego").classList.add("activa");
  logAccion(`🔥 ${liderSeleccionado.nombre} (${liderSeleccionado.dado_combate}) vs ${liderRival.nombre} (${liderRival.dado_combate})`);
  actualizarUI();
}

function maxIntentosTurno() {
  if (estado.aliado.toqueDeQuedaTurnos > 0) return 1;
  return Math.min(estado.turno, 6);
}

function pedirSeleccion(titulo, listaOpciones, etiquetaFn, onElegir, permitirCancelar = false) {
  const modal = document.getElementById("modal-carta");
  document.getElementById("modal-img").style.display = "none";
  document.getElementById("modal-fallback").classList.add("oculto");
  document.getElementById("modal-desc").innerHTML = `<strong>${titulo}</strong>`;
  const cont = document.getElementById("modal-botones");
  cont.innerHTML = "";

  listaOpciones.forEach((item, idx) => {
    const btn = document.createElement("button");
    btn.className = "btn-mini cyan";
    btn.style.padding = "11px";
    btn.style.fontSize = "0.86rem";
    btn.style.textAlign = "left";
    btn.textContent = etiquetaFn(item);
    btn.onclick = () => {
      playSFX("click");
      cerrarModal();
      onElegir(item, idx);
      actualizarUI();
      sincronizarSalaOnline();
    };
    cont.appendChild(btn);
  });

  if (permitirCancelar) {
    const btnNo = document.createElement("button");
    btnNo.className = "btn-mini yellow";
    btnNo.style.padding = "9px";
    btnNo.textContent = "OMITIR";
    btnNo.onclick = () => { playSFX("click"); cerrarModal(); actualizarUI(); };
    cont.appendChild(btnNo);
  }

  modal.classList.remove("oculto");
}

function usarPoderLider() {
  if (!estado.esTurnoJugador) return;
  const lider = estado.aliado.lider;
  if (estado.aliado.habilidadLiderUsada) return logAccion("Ya usaste el poder de tu Comandante este turno.");

  if (lider.nombre === "CANICAS" || lider.nombre === "IKE" || lider.nombre === "KINITO") {
    abrirInspector(lider, `<p style="color:#00f0ff;font-size:0.84rem;">⚡ Habilidad PASIVA: se activa automáticamente al jugar.</p>`);
    return;
  }
  if (lider.nombre === "EL MASÓN") {
    if (estado.aliado.cloud < 2) return logAccion("Necesitas al menos 2 Cloud.");
    modificarCloud(estado.aliado, -2, "Tú");
    estado.aliado.habilidadLiderUsada = true;
    estado.rival.sabotajeD20 = true;
    logAccion("🕵️ EL MASÓN paga 2 Cloud: el próximo D20 rival saldrá 1.");
    actualizarUI();
    sincronizarSalaOnline();
    return;
  }
  if (lider.nombre === "WALD-A") {
    const candidatos = estado.aliado.mesa.filter(u => !u.girada && (u.tipo_clase.includes("Artista") || u.tipo_clase.includes("Insider")));
    const objetivosMazo = estado.aliado.mazo.filter(c => c.tipo_clase.includes("Equipo") || c.tipo_clase.includes("Evento"));
    if (!candidatos.length || !objetivosMazo.length) return logAccion("Necesitas Artista/Insider enderezado y Equipos/Eventos en mazo.");
    pedirSeleccion("WALD-A: Elige Artista/Insider a girar:", candidatos, u => `Girar ${u.nombre}`, uEl => {
      girandoUnidad(uEl, estado.rival, "Rival");
      estado.aliado.habilidadLiderUsada = true;
      pedirSeleccion("WALD-A: Elige Equipo o Evento del mazo:", objetivosMazo, c => `${c.nombre} (Coste ${c.coste_o_cloud})`, cBus => {
        estado.aliado.mazo = barajar(estado.aliado.mazo.filter(x => x.uid !== cBus.uid));
        estado.aliado.mano.push(cBus);
        logAccion(`🎛️ WALD-A buscó ${cBus.nombre} en el mazo.`);
      });
    });
  }
}

function intentarInvocar(carta) {
  if (!estado.esTurnoJugador) return;
  const maxInt = maxIntentosTurno();
  if (estado.intentosUsados >= maxInt) return logAccion(`Límite de ${maxInt} invocaciones alcanzado este turno.`);

  const esEvento = carta.tipo_clase.includes("Evento");
  const esEquipo = carta.tipo_clase.includes("Equipo");

  if (!esEvento && !esEquipo && carta.tipo_clase.includes("Artista") && estado.aliado.bloqueoArtistasTurnos > 0) {
    return logAccion("🚫 Cláusula de Exclusividad: no puedes invocar Artistas este turno.");
  }
  if (!esEvento && !esEquipo && estado.aliado.mesa.length >= 4) {
    return logAccion("Mesa llena (máximo 4 personajes).");
  }

  estado.aliado.mano = estado.aliado.mano.filter(c => c.uid !== carta.uid);
  estado.intentosUsados++;

  let costeObj = carta.costeNum;
  if (estado.aliado.lider.nombre === "IKE" && (carta.tipo_clase.includes("Insider") || carta.tipo_clase.includes("Influencer"))) costeObj = Math.max(1, costeObj - 2);
  if (carta.nombre === "PALOMA DEL PARQUE" && estado.aliado.mesa.some(u => u.tipo_clase.includes("Social"))) costeObj = Math.max(1, costeObj - 1);
  if (carta.tipo_clase.includes("Artista") && estado.aliado.descuentoArtista > 0) { costeObj = Math.max(1, costeObj - estado.aliado.descuentoArtista); estado.aliado.descuentoArtista = 0; }
  if (estado.aliado.descuentoGlobal > 0) { costeObj = Math.max(1, costeObj - estado.aliado.descuentoGlobal); estado.aliado.descuentoGlobal = 0; }
  if (carta.nombre === "RANDOM DEL BACKSTAGE" && estado.aliado.lider.nombre === "CANICAS") costeObj = 1;

  let tirada = tirarDado("D20");
  if (estado.aliado.sabotajeD20) { tirada = 1; estado.aliado.sabotajeD20 = false; }
  if (estado.aliado.bonusProximoDado > 0) { tirada += estado.aliado.bonusProximoDado; estado.aliado.bonusProximoDado = 0; }

  const exito = tirada >= costeObj;
  playSFX(exito ? "invocar" : "fallo");
  document.getElementById("dado-texto").textContent = `D20: ${tirada}/${costeObj}`;

  mostrarChoqueVisual(
    `INVOCANDO: ${carta.nombre}`,
    "TU D20",
    tirada,
    "COSTE",
    costeObj,
    exito ? "✅ ¡INVOCACIÓN EXITOSA!" : "❌ TIRADA INSUFICIENTE (AL DESCARTE)",
    exito,
    carta.texto_efecto
  );

  if (!exito) {
    estado.aliado.cementerio.push(carta);
    if (estado.rival.mesa.some(u => u.nombre === "TIBURÓN DE DERECHOS DE AUTOR")) modificarCloud(estado.rival, 2, "Rival");
    logAccion(`❌ Fallaste ${carta.nombre} (sacaste ${tirada}, pedía ${costeObj}).`);
    actualizarUI();
    sincronizarSalaOnline();
    activarPasivaKinito(estado.aliado, "Tú");
    return;
  }

  if (esEvento) {
    ejecutarEventoJugador(carta);
    estado.aliado.cementerio.push(carta);
  } else if (esEquipo) {
    ejecutarEquipoJugador(carta);
    estado.aliado.cementerio.push(carta);
  } else {
    const unidad = crearUnidadEnMesa(carta);
    unidad.recienEntrado = true;
    estado.aliado.mesa.push(unidad);
    ejecutarAlEntrarJugador(unidad);
  }

  comprobarVictoria();
  actualizarUI();
  sincronizarSalaOnline();
}

function crearUnidadEnMesa(carta) {
  return {
    ...carta,
    girada: true,
    dadoActual: carta.dado_combate,
    bonusDado: 0,
    vinculoVital: carta.texto_efecto.includes("Vínculo Vital"),
    esDefensor: carta.texto_efecto.includes("Defensor"),
    bloqueadorObligatorio: carta.texto_efecto.includes("Bloqueador obligatorio"),
    ignoraBloqueadores: false,
    sobreviveEmpate: carta.texto_efecto.includes("no es destruida") || carta.texto_efecto.includes("sobrevive"),
    robadaTemporal: false,
    noAtacaEsteTurno: false,
    congeladoTurnos: 0,
    dobleTiradaAtaque: false,
    vidaExtraUsada: false,
    estampitaAbuela: false,
    granadaNegra: false,
    cadenonOro: false,
    contrato360: false,
    maletinCache: false,
    botellaBengala: false
  };
}

function ejecutarAlEntrarJugador(unidad) {
  logAccion(`✅ Entra ${unidad.nombre} (${unidad.dadoActual}) — ${unidad.texto_efecto}`);
  if (estado.aliado.lider.nombre === "CANICAS" && (unidad.tipo_clase.includes("Artista") || unidad.tipo_clase.includes("Social"))) {
    const gain = tirarDado("D4");
    const real = modificarCloud(estado.aliado, gain, "Tú");
    logAccion(`☁️ CANICAS suma +${real} Cloud al entrar ${unidad.nombre}.`);
  }
  if (unidad.nombre === "REPARTIDOR DE COPAS") {
    if (estado.aliado.mesa.some(u => u.uid !== unidad.uid && (u.tipo_clase.includes("Social") || u.tipo_clase.includes("Fiesta")))) {
      modificarCloud(estado.aliado, 3, "Tú");
      logAccion("🍹 Repartidor de Copas suma +3 Cloud por sinergia de Fiesta.");
    }
  }
  if (unidad.nombre === "DJ DE AFTER CLANDESTINO" && estado.aliado.mano.length > 0) {
    pedirSeleccion("🎧 DJ de After: descarta 1 carta para subir el dado de un aliado:", estado.aliado.mano, c => c.nombre, c1 => {
      estado.aliado.mano = estado.aliado.mano.filter(x => x.uid !== c1.uid);
      estado.aliado.cementerio.push(c1);
      pedirSeleccion("🎧 DJ de After: elige aliado al que subir dado este turno:", estado.aliado.mesa, u => `${u.nombre} (${u.dadoActual})`, u1 => {
        u1.dadoTempAnterior = u1.dadoActual;
        u1.dadoActual = subirNivelDado(u1.dadoActual);
        activarPasivaKinito(estado.aliado, "Tú");
      });
    }, true);
  }
  if (unidad.nombre === "RAPERO DE PARQUE" && estado.aliado.mesa.some(u => u.uid !== unidad.uid && u.tipo_clase.includes("Artista"))) modificarCloud(estado.aliado, 1, "Tú");
  if (unidad.nombre === "FEITOSCARTEL") {
    const otros = estado.aliado.mesa.filter(u => u.uid !== unidad.uid && u.tipo_clase.includes("Artista")).length;
    modificarCloud(estado.aliado, 4 + otros, "Tú");
  }
  if (unidad.nombre === "CARTERISTA DE LA COLA") robarCarta(estado.aliado, "Tú");
  if (unidad.nombre === "ORÁCULO DEL SACROMONTE") {
    const n = estado.aliado.mesa.length;
    for (let i = 0; i < n; i++) robarCarta(estado.aliado, "Tú");
  }
  if (unidad.nombre === "COLECCIONISTA DE VINILOS RAROS") {
    if (estado.aliado.mazo.length === 0) robarCarta(estado.aliado, "Tú");
    const top5 = estado.aliado.mazo.slice(-5).reverse();
    const eventos = top5.filter(c => c.tipo_clase.includes("Evento"));
    if (eventos.length === 0) {
      estado.aliado.mazo = barajar(estado.aliado.mazo);
      logAccion(`💿 Coleccionista miró 5 cartas: no había Eventos y barajó el mazo.`);
    } else {
      pedirSeleccion("💿 Coleccionista (viste 5 cartas): elige 1er Evento para tu mano:", eventos, c => `${c.nombre} (Coste ${c.coste_o_cloud})`, ev1 => {
        estado.aliado.mazo = estado.aliado.mazo.filter(x => x.uid !== ev1.uid);
        estado.aliado.mano.push(ev1);
        const restEventos = eventos.filter(x => x.uid !== ev1.uid);
        if (restEventos.length > 0) {
          pedirSeleccion("💿 Coleccionista: puedes quedarte un 2º Evento:", restEventos, c => `${c.nombre} (Coste ${c.coste_o_cloud})`, ev2 => {
            estado.aliado.mazo = barajar(estado.aliado.mazo.filter(x => x.uid !== ev2.uid));
            estado.aliado.mano.push(ev2);
          }, true);
        } else {
          estado.aliado.mazo = barajar(estado.aliado.mazo);
        }
      }, true);
    }
  }
  if (unidad.nombre === "EL CHATARRERO DE EQUIPOS" && estado.aliado.cementerio.length > 0) {
    pedirSeleccion("Chatarrero: recupera 1 carta del descarte:", estado.aliado.cementerio, c => `${c.nombre} (${c.tipo_clase})`, el => {
      estado.aliado.cementerio = estado.aliado.cementerio.filter(x => x.uid !== el.uid);
      estado.aliado.mano.push(el);
    });
  }
  if (unidad.nombre === "EL CONSEGUIDOR" && estado.aliado.cloud >= 4 && estado.aliado.mazo.length > 0) {
    pedirSeleccion("El Conseguidor: paga 4 Cloud y busca cualquier carta:", estado.aliado.mazo, c => `${c.nombre} (Coste ${c.coste_o_cloud})`, el => {
      modificarCloud(estado.aliado, -4, "Tú");
      estado.aliado.mazo = barajar(estado.aliado.mazo.filter(x => x.uid !== el.uid));
      estado.aliado.mano.push(el);
    }, true);
  }
  if (unidad.nombre === "LA TARASCA DEL POLÍGONO") {
    const validos = estado.rival.mesa.filter(u => u.costeNum <= 8);
    if (validos.length > 0 && estado.aliado.mesa.length < 4) {
      pedirSeleccion("La Tarasca: roba temporalmente un rival (coste <= 8):", validos, u => `${u.nombre} (${u.dadoActual})`, u => {
        estado.rival.mesa = estado.rival.mesa.filter(x => x.uid !== u.uid);
        u.girada = false;
        u.robadaTemporal = true;
        estado.aliado.mesa.push(u);
      });
    }
  }
  if (unidad.nombre === "FEAT DE ÚLTIMA HORA") {
    const otros = estado.aliado.mesa.filter(u => u.uid !== unidad.uid && !u.girada && u.tipo_clase.includes("Artista"));
    if (otros.length > 0) {
      pedirSeleccion("Feat: gira otro Artista para atacar este turno:", otros, u => u.nombre, el => {
        girandoUnidad(el, estado.rival, "Rival");
        unidad.girada = false;
      }, true);
    }
  }
  if (unidad.nombre === "ESTILISTA PIKETOSO") {
    const objetivos = estado.aliado.mesa.filter(u => u.uid !== unidad.uid && (u.tipo_clase.includes("Artista") || u.tipo_clase.includes("Influencer")));
    if (objetivos.length > 0) pedirSeleccion("Estilista: protege contra empates a:", objetivos, u => u.nombre, el => { el.sobreviveEmpate = true; });
  }
  if (unidad.nombre === "MÁNAGER DE GIRA") buscarEnMazoJugador(c => c.costeNum >= 12, "Mánager: elige carta coste 12+:");
  if (unidad.nombre === "CAZATALENTOS DEL BARRIO") buscarEnMazoJugador(c => c.tipo_clase.includes("Artista") && c.costeNum <= 6, "Cazatalentos: elige Artista <= 6:");
  if (unidad.nombre === "PAPARAZZI DE LA NOCHE") buscarEnMazoJugador(c => c.tipo_clase.includes("Influencer") || c.tipo_clase.includes("Social"), "Paparazzi: elige Influencer/Social:");
  if (unidad.nombre === "CONTABLE DE PARAÍSO FISCAL") buscarEnMazoJugador(c => c.tipo_clase.includes("Dinero") || c.tipo_clase.includes("Industria"), "Contable: elige Dinero/Industria:");
  if (unidad.nombre === "FOTÓGRAFO DE FLASH CEGADOR" && estado.rival.mesa.length > 0) {
    pedirSeleccion("Flash: gira un personaje rival:", estado.rival.mesa, u => u.nombre, u => girandoUnidad(u, estado.aliado, "Tú"));
  }
}

function buscarEnMazoJugador(filtroFn, titulo) {
  const opciones = estado.aliado.mazo.filter(filtroFn);
  if (!opciones.length) {
    logAccion("🔎 No quedaban cartas de ese tipo en tu mazo: robas 1 carta.");
    robarCarta(estado.aliado, "Tú");
    return;
  }
  pedirSeleccion(titulo, opciones, c => `${c.nombre} (Coste ${c.coste_o_cloud})`, el => {
    estado.aliado.mazo = barajar(estado.aliado.mazo.filter(x => x.uid !== el.uid));
    estado.aliado.mano.push(el);
    logAccion(`🔎 Añadiste ${el.nombre} a tu mano.`);
  });
}

function ejecutarEquipoJugador(equipo) {
  if (equipo.nombre === "CONTRATO 360 LEONINO" && estado.rival.mesa.length > 0) {
    pedirSeleccion("Contrato 360° a rival:", estado.rival.mesa, u => u.nombre, u => { u.dadoActual = "D4"; u.contrato360 = true; });
    return;
  }
  if (!estado.aliado.mesa.length) return logAccion("⚠️ No tenías personajes en mesa para equipar.");
  pedirSeleccion(`Equipar ${equipo.nombre} a:`, estado.aliado.mesa, u => `${u.nombre} (${u.dadoActual})`, u => {
    if (equipo.nombre === "MICRO CON AUTOTUNE PIRATA" || equipo.nombre === "CÁMARA 360 EN GIMBAL") u.dadoActual = subirNivelDado(u.dadoActual);
    if (equipo.texto_efecto.includes("Vínculo Vital")) u.vinculoVital = true;
    if (equipo.nombre === "CHÁNDAL DE TERCIOPELO VINTAGE") u.bonusDado += 1;
    if (equipo.nombre === "ACREDITACIÓN ALL-ACCESS") u.ignoraBloqueadores = true;
    if (equipo.nombre === "MALETÍN DE CACHÉ EN NEGRO") u.maletinCache = true;
    if (equipo.nombre === "ESTAMPITA DE LA ABUELA") u.estampitaAbuela = true;
    if (equipo.nombre === "LA GRANADA NEGRA") { u.granadaNegra = true; u.bonusDado += 2; }
    if (equipo.nombre === "MOTO TRUCADA") { u.girada = false; u.bonusDado += 1; }
    if (equipo.nombre === "CADENÓN DE ORO FALSO") { u.cadenonOro = true; u.bonusDado += 1; }
    if (equipo.nombre === "EL MICRO DEL PATRÓN") { u.dadoActual = "D20"; u.vinculoVital = true; }
    if (equipo.nombre === "BOTELLA CON BENGALA") { u.bonusDado += 2; u.vinculoVital = true; u.botellaBengala = true; }
    logAccion(`⚡ ${equipo.nombre} equipado a ${u.nombre}.`);
  });
}

function ejecutarEventoJugador(carta) {
  switch (carta.nombre) {
    case "RESACA MONUMENTAL": {
      const n = estado.aliado.mano.length;
      if (n < 2) return logAccion("🥴 Necesitas al menos 2 cartas en mano para Resaca Monumental.");
      estado.aliado.cementerio.push(...estado.aliado.mano);
      estado.aliado.mano = [];
      modificarCloud(estado.rival, -(n * 2), "Rival");
      robarCarta(estado.aliado, "Tú");
      robarCarta(estado.aliado, "Tú");
      logAccion(`🥴 Resaca Monumental descarta ${n} cartas, hace ${n * 2} de daño y roba 2.`);
      activarPasivaKinito(estado.aliado, "Tú");
      break;
    }
    case "FREESTYLE EN EL PORTAL": {
      if (estado.aliado.mazo.length === 0) robarCarta(estado.aliado, "Tú");
      const top3 = estado.aliado.mazo.slice(-3).reverse();
      if (!top3.length) return logAccion("🎤 No quedan cartas en el mazo.");
      pedirSeleccion(
        "🎤 FREESTYLE EN EL PORTAL: Mira las 3 primeras de tu mazo y quédate 1:",
        top3,
        c => `${c.nombre} (Coste ${c.coste_o_cloud} · ${c.dado_combate}) — ${c.texto_efecto}`,
        elegida => {
          const restantes = top3.filter(x => x.uid !== elegida.uid);
          estado.aliado.mazo = estado.aliado.mazo.filter(x => !top3.some(t => t.uid === x.uid));
          estado.aliado.mazo.unshift(...restantes);
          estado.aliado.mano.push(elegida);
          logAccion(`🎤 Freestyle en el Portal: te quedas ${elegida.nombre} y mandas el resto al fondo.`);
        }
      );
      break;
    }
    case "MASTERIZACIÓN A ÚLTIMA HORA": {
      const validas = estado.aliado.cementerio.filter(c => c.tipo_clase.includes("Artista") || c.tipo_clase.includes("Insider"));
      if (!validas.length) return logAccion("🎚️ No hay Artistas ni Insiders en tu descarte.");
      pedirSeleccion("🎚️ Masterización: recupera un Artista o Insider del descarte:", validas, c => `${c.nombre} (${c.dado_combate})`, el => {
        estado.aliado.cementerio = estado.aliado.cementerio.filter(x => x.uid !== el.uid);
        estado.aliado.mano.push(el);
      });
      break;
    }
    case "COLAB CON CREADOR TOP": {
      const validos = estado.aliado.mazo.filter(c => !c.tipo_clase.includes("Evento") && !c.tipo_clase.includes("Equipo") && c.costeNum <= 10);
      if (!validos.length || estado.aliado.mesa.length >= 4) return logAccion("🤝 Sin objetivos <= 10 en mazo o mesa llena.");
      pedirSeleccion("🤝 Colab Top: invoca gratis desde el mazo (coste <= 10):", validos, c => `${c.nombre} (${c.dado_combate})`, el => {
        estado.aliado.mazo = barajar(estado.aliado.mazo.filter(x => x.uid !== el.uid));
        const u = crearUnidadEnMesa(el);
        u.recienEntrado = true;
        estado.aliado.mesa.push(u);
        ejecutarAlEntrarJugador(u);
      });
      break;
    }
    case "HACKEO DE CUENTA VERIFICADA": {
      const girados = estado.rival.mesa.filter(u => u.girada);
      if (!girados.length || estado.aliado.mesa.length >= 4) return logAccion("💻 No hay personajes rivales girados para hackear.");
      pedirSeleccion("💻 Hackeo: toma el control de un rival girado este turno:", girados, u => `${u.nombre} (${u.dadoActual})`, u => {
        estado.rival.mesa = estado.rival.mesa.filter(x => x.uid !== u.uid);
        u.girada = false;
        u.robadaTemporal = true;
        estado.aliado.mesa.push(u);
      });
      break;
    }
    case "FILTRACIÓN EN TELEGRAM": {
      if (!estado.rival.mano.length) return logAccion("📲 El rival no tiene cartas en mano.");
      pedirSeleccion("📲 Filtración: elige una carta de la mano rival para mandarla al fondo de su mazo:", estado.rival.mano, c => `${c.nombre} (Coste ${c.coste_o_cloud})`, el => {
        estado.rival.mano = estado.rival.mano.filter(x => x.uid !== el.uid);
        estado.rival.mazo.unshift(el);
      });
      break;
    }
    case "BEEF VIRAL": {
      const validos = estado.rival.mesa.filter(u => u.costeNum <= 10);
      if (!validos.length) return logAccion("🔥 No hay personajes rivales de coste 10 o menos.");
      pedirSeleccion("🔥 Beef Viral: baja su dado a D4 este turno:", validos, u => `${u.nombre} (${u.dadoActual})`, u => {
        u.dadoTempAnterior = u.dadoActual;
        u.dadoActual = "D4";
      });
      break;
    }
    case "TREND DE BAILE EN TIKTOK": {
      estado.aliado.mesa.forEach(u => {
        if (u.tipo_clase.includes("Influencer") || u.tipo_clase.includes("Social")) u.bonusDado += 2;
      });
      logAccion("💃 Trend de TikTok: tus Influencer y Social ganan +2 este turno.");
      break;
    }
    case "CALADA DE LA SUERTE": estado.aliado.bonusProximoDado += 2; logAccion("🍀 +2 a tu próxima tirada."); break;
    case "CHANCHULLO RÁPIDO": estado.aliado.descuentoGlobal += 4; logAccion("🤝 Próxima invocación cuesta -4."); break;
    case "REDADA SORPRESA":
      if (estado.rival.mesa.length) pedirSeleccion("Redada Sorpresa a rival:", estado.rival.mesa, u => u.nombre, u => { girandoUnidad(u, estado.aliado, "Tú"); u.congeladoTurnos = 1; });
      break;
    case "LLUVIA DE ADOQUINES": {
      const t = tirarDado("D12");
      if (t >= 6 && estado.rival.mesa.length) {
        pedirSeleccion(`Lluvia de Adoquines (${t}): destruye rival:`, estado.rival.mesa, u => u.nombre, u => destruirUnidadRival(u));
      } else {
        modificarCloud(estado.rival, -3, "Rival");
        mostrarChoqueVisual("LLUVIA DE ADOQUINES", "D12", t, "OBJETIVO", 6, "💥 -3 CLOUD AL RIVAL", false);
      }
      break;
    }
    case "ESTADO DE GRACIA":
      if (estado.aliado.mesa.length) pedirSeleccion("Estado de Gracia (doble dado):", estado.aliado.mesa, u => u.nombre, u => { u.dobleTiradaAtaque = true; });
      break;
    case "PROCESIÓN DE LAS ÁNIMAS": {
      const rec = estado.aliado.cementerio.splice(0, 5);
      estado.aliado.mazo = barajar([...estado.aliado.mazo, ...rec]);
      robarCarta(estado.aliado, "Tú");
      logAccion(`🕯️ Procesión devuelve ${rec.length} cartas al mazo y roba 1.`);
      break;
    }
    case "TOQUE DE QUEDA": estado.rival.toqueDeQuedaTurnos = 1; logAccion("🚨 Rival limitado a 1 invocación."); break;
    case "COMPRA DE BOTS DE SPOTIFY": modificarCloud(estado.aliado, 5, "Tú"); estado.aliado.bloqueoGanarCloudTurnos = 1; break;
    case "SOLD OUT EN SALA PEQUEÑA": {
      const n = estado.aliado.mesa.filter(u => u.tipo_clase.includes("Artista") || u.tipo_clase.includes("Social")).length;
      modificarCloud(estado.aliado, n * 2, "Tú");
      break;
    }
    case "EMBARGO DE TAQUILLA": modificarCloud(estado.rival, -estado.rival.mesa.length, "Rival"); break;
    case "AFTER EN EL PARKING": estado.aliado.mesa.forEach(u => { u.girada = false; u.noAtacaEsteTurno = true; }); break;
    case "CLÁUSULA DE EXCLUSIVIDAD": estado.rival.bloqueoArtistasTurnos = 1; break;
    default: robarCarta(estado.aliado, "Tú"); break;
  }
}

function tieneHabilidadGirar(u) {
  return ["TÉCNICO DE BOLO","DJ DE LIVETIKTOK","BOOKER DE SALA","PRODUCTOR DE HABITACIÓN","BEATMAKER EN LA SOMBRA","FILMMAKER DE VIDEOCLIPS","CAMELLO DE BEATS","GITANA DE LA SUERTE","CANTAOR DE FUEGO","VIGÍA DE LA AZOTEA","REPARTIDOR DE COPAS"].includes(u.nombre);
}

function activarHabilidadGirar(u) {
  if (u.girada || !estado.esTurnoJugador) return;
  playSFX("click");
  girandoUnidad(u, estado.rival, "Rival");
  if (u.nombre === "REPARTIDOR DE COPAS") {
    const girados = estado.aliado.mesa.filter(x => x.girada && x.uid !== u.uid);
    if (estado.aliado.mano.length && girados.length) {
      pedirSeleccion("🍹 Repartidor: descarta 1 carta:", estado.aliado.mano, c => c.nombre, c => {
        estado.aliado.mano = estado.aliado.mano.filter(x => x.uid !== c.uid);
        estado.aliado.cementerio.push(c);
        pedirSeleccion("🍹 Elige aliado a enderezar:", girados, x => x.nombre, el => {
          el.girada = false;
          activarPasivaKinito(estado.aliado, "Tú");
        });
      });
    } else logAccion("🍹 Necesitas cartas en mano y otro aliado girado.");
  } else if (u.nombre === "TÉCNICO DE BOLO") {
    const arts = estado.aliado.mesa.filter(x => x.tipo_clase.includes("Artista"));
    if (arts.length) pedirSeleccion("Técnico (subir dado permanente):", arts, x => `${x.nombre} (${x.dadoActual})`, el => { el.dadoActual = subirNivelDado(el.dadoActual); });
  } else if (u.nombre === "CAMELLO DE BEATS") { estado.aliado.descuentoGlobal += 2; logAccion("🎧 Camello: -2 coste próxima carta."); }
  else if (u.nombre === "GITANA DE LA SUERTE") {
    robarCarta(estado.aliado, "Tú");
    if (estado.aliado.mano.length) pedirSeleccion("Gitana: descarta 1 carta:", estado.aliado.mano, c => c.nombre, c => { estado.aliado.mano = estado.aliado.mano.filter(x => x.uid !== c.uid); estado.aliado.cementerio.push(c); activarPasivaKinito(estado.aliado, "Tú"); });
  } else if (u.nombre === "CANTAOR DE FUEGO") {
    const otros = estado.aliado.mesa.filter(x => x.uid !== u.uid);
    if (otros.length) pedirSeleccion("Cantaor (+2 dado este turno):", otros, x => x.nombre, el => { el.bonusDado += 2; });
  } else if (u.nombre === "VIGÍA DE LA AZOTEA" && estado.rival.mesa.length) {
    pedirSeleccion("Vigía (bajar dado rival):", estado.rival.mesa, x => `${x.nombre} (${x.dadoActual})`, el => { el.dadoTempAnterior = el.dadoActual; el.dadoActual = bajarNivelDado(el.dadoActual); });
  } else if (u.nombre === "BOOKER DE SALA") buscarEnMazoJugador(c => c.tipo_clase.includes("Artista"), "Booker: elige Artista:");
  else if (u.nombre === "BEATMAKER EN LA SOMBRA") buscarEnMazoJugador(c => c.tipo_clase.includes("Equipo"), "Beatmaker: elige Equipo:");
  else if (u.nombre === "FILMMAKER DE VIDEOCLIPS") {
    const eqs = estado.aliado.mazo.filter(c => c.tipo_clase.includes("Equipo"));
    const arts = estado.aliado.mesa.filter(x => x.tipo_clase.includes("Artista"));
    if (eqs.length && arts.length) {
      pedirSeleccion("🎬 Filmmaker: elige Equipo del mazo para equipar gratis:", eqs, c => c.nombre, eq => {
        estado.aliado.mazo = barajar(estado.aliado.mazo.filter(x => x.uid !== eq.uid));
        estado.aliado.cementerio.push(eq);
        ejecutarEquipoJugador(eq);
      });
    } else logAccion("🎬 Sin Equipos en mazo o Artistas en mesa.");
  }
  else if (u.nombre === "PRODUCTOR DE HABITACIÓN") estado.aliado.descuentoArtista = 3;
  else if (u.nombre === "DJ DE LIVETIKTOK") {
    const t = tirarDado("D4");
    if (t === 4) estado.aliado.mesa.forEach(x => { if (x.tipo_clase.includes("Artista")) x.bonusDado += 1; });
    logAccion(`🎧 DJ LiveTikTok tiró D4: ${t}`);
  }
  actualizarUI();
  sincronizarSalaOnline();
}

function seleccionarAtacante(u) {
  if (!estado.esTurnoJugador || u.girada || u.esDefensor || u.noAtacaEsteTurno) return;
  playSFX("click");
  estado.atacanteSeleccionado = u;
  actualizarUI();
  logAccion(`⚔️ ${u.nombre} listo: toca un objetivo que brille en amarillo.`);
}

function atacarObjetivo(objetivoUnidad = null) {
  const atk = estado.atacanteSeleccionado;
  if (!atk || !estado.esTurnoJugador) return;

  if (objetivoUnidad && objetivoUnidad.nombre === "EL LILLAS" && estado.rival.mesa.some(u => u.nombre === "EL BULAS")) {
    return logAccion("🚫 El Lillas es intocable mientras El Bulas esté en mesa.");
  }

  const obligatorios = estado.rival.mesa.filter(u => !u.girada && (u.bloqueadorObligatorio || u.esDefensor));
  if (!objetivoUnidad && obligatorios.length > 0 && !atk.ignoraBloqueadores) {
    return logAccion(`🛡️ Debes derrotar primero a ${obligatorios[0].nombre}.`);
  }

  playSFX("dado");
  girandoUnidad(atk, estado.rival, "Rival");
  estado.atacanteSeleccionado = null;

  let bonusSinergia = atk.bonusDado;
  if (atk.nombre === "CHAVAL DEL BLOQUE" && estado.aliado.mesa.some(u => u.uid !== atk.uid && (u.tipo_clase.includes("Social") || u.tipo_clase.includes("Artista")))) bonusSinergia += 2;
  if (atk.nombre === "EL BULAS" && estado.aliado.mesa.some(u => u.nombre === "EL LILLAS")) bonusSinergia += 2;
  if (estado.aliado.bonusProximoDado > 0) { bonusSinergia += estado.aliado.bonusProximoDado; estado.aliado.bonusProximoDado = 0; }

  let tiroAtk = tirarDado(atk.dadoActual) + bonusSinergia;
  if (atk.dobleTiradaAtaque || (!objetivoUnidad && estado.aliado.lider.nombre === "IKE" && (atk.tipo_clase.includes("Insider") || atk.tipo_clase.includes("Influencer")))) {
    tiroAtk = Math.max(tiroAtk, tirarDado(atk.dadoActual) + bonusSinergia);
  }

  if (!objetivoUnidad) {
    const tiroDef = tirarDado(estado.rival.lider.dado_combate);
    document.getElementById("dado-texto").textContent = `${tiroAtk} vs ${tiroDef}`;
    if (tiroAtk > tiroDef) {
      const dmg = tiroAtk - tiroDef;
      modificarCloud(estado.rival, -dmg, "Rival");
      if (atk.vinculoVital) modificarCloud(estado.aliado, dmg, "Tú");
      if (atk.nombre === "RRPP DE INSTAGRAM") modificarCloud(estado.aliado, 2, "Tú");
      if (atk.botellaBengala) { robarCarta(estado.aliado, "Tú"); robarCarta(estado.rival, "Rival"); }
      mostrarChoqueVisual(`${atk.nombre} ATACA AL LÍDER`, atk.dadoActual, tiroAtk, estado.rival.lider.dado_combate, tiroDef, `💥 ¡-${dmg} CLOUD AL RIVAL!`, true);
      logAccion(`💥 ${atk.nombre} hace ${dmg} de daño al Comandante rival.`);
    } else {
      playSFX("fallo");
      mostrarChoqueVisual(`${atk.nombre} ATACA AL LÍDER`, atk.dadoActual, tiroAtk, estado.rival.lider.dado_combate, tiroDef, `🛡️ BLOQUEADO POR EL LÍDER`, false);
      logAccion(`🛡️ ${estado.rival.lider.nombre} bloqueó el ataque (${tiroAtk} vs ${tiroDef}).`);
    }
  } else {
    const tiroDef = tirarDado(objetivoUnidad.dadoActual) + objetivoUnidad.bonusDado;
    document.getElementById("dado-texto").textContent = `${tiroAtk} vs ${tiroDef}`;
    if (tiroAtk > tiroDef) {
      destruirUnidadRival(objetivoUnidad);
      if (atk.maletinCache) modificarCloud(estado.aliado, 3, "Tú");
      if (atk.cadenonOro) robarCarta(estado.aliado, "Tú");
      mostrarChoqueVisual("DUELO EN MESA", atk.nombre, tiroAtk, objetivoUnidad.nombre, tiroDef, `💀 ¡${objetivoUnidad.nombre} DESTRUIDO!`, true);
      logAccion(`💀 ${atk.nombre} destruye a ${objetivoUnidad.nombre} (${tiroAtk} vs ${tiroDef}).`);
    } else if (tiroAtk < tiroDef) {
      destruirUnidadAliada(atk);
      if (objetivoUnidad.nombre === "RELACIONES DE PUERTA") atk.congeladoTurnos = 1;
      mostrarChoqueVisual("DUELO EN MESA", atk.nombre, tiroAtk, objetivoUnidad.nombre, tiroDef, `💥 ¡${atk.nombre} CAE EN COMBATE!`, false);
      logAccion(`💥 ${objetivoUnidad.nombre} destruye a ${atk.nombre} (${tiroAtk} vs ${tiroDef}).`);
    } else {
      if (!objetivoUnidad.sobreviveEmpate) destruirUnidadRival(objetivoUnidad);
      if (!atk.sobreviveEmpate) destruirUnidadAliada(atk);
      mostrarChoqueVisual("EMPATE DE DADOS", atk.nombre, tiroAtk, objetivoUnidad.nombre, tiroDef, `⚔️ EMPATE (${tiroAtk})`, null);
      logAccion(`⚔️ Empate en ${tiroAtk} entre ${atk.nombre} y ${objetivoUnidad.nombre}.`);
    }
  }

  comprobarVictoria();
  actualizarUI();
  sincronizarSalaOnline();
}

// ==========================================
// TURNO DE LA IA PASO A PASO
// ==========================================
async function pasarTurno() {
  if (!estado.esTurnoJugador) return;
  playSFX("click");
  estado.esTurnoJugador = false;
  estado.atacanteSeleccionado = null;
  estado.aliado.bonusProximoDado = 0;

  if (estado.aliado.mesa.some(u => u.granadaNegra)) modificarCloud(estado.aliado, -1, "Tú");

  estado.aliado.mesa.filter(u => u.robadaTemporal).forEach(u => {
    u.robadaTemporal = false;
    estado.aliado.mesa = estado.aliado.mesa.filter(x => x.uid !== u.uid);
    if (estado.rival.mesa.length < 4) estado.rival.mesa.push(u);
  });

  estado.aliado.mesa.forEach(u => {
    u.bonusDado = (u.granadaNegra ? 2 : 0) + (u.botellaBengala ? 2 : 0);
    u.dobleTiradaAtaque = false;
    if (u.dadoTempAnterior) { u.dadoActual = u.dadoTempAnterior; delete u.dadoTempAnterior; }
  });
  estado.rival.mesa.forEach(u => {
    if (u.dadoTempAnterior) { u.dadoActual = u.dadoTempAnterior; delete u.dadoTempAnterior; }
  });

  if (online.activo) {
    if (online.rol === "guest") estado.turno++;
    estado.rival.mesa.forEach(u => {
      if (u.congeladoTurnos > 0) u.congeladoTurnos--;
      else { u.girada = false; u.noAtacaEsteTurno = false; }
    });
    estado.rival.habilidadLiderUsada = false;
    estado.rival.kinitoPasivaUsada = false;
    robarCarta(estado.rival, "Rival");
    logAccion(`Turno pasado al rival.`);
    actualizarUI();
    sincronizarSalaOnline(online.rol === "host" ? "guest" : "host");
    return;
  }

  actualizarUI();
  logAccion(`🤖 Turno de ${estado.rival.lider.nombre}...`);
  await esperar(750);

  estado.rival.kinitoPasivaUsada = false;
  estado.rival.mesa.forEach(u => {
    if (u.congeladoTurnos > 0) u.congeladoTurnos--;
    else { u.girada = false; u.noAtacaEsteTurno = false; }
  });
  robarCarta(estado.rival, "Rival");
  actualizarUI();

  const maxInt = estado.rival.toqueDeQuedaTurnos > 0 ? 1 : maxIntentosTurno();
  estado.rival.toqueDeQuedaTurnos = 0;

  for (let i = 0; i < maxInt; i++) {
    if (!estado.rival.mano.length) break;
    estado.rival.mano.sort((a, b) => a.costeNum - b.costeNum);
    const c = estado.rival.mano.shift();
    const t20 = tirarDado("D20");
    const exito = t20 >= c.costeNum;
    playSFX(exito ? "invocar" : "fallo");

    mostrarChoqueVisual(
      `🤖 RIVAL INTENTA: ${c.nombre}`,
      "D20 RIVAL",
      t20,
      "COSTE",
      c.costeNum,
      exito ? `✅ RIVAL INVOCA ${c.nombre}` : `❌ RIVAL FALLA ${c.nombre}`,
      exito,
      c.texto_efecto
    );
    logAccion(exito ? `🤖 Rival invoca ${c.nombre} (${t20}/${c.costeNum})` : `🤖 Rival falla ${c.nombre} (${t20}/${c.costeNum})`);
    await esperar(1400);

    if (exito && !c.tipo_clase.includes("Evento") && !c.tipo_clase.includes("Equipo") && estado.rival.mesa.length < 4) {
      const u = crearUnidadEnMesa(c);
      u.recienEntrado = true;
      estado.rival.mesa.push(u);
      if (estado.rival.lider.nombre === "CANICAS" && (u.tipo_clase.includes("Artista") || u.tipo_clase.includes("Social"))) {
        modificarCloud(estado.rival, tirarDado("D4"), "Rival");
      }
      if (u.nombre === "CARTERISTA DE LA COLA") robarCarta(estado.rival, "Rival");
      if (u.nombre === "FEITOSCARTEL") modificarCloud(estado.rival, 4, "Rival");
      if (u.nombre === "REPARTIDOR DE COPAS") modificarCloud(estado.rival, 3, "Rival");
    } else {
      estado.rival.cementerio.push(c);
      activarPasivaKinito(estado.rival, "Rival");
    }
    actualizarUI();
    await esperar(450);
  }

  for (const u of [...estado.rival.mesa]) {
    if (u.girada || u.esDefensor) continue;
    u.girada = true;
    actualizarUI();

    const bloqueadoresAliados = estado.aliado.mesa.filter(a => !a.girada && (a.bloqueadorObligatorio || a.esDefensor));
    const objetivo = bloqueadoresAliados.length > 0 ? bloqueadoresAliados[0] : (estado.aliado.mesa.length > 0 && Math.random() < 0.45 ? estado.aliado.mesa[0] : null);

    const tA = tirarDado(u.dadoActual);
    if (objetivo) {
      const tD = tirarDado(objetivo.dadoActual) + objetivo.bonusDado;
      if (tA > tD) {
        destruirUnidadAliada(objetivo);
        mostrarChoqueVisual(`🤖 ${u.nombre} ATACA A ${objetivo.nombre}`, "TU DEF", tD, "ATK RIVAL", tA, `💀 ¡${objetivo.nombre} DESTRUIDO!`, false);
        logAccion(`🤖 ${u.nombre} destruye a tu ${objetivo.nombre} (${tA} vs ${tD}).`);
      } else if (tA < tD) {
        destruirUnidadRival(u);
        if (objetivo.nombre === "RELACIONES DE PUERTA") u.congeladoTurnos = 1;
        mostrarChoqueVisual(`🤖 ${u.nombre} ATACA A ${objetivo.nombre}`, "TU DEF", tD, "ATK RIVAL", tA, `🛡️ ¡DEFIENDES Y DESTRUYES AL RIVAL!`, true);
        logAccion(`🛡️ Tu ${objetivo.nombre} destruye a ${u.nombre} (${tD} vs ${tA}).`);
      } else {
        if (!objetivo.sobreviveEmpate) destruirUnidadAliada(objetivo);
        if (!u.sobreviveEmpate) destruirUnidadRival(u);
        mostrarChoqueVisual(`EMPATE CON RIVAL`, "TU DEF", tD, "ATK RIVAL", tA, `⚔️ EMPATE EN ${tA}`, null);
      }
    } else {
      const tD = tirarDado(estado.aliado.lider.dado_combate);
      if (tA > tD) {
        const dmg = tA - tD;
        modificarCloud(estado.aliado, -dmg, "Tú");
        if (u.vinculoVital) modificarCloud(estado.rival, dmg, "Rival");
        mostrarChoqueVisual(`🤖 ${u.nombre} ATACA TU LÍDER`, "TU LÍDER", tD, u.nombre, tA, `💥 RECIBES -${dmg} CLOUD`, false);
        logAccion(`💥 ${u.nombre} te quita ${dmg} Cloud (${tA} vs ${tD}).`);
      } else {
        playSFX("fallo");
        mostrarChoqueVisual(`🤖 ${u.nombre} ATACA TU LÍDER`, "TU LÍDER", tD, u.nombre, tA, `🛡️ ¡BLOQUEAS EL GOLPE!`, true);
        logAccion(`🛡️ Bloqueas el ataque de ${u.nombre} (${tD} vs ${tA}).`);
      }
    }
    actualizarUI();
    await esperar(1450);
    comprobarVictoria();
  }

  estado.turno++;
  estado.esTurnoJugador = true;
  estado.intentosUsados = 0;
  estado.aliado.habilidadLiderUsada = false;
  estado.aliado.kinitoPasivaUsada = false;
  estado.aliado.toqueDeQuedaTurnos = Math.max(0, estado.aliado.toqueDeQuedaTurnos - 1);
  estado.aliado.mesa.forEach(u => {
    if (u.congeladoTurnos > 0) u.congeladoTurnos--;
    else { u.girada = false; u.noAtacaEsteTurno = false; }
  });
  robarCarta(estado.aliado, "Tú");
  actualizarUI();
  logAccion(`Turno ${estado.turno} · Tu turno (puedes intentar ${maxIntentosTurno()} invocaciones).`);
}

function comprobarVictoria() {
  if (estado.aliado.cloud >= 40 || estado.rival.cloud <= 0) {
    playSFX("victoria");
    setTimeout(() => {
      alert("🏆 ¡VICTORIA! Llegaste a la cima del Cloud.");
      location.reload();
    }, 300);
  } else if (estado.rival.cloud >= 40 || estado.aliado.cloud <= 0) {
    playSFX("fallo");
    setTimeout(() => {
      alert("💀 DERROTA. El rival se quedó con toda la escena.");
      location.reload();
    }, 300);
  }
}

function abrirInspector(carta, accionesHtml = "") {
  playSFX("click");
  const modal = document.getElementById("modal-carta");
  const img = document.getElementById("modal-img");
  const fb = document.getElementById("modal-fallback");
  img.style.display = "block";
  fb.classList.add("oculto");
  img.src = carta.imgUrl;
  img.onerror = () => {
    img.style.display = "none";
    fb.classList.remove("oculto");
    document.getElementById("fb-nombre").textContent = carta.nombre;
    document.getElementById("fb-coste").textContent = carta.coste_o_cloud;
    document.getElementById("fb-tipo").textContent = carta.tipo_clase;
    document.getElementById("fb-efecto").textContent = carta.texto_efecto;
    document.getElementById("fb-humor").textContent = `"${carta.texto_gracioso}"`;
    document.getElementById("fb-dado").textContent = carta.dado_combate;
  };
  document.getElementById("modal-desc").innerHTML = `
    <strong style="color:#ebff00;font-size:1rem;">${carta.nombre}</strong><br>
    <span style="color:#00f0ff;font-size:0.8rem;">${carta.tipo_clase} · Coste: ${carta.coste_o_cloud} · Dado: ${carta.dadoActual || carta.dado_combate}</span>
    <p style="margin-top:8px;">${carta.texto_efecto}</p>
    <p style="margin-top:6px;font-size:0.78rem;color:#a699c4;font-style:italic;">"${carta.texto_gracioso}"</p>
  `;
  document.getElementById("modal-botones").innerHTML = accionesHtml;
  modal.classList.remove("oculto");
}

function iconosEstadoUnidad(u) {
  let ic = "";
  if (u.bloqueadorObligatorio || u.esDefensor) ic += "🛡️";
  if (u.vinculoVital) ic += "🩸";
  if (u.estampitaAbuela) ic += "🙏";
  if (u.granadaNegra) ic += "💣";
  if (u.botellaBengala) ic += "🍾";
  if (u.bonusDado > 0) ic += `+${u.bonusDado}`;
  return ic;
}

function actualizarUI() {
  document.getElementById("rival-lider-img").src = estado.rival.lider.imgUrl;
  document.getElementById("rival-lider-nombre").textContent = estado.rival.lider.nombre;
  document.getElementById("rival-lider-dado").textContent = `DEF: ${estado.rival.lider.dado_combate}`;
  document.getElementById("rival-lider-pasiva").textContent = estado.rival.lider.texto_efecto;
  document.getElementById("rival-cloud").textContent = estado.rival.cloud;
  document.getElementById("rival-mazo-count").textContent = estado.rival.mazo.length;
  document.getElementById("rival-mano-count").textContent = estado.rival.mano.length;
  document.getElementById("rival-cem-count").textContent = estado.rival.cementerio.length;

  document.getElementById("aliado-lider-img").src = estado.aliado.lider.imgUrl;
  document.getElementById("aliado-lider-nombre").textContent = estado.aliado.lider.nombre;
  document.getElementById("aliado-lider-dado").textContent = `DEF: ${estado.aliado.lider.dado_combate}`;
  document.getElementById("aliado-lider-pasiva").textContent = estado.aliado.lider.texto_efecto;
  document.getElementById("aliado-cloud").textContent = estado.aliado.cloud;
  document.getElementById("aliado-mazo-count").textContent = estado.aliado.mazo.length;
  document.getElementById("aliado-cem-count").textContent = estado.aliado.cementerio.length;

  document.getElementById("indicador-turno").textContent = estado.esTurnoJugador ? `TURNO ${estado.turno} · TU TURNO` : `TURNO ${estado.turno} · TURNO RIVAL`;
  document.getElementById("indicador-intentos").textContent = `INVOC: ${estado.intentosUsados} / ${maxIntentosTurno()}`;
  document.getElementById("btn-pasar-turno").disabled = !estado.esTurnoJugador;
  document.getElementById("btn-habilidad-lider").disabled = !estado.esTurnoJugador || estado.aliado.habilidadLiderUsada;

  const obligatorios = estado.rival.mesa.filter(u => !u.girada && (u.bloqueadorObligatorio || u.esDefensor));
  const liderRivalBox = document.getElementById("rival-lider-box");
  if (estado.atacanteSeleccionado && (obligatorios.length === 0 || estado.atacanteSeleccionado.ignoraBloqueadores)) {
    liderRivalBox.classList.add("objetivo-atacable");
  } else {
    liderRivalBox.classList.remove("objetivo-atacable");
  }

  const mesaAliado = document.getElementById("aliado-mesa");
  mesaAliado.innerHTML = "";
  estado.aliado.mesa.forEach(u => {
    const slot = document.createElement("div");
    const puedeActuar = estado.esTurnoJugador && !u.girada;
    slot.className = `slot-carta ${u.girada ? "girada" : ""} ${puedeActuar ? "lista-accion" : ""} ${estado.atacanteSeleccionado?.uid === u.uid ? "atacante-sel" : ""} ${u.recienEntrado ? "carta-recien-entrada" : ""}`;
    u.recienEntrado = false;
    const est = iconosEstadoUnidad(u);
    slot.innerHTML = `
      <img src="${u.imgUrl}" onerror="this.style.display='none'" />
      ${est ? `<span class="slot-estados">${est}</span>` : ""}
      <span class="slot-badge">${u.dadoActual}</span>
    `;
    activarHoverCarta(slot, u);
    slot.onclick = () => {
      if (!estado.esTurnoJugador || u.girada) { abrirInspector(u); return; }
      let botones = "";
      if (!u.esDefensor && !u.noAtacaEsteTurno) botones += `<button class="btn-neon" onclick="cerrarModal(); seleccionarAtacantePorUid('${u.uid}')">⚔️ ATACAR (${u.dadoActual})</button>`;
      if (tieneHabilidadGirar(u)) botones += `<button class="btn-mini cyan" style="padding:11px;" onclick="cerrarModal(); activarGirarPorUid('${u.uid}')">🔄 GIRAR HABILIDAD</button>`;
      abrirInspector(u, botones);
    };
    mesaAliado.appendChild(slot);
  });

  const mesaRival = document.getElementById("rival-mesa");
  mesaRival.innerHTML = "";
  estado.rival.mesa.forEach(u => {
    const slot = document.createElement("div");
    const esObjetivo = estado.atacanteSeleccionado && !(u.nombre === "EL LILLAS" && estado.rival.mesa.some(x => x.nombre === "EL BULAS"));
    slot.className = `slot-carta ${u.girada ? "girada" : ""} ${esObjetivo ? "objetivo-atacable" : ""} ${u.recienEntrado ? "carta-recien-entrada" : ""}`;
    u.recienEntrado = false;
    const est = iconosEstadoUnidad(u);
    slot.innerHTML = `
      <img src="${u.imgUrl}" onerror="this.style.display='none'" />
      ${est ? `<span class="slot-estados">${est}</span>` : ""}
      <span class="slot-badge">${u.dadoActual}</span>
    `;
    activarHoverCarta(slot, u);
    slot.onclick = () => {
      if (estado.atacanteSeleccionado) atacarObjetivo(u);
      else abrirInspector(u);
    };
    mesaRival.appendChild(slot);
  });

  const manoEl = document.getElementById("aliado-mano");
  manoEl.innerHTML = "";
  const puedeInvocar = estado.esTurnoJugador && estado.intentosUsados < maxIntentosTurno();
  estado.aliado.mano.forEach(carta => {
    const div = document.createElement("div");
    div.className = `carta-mano ${puedeInvocar ? "jugable" : ""}`;
    div.innerHTML = `<img src="${carta.imgUrl}" onerror="this.style.display='none'" /><span class="coste-pill">${carta.coste_o_cloud}</span><div class="mini-texto-card"><strong>${carta.nombre}</strong><span>${carta.dado_combate}</span></div>`;
    activarHoverCarta(div, carta);
    div.onclick = () => {
      const btn = puedeInvocar
        ? `<button class="btn-neon" onclick="cerrarModal(); intentarInvocarPorUid('${carta.uid}')">🎲 INVOCAR (TIRAR D20 ≥ ${carta.coste_o_cloud})</button>`
        : `<p style="color:#ff2a6d;font-size:0.84rem;text-align:center;">Sin invocaciones disponibles este turno</p>`;
      abrirInspector(carta, btn);
    };
    manoEl.appendChild(div);
  });
}

// ==========================================
// HISTORIAL, REGLAS Y BOTÓN DE SONIDO
// ==========================================
document.getElementById("btn-toggle-sfx").onclick = () => {
  sonidoActivo = !sonidoActivo;
  document.getElementById("btn-toggle-sfx").textContent = sonidoActivo ? "🔊" : "🔇";
  if (sonidoActivo) playSFX("click");
};

document.getElementById("btn-ver-log").onclick = () => {
  playSFX("click");
  document.getElementById("modal-info-titulo").textContent = "📜 HISTORIAL DE ACCIONES";
  document.getElementById("modal-info-contenido").innerHTML = historialDuelo.length
    ? historialDuelo.map(l => `<div class="log-linea">${l}</div>`).join("")
    : `<p>Aún no se han realizado acciones.</p>`;
  document.getElementById("modal-info").classList.remove("oculto");
};

document.getElementById("btn-ver-ayuda").onclick = () => {
  playSFX("click");
  document.getElementById("modal-info-titulo").textContent = "📖 REGLAS RÁPIDAS";
  document.getElementById("modal-info-contenido").innerHTML = `
    <div class="log-linea"><strong>🎯 Objetivo:</strong> Empiezas con 20 Cloud. Ganas si llegas a <strong>40 Cloud</strong> o dejas al rival a <strong>0</strong>.</div>
    <div class="log-linea"><strong>🎲 Invocar cartas:</strong> Tienes tantas invocaciones por turno como el número de turno (máx. 6). Tiras un <strong>D20</strong>: si sacas igual o más que el coste de la carta, entra en juego.</div>
    <div class="log-linea"><strong>⚔️ Combate de dados:</strong> Al entrar, una carta entra girada (no ataca ese turno). En tu siguiente turno, tócala para atacar: ambos tiráis vuestro dado (<strong>D4 a D20</strong>) y gana el número más alto.</div>
    <div class="log-linea"><strong>🛡️ Iconos en mesa:</strong> 🛡️ Bloqueador · 🩸 Vínculo Vital · 🙏 Salvación · 💣 Granada Negra · 🍾 Botella con Bengala.</div>
  `;
  document.getElementById("modal-info").classList.remove("oculto");
};

document.getElementById("btn-cerrar-info").onclick = () => { playSFX("click"); document.getElementById("modal-info").classList.add("oculto"); };

window.intentarInvocarPorUid = uid => { const c = estado.aliado.mano.find(x => x.uid === uid); if (c) intentarInvocar(c); };
window.seleccionarAtacantePorUid = uid => { const u = estado.aliado.mesa.find(x => x.uid === uid); if (u) seleccionarAtacante(u); };
window.activarGirarPorUid = uid => { const u = estado.aliado.mesa.find(x => x.uid === uid); if (u) activarHabilidadGirar(u); };
window.cerrarModal = () => document.getElementById("modal-carta").classList.add("oculto");

document.getElementById("btn-iniciar-ia").onclick = iniciarPartidaIA;
document.getElementById("btn-abrir-deckbuilder").onclick = abrirDeckbuilder;
document.getElementById("btn-crear-sala").onclick = crearSalaOnline;
document.getElementById("btn-unirse-sala").onclick = unirseSalaOnline;
document.getElementById("btn-pasar-turno").onclick = pasarTurno;
document.getElementById("btn-habilidad-lider").onclick = usarPoderLider;
document.getElementById("btn-cerrar-modal").onclick = window.cerrarModal;

document.getElementById("rival-lider-box").onclick = () => {
  if (estado.atacanteSeleccionado) atacarObjetivo(null);
  else abrirInspector(estado.rival.lider);
};
document.getElementById("aliado-lider-box").onclick = () => abrirInspector(estado.aliado.lider);

document.querySelectorAll(".filtro-btn").forEach(btn => {
  btn.onclick = () => {
    playSFX("click");
    document.querySelectorAll(".filtro-btn").forEach(b => b.classList.remove("activo"));
    btn.classList.add("activo");
    filtroDeckActual = btn.dataset.filtro;
    renderCatalogoDeckbuilder();
  };
});

document.getElementById("btn-db-limpiar").onclick = () => { playSFX("click"); mazoEditando = {}; renderCatalogoDeckbuilder(); };
document.getElementById("btn-db-auto").onclick = () => {
  playSFX("click");
  const auto = construirMazo20Auto(liderSeleccionado);
  mazoEditando = {};
  auto.forEach(c => { mazoEditando[c.idx] = (mazoEditando[c.idx] || 0) + 1; });
  renderCatalogoDeckbuilder();
};
document.getElementById("btn-guardar-mazo").onclick = () => {
  playSFX("invocar");
  localStorage.setItem(claveStorageLider(liderSeleccionado), JSON.stringify(mazoEditando));
  actualizarResumenMazoGuardado();
  document.getElementById("pantalla-deckbuilder").classList.remove("activa");
  document.getElementById("pantalla-inicio").classList.add("activa");
};
document.getElementById("btn-volver-inicio").onclick = () => {
  playSFX("click");
  document.getElementById("pantalla-deckbuilder").classList.remove("activa");
  document.getElementById("pantalla-inicio").classList.add("activa");
};
document.getElementById("btn-exportar-mazo").onclick = () => {
  const codigo = btoa(JSON.stringify(mazoEditando));
  navigator.clipboard?.writeText(codigo);
  prompt("Copia este código de mazo:", codigo);
};
document.getElementById("btn-importar-mazo").onclick = () => {
  const codigo = prompt("Pega aquí el código del mazo:");
  if (!codigo) return;
  try {
    mazoEditando = JSON.parse(atob(codigo.trim()));
    renderCatalogoDeckbuilder();
  } catch {
    alert("Código inválido.");
  }
};

cargarCSV();