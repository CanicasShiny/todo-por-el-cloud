// Pega aquí tu URL de Firebase Realtime Database (0 €) para activar las salas online entre móviles:
const FIREBASE_DB_URL = " https://todo-por-el-cloud-default-rtdb.europe-west1.firebasedatabase.app/";

let catalogoCartas = [];
let comandantes = [];
let cartasMazoBase = [];
let liderSeleccionado = null;

// Estado del Constructor de Mazos (mapa idx -> cantidad 0..2)
let mazoEditando = {};
let filtroDeckActual = "TODOS";

// Estado Multijugador Online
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

function crearBando(lider, mazoCustom = null) {
  return {
    lider,
    cloud: 20,
    mazo: mazoCustom ? barajar([...mazoCustom]) : construirMazo20Auto(lider),
    mano: [],
    mesa: [],
    cementerio: [],
    habilidadLiderUsada: false,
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

function logAccion(msg) {
  document.getElementById("log-banner").textContent = msg;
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

function dadoMayor(d1, d2) {
  return DADOS_ORDEN.indexOf(d1) >= DADOS_ORDEN.indexOf(d2) ? d1 : d2;
}

function animarDado(textoFinal) {
  const visor = document.getElementById("visor-dado");
  const txt = document.getElementById("dado-texto");
  visor.classList.add("girando");
  txt.textContent = "...";
  setTimeout(() => {
    visor.classList.remove("girando");
    txt.textContent = textoFinal;
  }, 300);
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
  const resp = await fetch("mazo_cloud.csv");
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
      <p>${cmd.dado_combate}</p>
    `;
    div.onclick = () => {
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
// CONSTRUCTOR DE MAZOS (LOCALSTORAGE + CÓDIGO)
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
        for (let i = 0; i < cant; i++) {
          lista.push({ ...base, uid: crypto.randomUUID() });
        }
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
  const tag = guardado ? "CUSTOM 20/20" : "AUTO";
  document.getElementById("contador-mazo-home").textContent = tag;
  document.getElementById("resumen-mazo-activo").textContent = guardado
    ? `Comandante: ${liderSeleccionado.nombre} (${liderSeleccionado.dado_combate}) · Mazo guardado`
    : `Comandante: ${liderSeleccionado.nombre} (${liderSeleccionado.dado_combate}) · Mazo automático`;
}

function abrirDeckbuilder() {
  if (!liderSeleccionado) return;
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

  const filtradas = cartasMazoBase.filter(c => {
    if (filtroDeckActual === "TODOS") return true;
    return c.tipo_clase.includes(filtroDeckActual);
  });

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
    item.querySelector("img").onclick = () => abrirInspector(c);
    item.querySelector(".btn-menos").onclick = () => {
      if (cant > 0) {
        mazoEditando[c.idx] = cant - 1;
        if (mazoEditando[c.idx] === 0) delete mazoEditando[c.idx];
        renderCatalogoDeckbuilder();
      }
    };
    item.querySelector(".btn-mas").onclick = () => {
      if (cant < 2 && totalCartasEditando() < 20) {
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
  const seleccion10 = [...pesadas, ...ligeras];

  const mazo20 = [];
  seleccion10.forEach(c => {
    mazo20.push({ ...c, uid: crypto.randomUUID() });
    mazo20.push({ ...c, uid: crypto.randomUUID() });
  });
  return barajar(mazo20);
}

// ==========================================
// MULTIJUGADOR ONLINE 1v1 (FIREBASE REST 0 €)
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
  if (!FIREBASE_DB_URL) {
    alert("⚠️ Pega primero tu URL gratuita de Firebase Realtime Database en la línea 2 de game.js.");
    return;
  }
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

  document.getElementById("estado-sala").textContent = `⏳ Sala ${codigo} creada. Pasa el código por WhatsApp...`;
  iniciarEscuchaSala();
}

async function unirseSalaOnline() {
  if (!FIREBASE_DB_URL) {
    alert("⚠️ Pega primero tu URL gratuita de Firebase Realtime Database en la línea 2 de game.js.");
    return;
  }
  const codigo = document.getElementById("input-codigo-sala").value.trim().toUpperCase();
  if (codigo.length !== 4) {
    alert("Introduce el código de 4 letras de la sala.");
    return;
  }
  const sala = await fbGet(`salas/${codigo}`);
  if (!sala || !sala.host) {
    alert("No existe esa sala o ya ha caducado.");
    return;
  }

  online.activo = true;
  online.codigoSala = codigo;
  online.rol = "guest";

  const mazoGuest = obtenerMazoGuardado(liderSeleccionado) || construirMazo20Auto(liderSeleccionado);
  const bandoGuest = crearBando(liderSeleccionado, mazoGuest);
  for (let i = 0; i < 4; i++) robarCarta(bandoGuest, "Invitado");

  sala.guest = bandoGuest;
  sala.estadoPartida = "JUGANDO";
  sala.version = (sala.version || 1) + 1;
  sala.ultimoLog = `🔥 ${liderSeleccionado.nombre} se unió a la sala ${codigo}!`;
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
  estado.aliado.mesa = estado.aliado.mesa || [];
  estado.aliado.mano = estado.aliado.mano || [];
  estado.aliado.mazo = estado.aliado.mazo || [];
  estado.aliado.cementerio = estado.aliado.cementerio || [];
  estado.rival.mesa = estado.rival.mesa || [];
  estado.rival.mano = estado.rival.mano || [];
  estado.rival.mazo = estado.rival.mazo || [];
  estado.rival.cementerio = estado.rival.cementerio || [];

  document.getElementById("pantalla-inicio").classList.remove("activa");
  document.getElementById("pantalla-juego").classList.add("activa");
  if (sala.ultimoLog) logAccion(sala.ultimoLog);
  actualizarUI();
  comprobarVictoria();
}

async function sincronizarSalaOnline(nuevoTurnoDe = null) {
  if (!online.activo) return;
  online.ultimaVersion++;
  const payload = {
    estadoPartida: "JUGANDO",
    turnoDe: nuevoTurnoDe || (estado.esTurnoJugador ? online.rol : online.rol === "host" ? "guest" : "host"),
    turnoNum: estado.turno,
    version: online.ultimaVersion,
    ultimoLog: document.getElementById("log-banner").textContent,
    host: online.rol === "host" ? estado.aliado : estado.rival,
    guest: online.rol === "guest" ? estado.aliado : estado.rival
  };
  await fbPut(`salas/${online.codigoSala}`, payload);
}

function iniciarEscuchaSala() {
  if (online.pollingId) clearInterval(online.pollingId);
  online.pollingId = setInterval(async () => {
    const sala = await fbGet(`salas/${online.codigoSala}`);
    if (!sala) return;
    if (sala.estadoPartida === "JUGANDO" && sala.guest && sala.version > online.ultimaVersion) {
      online.ultimaVersion = sala.version;
      cargarEstadoDesdeSala(sala);
    }
  }, 1500);
}

// ==========================================
// MOTOR DE REGLAS Y COMBATE (90 CARTAS)
// ==========================================
function robarCarta(bando, nombreBando) {
  if (bando.mazo.length === 0) {
    if (bando.cementerio.length === 0) {
      logAccion(`${nombreBando} no tiene cartas ni en mazo ni en cementerio.`);
      return null;
    }
    bando.mazo = barajar([...bando.cementerio]);
    bando.cementerio = [];
    logAccion(`♻️ ${nombreBando} baraja su cementerio como nuevo mazo (${bando.mazo.length} cartas).`);
  }
  const carta = bando.mazo.pop();
  bando.mano.push(carta);
  return carta;
}

function girandoUnidad(unidad, bandoDueno, bandoOponente, nombreDueno, nombreOponente) {
  if (unidad.girada) return;
  unidad.girada = true;
  if (unidad.contrato360) {
    modificarCloud(bandoOponente, 2, nombreOponente);
    logAccion(`📜 Contrato 360°: ${nombreOponente} gana +2 Cloud al girarse ${unidad.nombre}.`);
  }
}

function modificarCloud(bando, cantidad, nombreBando) {
  if (cantidad > 0 && bando.bloqueoGanarCloudTurnos > 0) return 0;
  if (cantidad < 0) {
    if (bando.mesa.some(u => u.nombre === "BÚNKER DEL RESERVADO")) {
      logAccion(`🏰 Búnker del Reservado protege el Cloud de ${nombreBando}.`);
      return 0;
    }
    let dmg = Math.abs(cantidad);
    if (bando.mesa.some(u => u.nombre === "ABOGADO DE SELLO FANTASMA")) dmg = Math.floor(dmg / 2);
    if (bando.mesa.some(u => u.nombre === "PUERTA BLINDADA DE RESERVADO")) dmg = Math.max(0, dmg - 1);
    bando.cloud = Math.max(0, bando.cloud - dmg);
    return -dmg;
  } else {
    bando.cloud = Math.min(40, bando.cloud + cantidad);
    return cantidad;
  }
}

function destruirUnidadAliada(u) {
  if (u.estampitaAbuela) {
    u.estampitaAbuela = false;
    logAccion(`🙏 Estampita de la Abuela salva a ${u.nombre} de ser destruido.`);
    return;
  }
  if (u.nombre === "GATO CALLEJERO DEL REALEJO" && !u.vidaExtraUsada) {
    u.vidaExtraUsada = true;
    u.girada = true;
    u.dadoActual = u.dado_combate;
    u.bonusDado = 0;
    u.granadaNegra = false;
    logAccion(`🐈 Gato Callejero del Realejo gasta una vida y vuelve girado a tu mesa!`);
    return;
  }
  estado.aliado.mesa = estado.aliado.mesa.filter(x => x.uid !== u.uid);
  estado.aliado.cementerio.push(u);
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
    logAccion(`🐈 Gato Callejero del Realejo rival vuelve girado a su mesa!`);
    return;
  }
  estado.rival.mesa = estado.rival.mesa.filter(x => x.uid !== u.uid);
  estado.rival.cementerio.push(u);
  if (u.nombre === "GUARDIA JURADO NOCTURNO") modificarCloud(estado.rival, 2, "Rival");
  if (u.nombre === "ESPECTRO DEL BOTELLÓN") modificarCloud(estado.aliado, -1, "Tú");
}

function iniciarPartidaIA() {
  online.activo = false;
  estado.turno = 1;
  estado.esTurnoJugador = true;
  estado.intentosUsados = 0;
  estado.atacanteSeleccionado = null;

  const rivalesPosibles = comandantes.filter(c => c.nombre !== liderSeleccionado.nombre);
  const liderRival = rivalesPosibles[Math.floor(Math.random() * rivalesPosibles.length)];

  const mazoAliado = obtenerMazoGuardado(liderSeleccionado) || construirMazo20Auto(liderSeleccionado);
  estado.aliado = crearBando(liderSeleccionado, mazoAliado);
  estado.rival = crearBando(liderRival);

  for (let i = 0; i < 4; i++) {
    robarCarta(estado.aliado, "Tú");
    robarCarta(estado.rival, "Rival");
  }

  document.getElementById("pantalla-inicio").classList.remove("activa");
  document.getElementById("pantalla-juego").classList.add("activa");
  logAccion(`Duelo: ${liderSeleccionado.nombre} (${liderSeleccionado.dado_combate}) vs ${liderRival.nombre} (${liderRival.dado_combate})`);
  actualizarUI();
}

function maxIntentosTurno() {
  if (estado.aliado.toqueDeQuedaTurnos > 0) return 1;
  return Math.min(estado.turno, 6);
}

function pedirSeleccion(titulo, listaOpciones, etiquetaFn, onElegir, permitirCancelar = false) {
  const modal = document.getElementById("modal-carta");
  const img = document.getElementById("modal-img");
  const fb = document.getElementById("modal-fallback");
  img.style.display = "none";
  fb.classList.add("oculto");
  document.getElementById("modal-desc").textContent = titulo;
  const cont = document.getElementById("modal-botones");
  cont.innerHTML = "";

  listaOpciones.forEach((item, idx) => {
    const btn = document.createElement("button");
    btn.className = "btn-mini cyan";
    btn.style.padding = "10px";
    btn.style.fontSize = "12px";
    btn.textContent = etiquetaFn(item);
    btn.onclick = () => {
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
    btnNo.style.padding = "8px";
    btnNo.textContent = "OMITIR";
    btnNo.onclick = () => {
      cerrarModal();
      actualizarUI();
    };
    cont.appendChild(btnNo);
  }

  modal.classList.remove("oculto");
}

function usarPoderLider() {
  if (!estado.esTurnoJugador) return;
  const lider = estado.aliado.lider;
  if (estado.aliado.habilidadLiderUsada) {
    logAccion("Ya usaste el poder de tu Comandante este turno.");
    return;
  }
  if (lider.nombre === "CANICAS" || lider.nombre === "IKE") {
    abrirInspector(lider, `<p style="color:#00f0ff;font-size:12px;">Habilidad PASIVA automática.</p>`);
    return;
  }
  if (lider.nombre === "EL MASÓN") {
    if (estado.aliado.cloud < 2) {
      logAccion("Necesitas al menos 2 de Cloud.");
      return;
    }
    estado.aliado.cloud -= 2;
    estado.aliado.habilidadLiderUsada = true;
    estado.rival.sabotajeD20 = true;
    logAccion("🕵️ EL MASÓN paga 2 Cloud: próximo D20 rival será 1.");
    actualizarUI();
    sincronizarSalaOnline();
    return;
  }
  if (lider.nombre === "WALD-A") {
    const candidatos = estado.aliado.mesa.filter(u => !u.girada && (u.tipo_clase.includes("Artista") || u.tipo_clase.includes("Insider")));
    const objetivosMazo = estado.aliado.mazo.filter(c => c.tipo_clase.includes("Equipo") || c.tipo_clase.includes("Evento"));
    if (candidatos.length === 0 || objetivosMazo.length === 0) {
      logAccion("Necesitas Artista/Insider enderezado y Equipos/Eventos en mazo.");
      return;
    }
    pedirSeleccion("WALD-A: Elige Artista/Insider a girar:", candidatos, u => `Girar ${u.nombre}`, uEl => {
      girandoUnidad(uEl, estado.aliado, estado.rival, "Tú", "Rival");
      estado.aliado.habilidadLiderUsada = true;
      pedirSeleccion("WALD-A: Elige Equipo o Evento del mazo:", objetivosMazo, c => c.nombre, cBus => {
        estado.aliado.mazo = barajar(estado.aliado.mazo.filter(x => x.uid !== cBus.uid));
        estado.aliado.mano.push(cBus);
        logAccion(`🎛️ WALD-A buscó ${cBus.nombre}.`);
      });
    });
  }
}

function intentarInvocar(carta) {
  if (!estado.esTurnoJugador) return;
  const maxInt = maxIntentosTurno();
  if (estado.intentosUsados >= maxInt) {
    logAccion(`Límite de ${maxInt} invocaciones alcanzado este turno.`);
    return;
  }
  const esEvento = carta.tipo_clase.includes("Evento");
  const esEquipo = carta.tipo_clase.includes("Equipo");

  if (!esEvento && !esEquipo && carta.tipo_clase.includes("Artista") && estado.aliado.bloqueoArtistasTurnos > 0) {
    logAccion("🚫 Cláusula de Exclusividad: no puedes invocar Artistas este turno.");
    return;
  }
  if (!esEvento && !esEquipo && estado.aliado.mesa.length >= 4) {
    logAccion("Mesa llena (máx. 4 personajes).");
    return;
  }

  estado.aliado.mano = estado.aliado.mano.filter(c => c.uid !== carta.uid);
  estado.intentosUsados++;

  let costeObj = carta.costeNum;
  if (estado.aliado.lider.nombre === "IKE" && (carta.tipo_clase.includes("Insider") || carta.tipo_clase.includes("Influencer"))) {
    costeObj = Math.max(1, costeObj - 2);
  }
  if (carta.nombre === "PALOMA DEL PARQUE" && estado.aliado.mesa.some(u => u.tipo_clase.includes("Social"))) {
    costeObj = Math.max(1, costeObj - 1);
  }
  if (carta.tipo_clase.includes("Artista") && estado.aliado.descuentoArtista > 0) {
    costeObj = Math.max(1, costeObj - estado.aliado.descuentoArtista);
    estado.aliado.descuentoArtista = 0;
  }
  if (estado.aliado.descuentoGlobal > 0) {
    costeObj = Math.max(1, costeObj - estado.aliado.descuentoGlobal);
    estado.aliado.descuentoGlobal = 0;
  }
  if (carta.nombre === "RANDOM DEL BACKSTAGE" && estado.aliado.lider.nombre === "CANICAS") costeObj = 1;

  let tirada = tirarDado("D20");
  if (estado.aliado.sabotajeD20) {
    tirada = 1;
    estado.aliado.sabotajeD20 = false;
  }
  if (estado.aliado.bonusProximoDado > 0) {
    tirada += estado.aliado.bonusProximoDado;
    estado.aliado.bonusProximoDado = 0;
  }
  animarDado(`D20: ${tirada} / ${costeObj}`);

  if (tirada < costeObj) {
    estado.aliado.cementerio.push(carta);
    if (estado.rival.mesa.some(u => u.nombre === "TIBURÓN DE DERECHOS DE AUTOR")) modificarCloud(estado.rival, 2, "Rival");
    logAccion(`❌ Fallaste ${carta.nombre} (${tirada}/${costeObj}). Va al cementerio.`);
    actualizarUI();
    sincronizarSalaOnline();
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
    maletinCache: false
  };
}

function ejecutarAlEntrarJugador(unidad) {
  logAccion(`✅ Invocas a ${unidad.nombre} (${unidad.dadoActual})`);
  if (estado.aliado.lider.nombre === "CANICAS" && (unidad.tipo_clase.includes("Artista") || unidad.tipo_clase.includes("Social"))) {
    const gain = tirarDado("D4");
    const real = modificarCloud(estado.aliado, gain, "Tú");
    logAccion(`☁️ CANICAS suma +${real} Cloud!`);
  }
  if (unidad.nombre === "RAPERO DE PARQUE" && estado.aliado.mesa.filter(u => u.uid !== unidad.uid && u.tipo_clase.includes("Artista")).length > 0) {
    modificarCloud(estado.aliado, 1, "Tú");
  }
  if (unidad.nombre === "FEITOSCARTEL") {
    const otros = estado.aliado.mesa.filter(u => u.uid !== unidad.uid && u.tipo_clase.includes("Artista")).length;
    modificarCloud(estado.aliado, 4 + otros, "Tú");
  }
  if (unidad.nombre === "CARTERISTA DE LA COLA") {
    robarCarta(estado.aliado, "Tú");
    logAccion("🕵️ Carterista de la Cola roba 1 carta.");
  }
  if (unidad.nombre === "ORÁCULO DEL SACROMONTE") {
    const n = estado.aliado.mesa.length;
    for (let i = 0; i < n; i++) robarCarta(estado.aliado, "Tú");
    logAccion(`🔮 Oráculo del Sacromonte roba ${n} cartas.`);
  }
  if (unidad.nombre === "EL CHATARRERO DE EQUIPOS" && estado.aliado.cementerio.length > 0) {
    pedirSeleccion("Chatarrero: recupera 1 carta del cementerio a tu mano:", estado.aliado.cementerio, c => c.nombre, el => {
      estado.aliado.cementerio = estado.aliado.cementerio.filter(x => x.uid !== el.uid);
      estado.aliado.mano.push(el);
      logAccion(`🛒 Chatarrero recupera ${el.nombre} a tu mano.`);
    });
  }
  if (unidad.nombre === "EL CONSEGUIDOR" && estado.aliado.cloud >= 4 && estado.aliado.mazo.length > 0) {
    pedirSeleccion("El Conseguidor: paga 4 Cloud y busca cualquier carta:", estado.aliado.mazo, c => `${c.nombre} (${c.coste_o_cloud})`, el => {
      modificarCloud(estado.aliado, -4, "Tú");
      estado.aliado.mazo = barajar(estado.aliado.mazo.filter(x => x.uid !== el.uid));
      estado.aliado.mano.push(el);
      logAccion(`🕶️ El Conseguidor te trae ${el.nombre} a la mano.`);
    }, true);
  }
  if (unidad.nombre === "LA TARASCA DEL POLÍGONO") {
    const validos = estado.rival.mesa.filter(u => u.costeNum <= 8);
    if (validos.length > 0 && estado.aliado.mesa.length < 4) {
      pedirSeleccion("La Tarasca: toma el control de un rival (coste <= 8) este turno:", validos, u => u.nombre, u => {
        estado.rival.mesa = estado.rival.mesa.filter(x => x.uid !== u.uid);
        u.girada = false;
        u.robadaTemporal = true;
        estado.aliado.mesa.push(u);
        logAccion(`🐉 La Tarasca toma el control de ${u.nombre} este turno.`);
      });
    }
  }
  if (unidad.nombre === "FEAT DE ÚLTIMA HORA") {
    const otros = estado.aliado.mesa.filter(u => u.uid !== unidad.uid && !u.girada && u.tipo_clase.includes("Artista"));
    if (otros.length > 0) {
      pedirSeleccion("Feat: gira otro Artista para atacar ya:", otros, u => u.nombre, el => {
        girandoUnidad(el, estado.aliado, estado.rival, "Tú", "Rival");
        unidad.girada = false;
      }, true);
    }
  }
  if (unidad.nombre === "ESTILISTA PIKETOSO") {
    const objetivos = estado.aliado.mesa.filter(u => u.uid !== unidad.uid && (u.tipo_clase.includes("Artista") || u.tipo_clase.includes("Influencer")));
    if (objetivos.length > 0) {
      pedirSeleccion("Estilista: protege a un Artista/Influencer contra empates:", objetivos, u => u.nombre, el => {
        el.sobreviveEmpate = true;
      });
    }
  }
  if (unidad.nombre === "MÁNAGER DE GIRA") buscarEnMazoJugador(c => c.costeNum >= 12, "Mánager: elige carta coste 12+:");
  if (unidad.nombre === "CAZATALENTOS DEL BARRIO") buscarEnMazoJugador(c => c.tipo_clase.includes("Artista") && c.costeNum <= 6, "Cazatalentos: elige Artista <= 6:");
  if (unidad.nombre === "PAPARAZZI DE LA NOCHE") buscarEnMazoJugador(c => c.tipo_clase.includes("Influencer") || c.tipo_clase.includes("Social"), "Paparazzi: elige Influencer/Social:");
  if (unidad.nombre === "CONTABLE DE PARAÍSO FISCAL") buscarEnMazoJugador(c => c.tipo_clase.includes("Dinero") || c.tipo_clase.includes("Industria"), "Contable: elige Dinero/Industria:");
  if (unidad.nombre === "FOTÓGRAFO DE FLASH CEGADOR" && estado.rival.mesa.length > 0) {
    pedirSeleccion("Flash: gira personaje rival:", estado.rival.mesa, u => u.nombre, u => girandoUnidad(u, estado.rival, estado.aliado, "Rival", "Tú"));
  }
}

function buscarEnMazoJugador(filtroFn, titulo) {
  const opciones = estado.aliado.mazo.filter(filtroFn);
  if (opciones.length === 0) {
    logAccion("🔎 Sin objetivos en mazo: robas 1 carta.");
    robarCarta(estado.aliado, "Tú");
    return;
  }
  pedirSeleccion(titulo, opciones, c => `${c.nombre} (${c.coste_o_cloud})`, el => {
    estado.aliado.mazo = barajar(estado.aliado.mazo.filter(x => x.uid !== el.uid));
    estado.aliado.mano.push(el);
  });
}

function ejecutarEquipoJugador(equipo) {
  if (equipo.nombre === "CONTRATO 360 LEONINO" && estado.rival.mesa.length > 0) {
    pedirSeleccion("Contrato 360° a rival:", estado.rival.mesa, u => u.nombre, u => {
      u.dadoActual = "D4";
      u.contrato360 = true;
    });
    return;
  }
  if (estado.aliado.mesa.length === 0) return;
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
    logAccion(`⚡ ${equipo.nombre} equipado a ${u.nombre}.`);
  });
}

function ejecutarEventoJugador(carta) {
  switch (carta.nombre) {
    case "CALADA DE LA SUERTE":
      estado.aliado.bonusProximoDado += 2;
      logAccion("🍀 Calada de la Suerte: +2 a tu próxima tirada de dado este turno.");
      break;
    case "CHANCHULLO RÁPIDO":
      estado.aliado.descuentoGlobal += 4;
      logAccion("🤝 Chanchullo Rápido: próxima invocación cuesta -4 en D20.");
      break;
    case "REDADA SORPRESA":
      if (estado.rival.mesa.length > 0) {
        pedirSeleccion("Redada Sorpresa: elige rival para congelar su próximo turno:", estado.rival.mesa, u => u.nombre, u => {
          girandoUnidad(u, estado.rival, estado.aliado, "Rival", "Tú");
          u.congeladoTurnos = 1;
          logAccion(`🚓 Redada Sorpresa deja inmovilizado a ${u.nombre}.`);
        });
      }
      break;
    case "LLUVIA DE ADOQUINES": {
      const t = tirarDado("D12");
      animarDado(`D12: ${t}`);
      if (t >= 6 && estado.rival.mesa.length > 0) {
        pedirSeleccion(`Lluvia de Adoquines (${t}): destruye un personaje rival:`, estado.rival.mesa, u => u.nombre, u => {
          destruirUnidadRival(u);
          logAccion(`🪨 Lluvia de Adoquines destruye a ${u.nombre}!`);
        });
      } else {
        modificarCloud(estado.rival, -3, "Rival");
        logAccion(`🪨 Lluvia de Adoquines (${t}) quita 3 de Cloud al rival.`);
      }
      break;
    }
    case "ESTADO DE GRACIA":
      if (estado.aliado.mesa.length > 0) {
        pedirSeleccion("Estado de Gracia: elige aliado con doble tirada este turno:", estado.aliado.mesa, u => u.nombre, u => {
          u.dobleTiradaAtaque = true;
          logAccion(`✨ ${u.nombre} entra en Estado de Gracia este turno.`);
        });
      }
      break;
    case "PROCESIÓN DE LAS ÁNIMAS": {
      const rec = estado.aliado.cementerio.splice(0, 5);
      estado.aliado.mazo = barajar([...estado.aliado.mazo, ...rec]);
      robarCarta(estado.aliado, "Tú");
      logAccion(`🕯️ Procesión de las Ánimas baraja ${rec.length} cartas al mazo y roba 1.`);
      break;
    }
    case "TOQUE DE QUEDA":
      estado.rival.toqueDeQuedaTurnos = 1;
      logAccion("🚨 Toque de Queda: el rival solo podrá intentar 1 invocación en su próximo turno.");
      break;
    case "COMPRA DE BOTS DE SPOTIFY":
      modificarCloud(estado.aliado, 5, "Tú");
      estado.aliado.bloqueoGanarCloudTurnos = 1;
      break;
    case "SOLD OUT EN SALA PEQUEÑA": {
      const n = estado.aliado.mesa.filter(u => u.tipo_clase.includes("Artista") || u.tipo_clase.includes("Social")).length;
      modificarCloud(estado.aliado, n * 2, "Tú");
      break;
    }
    case "EMBARGO DE TAQUILLA":
      modificarCloud(estado.rival, -estado.rival.mesa.length, "Rival");
      break;
    case "AFTER EN EL PARKING":
      estado.aliado.mesa.forEach(u => { u.girada = false; u.noAtacaEsteTurno = true; });
      break;
    case "CLÁUSULA DE EXCLUSIVIDAD":
      estado.rival.bloqueoArtistasTurnos = 1;
      break;
    default:
      robarCarta(estado.aliado, "Tú");
      break;
  }
}

function tieneHabilidadGirar(u) {
  return [
    "TÉCNICO DE BOLO",
    "DJ DE LIVETIKTOK",
    "BOOKER DE SALA",
    "PRODUCTOR DE HABITACIÓN",
    "BEATMAKER EN LA SOMBRA",
    "FILMMAKER DE VIDEOCLIPS",
    "CAMELLO DE BEATS",
    "GITANA DE LA SUERTE",
    "CANTAOR DE FUEGO",
    "VIGÍA DE LA AZOTEA"
  ].includes(u.nombre);
}

function activarHabilidadGirar(u) {
  if (u.girada || !estado.esTurnoJugador) return;
  girandoUnidad(u, estado.aliado, estado.rival, "Tú", "Rival");

  if (u.nombre === "TÉCNICO DE BOLO") {
    const arts = estado.aliado.mesa.filter(x => x.tipo_clase.includes("Artista"));
    if (arts.length > 0) {
      pedirSeleccion("Técnico de Bolo (subida permanente):", arts, x => `${x.nombre} (${x.dadoActual})`, el => {
        el.dadoActual = subirNivelDado(el.dadoActual);
      });
    }
  } else if (u.nombre === "CAMELLO DE BEATS") {
    estado.aliado.descuentoGlobal += 2;
    logAccion("🎧 Camello de Beats: próxima carta cuesta -2 en D20.");
  } else if (u.nombre === "GITANA DE LA SUERTE") {
    robarCarta(estado.aliado, "Tú");
    if (estado.aliado.mano.length > 0) {
      pedirSeleccion("Gitana de la Suerte: elige 1 carta de tu mano para descartar:", estado.aliado.mano, c => c.nombre, c => {
        estado.aliado.mano = estado.aliado.mano.filter(x => x.uid !== c.uid);
        estado.aliado.cementerio.push(c);
      });
    }
  } else if (u.nombre === "CANTAOR DE FUEGO") {
    const otros = estado.aliado.mesa.filter(x => x.uid !== u.uid);
    if (otros.length > 0) {
      pedirSeleccion("Cantaor de Fuego: da +2 al dado este turno a:", otros, x => x.nombre, el => {
        el.bonusDado += 2;
      });
    }
  } else if (u.nombre === "VIGÍA DE LA AZOTEA" && estado.rival.mesa.length > 0) {
    pedirSeleccion("Vigía de la Azotea: baja 1 nivel el dado de:", estado.rival.mesa, x => `${x.nombre} (${x.dadoActual})`, el => {
      el.dadoTempAnterior = el.dadoActual;
      el.dadoActual = bajarNivelDado(el.dadoActual);
    });
  } else if (u.nombre === "BOOKER DE SALA") {
    buscarEnMazoJugador(c => c.tipo_clase.includes("Artista"), "Booker: elige Artista:");
  } else if (u.nombre === "BEATMAKER EN LA SOMBRA") {
    buscarEnMazoJugador(c => c.tipo_clase.includes("Equipo"), "Beatmaker: elige Equipo:");
  } else if (u.nombre === "PRODUCTOR DE HABITACIÓN") {
    estado.aliado.descuentoArtista = 3;
  } else if (u.nombre === "DJ DE LIVETIKTOK") {
    const t = tirarDado("D4");
    animarDado(`D4: ${t}`);
    if (t === 4) estado.aliado.mesa.forEach(x => { if (x.tipo_clase.includes("Artista")) x.bonusDado += 1; });
  }
  actualizarUI();
  sincronizarSalaOnline();
}

function seleccionarAtacante(u) {
  if (!estado.esTurnoJugador || u.girada || u.esDefensor || u.noAtacaEsteTurno) return;
  estado.atacanteSeleccionado = u;
  actualizarUI();
  logAccion(`⚔️ ${u.nombre} listo: toca un rival o al Comandante enemigo.`);
}

function atacarObjetivo(objetivoUnidad = null) {
  const atk = estado.atacanteSeleccionado;
  if (!atk || !estado.esTurnoJugador) return;

  if (objetivoUnidad && objetivoUnidad.nombre === "EL LILLAS" && estado.rival.mesa.some(u => u.nombre === "EL BULAS")) {
    logAccion("🚫 El Lillas es intocable mientras El Bulas esté en mesa.");
    return;
  }

  const obligatorios = estado.rival.mesa.filter(u => !u.girada && (u.bloqueadorObligatorio || u.esDefensor));
  if (!objetivoUnidad && obligatorios.length > 0 && !atk.ignoraBloqueadores) {
    logAccion(`🛡️ Derrota primero a ${obligatorios[0].nombre}!`);
    return;
  }

  girandoUnidad(atk, estado.aliado, estado.rival, "Tú", "Rival");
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
    animarDado(`${tiroAtk} vs ${tiroDef}`);
    if (tiroAtk > tiroDef) {
      const dmg = tiroAtk - tiroDef;
      modificarCloud(estado.rival, -dmg, "Rival");
      if (atk.vinculoVital) modificarCloud(estado.aliado, dmg, "Tú");
      if (atk.nombre === "RRPP DE INSTAGRAM") modificarCloud(estado.aliado, 2, "Tú");
      logAccion(`💥 ${atk.nombre} golpea por ${dmg} de Cloud!`);
    } else {
      logAccion(`🛡️ Bloqueado (${tiroAtk} vs ${tiroDef}).`);
    }
  } else {
    const tiroDef = tirarDado(objetivoUnidad.dadoActual) + objetivoUnidad.bonusDado;
    animarDado(`${tiroAtk} vs ${tiroDef}`);
    if (tiroAtk > tiroDef) {
      destruirUnidadRival(objetivoUnidad);
      if (atk.maletinCache) modificarCloud(estado.aliado, 3, "Tú");
      if (atk.cadenonOro) robarCarta(estado.aliado, "Tú");
      logAccion(`💀 ${atk.nombre} destruye a ${objetivoUnidad.nombre}!`);
    } else if (tiroAtk < tiroDef) {
      destruirUnidadAliada(atk);
      if (objetivoUnidad.nombre === "REY DEL VERTEDERO") destruirUnidadAliada(atk);
      logAccion(`💥 ${objetivoUnidad.nombre} destruye a ${atk.nombre}.`);
    } else {
      if (!objetivoUnidad.sobreviveEmpate) destruirUnidadRival(objetivoUnidad);
      if (!atk.sobreviveEmpate) destruirUnidadAliada(atk);
      logAccion(`⚔️ Empate (${tiroAtk}).`);
    }
  }

  comprobarVictoria();
  actualizarUI();
  sincronizarSalaOnline();
}

function pasarTurno() {
  if (!estado.esTurnoJugador) return;
  estado.esTurnoJugador = false;
  estado.atacanteSeleccionado = null;
  estado.aliado.bonusProximoDado = 0;

  if (estado.aliado.mesa.some(u => u.granadaNegra)) {
    modificarCloud(estado.aliado, -1, "Tú");
  }

  estado.aliado.mesa.filter(u => u.robadaTemporal).forEach(u => {
    u.robadaTemporal = false;
    estado.aliado.mesa = estado.aliado.mesa.filter(x => x.uid !== u.uid);
    if (estado.rival.mesa.length < 4) estado.rival.mesa.push(u);
  });

  estado.aliado.mesa.forEach(u => {
    u.bonusDado = u.granadaNegra ? 2 : 0;
    u.dobleTiradaAtaque = false;
    if (u.dadoTempAnterior) {
      u.dadoActual = u.dadoTempAnterior;
      delete u.dadoTempAnterior;
    }
  });
  estado.rival.mesa.forEach(u => {
    if (u.dadoTempAnterior) {
      u.dadoActual = u.dadoTempAnterior;
      delete u.dadoTempAnterior;
    }
  });

  if (online.activo) {
    if (online.rol === "guest") estado.turno++;
    estado.rival.mesa.forEach(u => {
      if (u.congeladoTurnos > 0) { u.congeladoTurnos--; }
      else { u.girada = false; u.noAtacaEsteTurno = false; }
    });
    estado.rival.habilidadLiderUsada = false;
    robarCarta(estado.rival, "Rival");
    logAccion(`Turno pasado al rival (Sala ${online.codigoSala})`);
    actualizarUI();
    sincronizarSalaOnline(online.rol === "host" ? "guest" : "host");
    return;
  }

  actualizarUI();
  setTimeout(() => {
    estado.rival.mesa.forEach(u => {
      if (u.congeladoTurnos > 0) { u.congeladoTurnos--; }
      else { u.girada = false; u.noAtacaEsteTurno = false; }
    });
    robarCarta(estado.rival, "Rival");
    const maxInt = estado.rival.toqueDeQuedaTurnos > 0 ? 1 : maxIntentosTurno();
    estado.rival.toqueDeQuedaTurnos = 0;

    for (let i = 0; i < maxInt; i++) {
      if (estado.rival.mano.length === 0) break;
      const c = estado.rival.mano.shift();
      if (!c.tipo_clase.includes("Evento") && !c.tipo_clase.includes("Equipo") && estado.rival.mesa.length < 4 && tirarDado("D20") >= c.costeNum) {
        estado.rival.mesa.push(crearUnidadEnMesa(c));
      } else {
        estado.rival.cementerio.push(c);
      }
    }
    estado.rival.mesa.forEach(u => {
      if (u.girada || u.esDefensor) return;
      u.girada = true;
      const tA = tirarDado(u.dadoActual);
      const tD = tirarDado(estado.aliado.lider.dado_combate);
      if (tA > tD) modificarCloud(estado.aliado, -(tA - tD), "Tú");
    });

    comprobarVictoria();
    estado.turno++;
    estado.esTurnoJugador = true;
    estado.intentosUsados = 0;
    estado.aliado.habilidadLiderUsada = false;
    estado.aliado.toqueDeQuedaTurnos = Math.max(0, estado.aliado.toqueDeQuedaTurnos - 1);
    estado.aliado.mesa.forEach(u => {
      if (u.congeladoTurnos > 0) { u.congeladoTurnos--; }
      else { u.girada = false; u.noAtacaEsteTurno = false; }
    });
    robarCarta(estado.aliado, "Tú");
    actualizarUI();
    logAccion(`Turno ${estado.turno} · Tu turno.`);
  }, 800);
}

function comprobarVictoria() {
  if (estado.aliado.cloud >= 40 || estado.rival.cloud <= 0) {
    alert("🏆 ¡VICTORIA! Has alcanzado la cima del Cloud.");
    location.reload();
  } else if (estado.rival.cloud >= 40 || estado.aliado.cloud <= 0) {
    alert("💀 DERROTA. El rival se quedó con toda la escena.");
    location.reload();
  }
}

function abrirInspector(carta, accionesHtml = "") {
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
  document.getElementById("modal-desc").textContent = `${carta.nombre} · ${carta.texto_efecto}`;
  document.getElementById("modal-botones").innerHTML = accionesHtml;
  modal.classList.remove("oculto");
}

function actualizarUI() {
  document.getElementById("rival-lider-img").src = estado.rival.lider.imgUrl;
  document.getElementById("rival-lider-nombre").textContent = estado.rival.lider.nombre;
  document.getElementById("rival-lider-dado").textContent = `DEF: ${estado.rival.lider.dado_combate}`;
  document.getElementById("rival-cloud").textContent = estado.rival.cloud;
  document.getElementById("rival-mazo-count").textContent = estado.rival.mazo.length;
  document.getElementById("rival-mano-count").textContent = estado.rival.mano.length;
  document.getElementById("rival-cem-count").textContent = estado.rival.cementerio.length;

  document.getElementById("aliado-lider-img").src = estado.aliado.lider.imgUrl;
  document.getElementById("aliado-lider-nombre").textContent = estado.aliado.lider.nombre;
  document.getElementById("aliado-lider-dado").textContent = `DEF: ${estado.aliado.lider.dado_combate}`;
  document.getElementById("aliado-cloud").textContent = estado.aliado.cloud;
  document.getElementById("aliado-mazo-count").textContent = estado.aliado.mazo.length;
  document.getElementById("aliado-cem-count").textContent = estado.aliado.cementerio.length;

  document.getElementById("indicador-turno").textContent = estado.esTurnoJugador
    ? `TURNO ${estado.turno} · TU TURNO`
    : `TURNO ${estado.turno} · ESPERANDO RIVAL`;
  document.getElementById("indicador-intentos").textContent = `INVOCACIONES: ${estado.intentosUsados} / ${maxIntentosTurno()}`;
  document.getElementById("btn-pasar-turno").disabled = !estado.esTurnoJugador;
  document.getElementById("btn-habilidad-lider").disabled = !estado.esTurnoJugador || estado.aliado.habilidadLiderUsada;

  const mesaAliado = document.getElementById("aliado-mesa");
  mesaAliado.innerHTML = "";
  estado.aliado.mesa.forEach(u => {
    const slot = document.createElement("div");
    slot.className = `slot-carta ${u.girada ? "girada" : ""} ${estado.atacanteSeleccionado?.uid === u.uid ? "atacante-sel" : ""}`;
    slot.innerHTML = `<img src="${u.imgUrl}" onerror="this.style.display='none'" /><span class="slot-badge">${u.dadoActual}</span>`;
    slot.onclick = () => {
      if (!estado.esTurnoJugador || u.girada) { abrirInspector(u); return; }
      let botones = "";
      if (!u.esDefensor && !u.noAtacaEsteTurno) botones += `<button class="btn-neon" onclick="cerrarModal(); seleccionarAtacantePorUid('${u.uid}')">⚔️ ATACAR (${u.dadoActual})</button>`;
      if (tieneHabilidadGirar(u)) botones += `<button class="btn-mini cyan" style="padding:10px;" onclick="cerrarModal(); activarGirarPorUid('${u.uid}')">🔄 GIRAR HABILIDAD</button>`;
      abrirInspector(u, botones);
    };
    mesaAliado.appendChild(slot);
  });

  const mesaRival = document.getElementById("rival-mesa");
  mesaRival.innerHTML = "";
  estado.rival.mesa.forEach(u => {
    const slot = document.createElement("div");
    slot.className = `slot-carta ${u.girada ? "girada" : ""}`;
    slot.innerHTML = `<img src="${u.imgUrl}" onerror="this.style.display='none'" /><span class="slot-badge">${u.dadoActual}</span>`;
    slot.onclick = () => {
      if (estado.atacanteSeleccionado) atacarObjetivo(u);
      else abrirInspector(u);
    };
    mesaRival.appendChild(slot);
  });

  const manoEl = document.getElementById("aliado-mano");
  manoEl.innerHTML = "";
  estado.aliado.mano.forEach(carta => {
    const div = document.createElement("div");
    div.className = "carta-mano";
    div.innerHTML = `<img src="${carta.imgUrl}" onerror="this.style.display='none'" /><span class="coste-pill">${carta.coste_o_cloud}</span><div class="mini-texto-card"><strong>${carta.nombre}</strong><span>${carta.dado_combate}</span></div>`;
    div.onclick = () => {
      const btn = `<button class="btn-neon" onclick="cerrarModal(); intentarInvocarPorUid('${carta.uid}')">INVOCAR (COSTE D20: ${carta.coste_o_cloud})</button>`;
      abrirInspector(carta, btn);
    };
    manoEl.appendChild(div);
  });
}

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
    document.querySelectorAll(".filtro-btn").forEach(b => b.classList.remove("activo"));
    btn.classList.add("activo");
    filtroDeckActual = btn.dataset.filtro;
    renderCatalogoDeckbuilder();
  };
});

document.getElementById("btn-db-limpiar").onclick = () => { mazoEditando = {}; renderCatalogoDeckbuilder(); };
document.getElementById("btn-db-auto").onclick = () => {
  const auto = construirMazo20Auto(liderSeleccionado);
  mazoEditando = {};
  auto.forEach(c => { mazoEditando[c.idx] = (mazoEditando[c.idx] || 0) + 1; });
  renderCatalogoDeckbuilder();
};
document.getElementById("btn-guardar-mazo").onclick = () => {
  localStorage.setItem(claveStorageLider(liderSeleccionado), JSON.stringify(mazoEditando));
  actualizarResumenMazoGuardado();
  document.getElementById("pantalla-deckbuilder").classList.remove("activa");
  document.getElementById("pantalla-inicio").classList.add("activa");
};
document.getElementById("btn-volver-inicio").onclick = () => {
  document.getElementById("pantalla-deckbuilder").classList.remove("activa");
  document.getElementById("pantalla-inicio").classList.add("activa");
};
document.getElementById("btn-exportar-mazo").onclick = () => {
  const codigo = btoa(JSON.stringify(mazoEditando));
  navigator.clipboard?.writeText(codigo);
  prompt("Copia este código de mazo para pasarlo por WhatsApp:", codigo);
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