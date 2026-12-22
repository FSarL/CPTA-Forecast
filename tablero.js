(() => {
  "use strict";

  const id = (nombre) => document.getElementById(nombre);
  const datos = window.datosPronostico;
  if (!datos) {
    id("error").textContent = "Faltan los datos de la corrida. Abre el index.html generado por preparar_tablero.py.";
    id("error").hidden = false;
    return;
  }
  const revision = datos.revision;
  const recursoVersionado = (ruta) => datos.version_paquete ? `${ruta}?v=${datos.version_paquete}` : ruta;

  const {
    temperatura_zonal: temperatura, pronostico_zonal_diario: diario,
    aps_diagnostico: aps, trasvase_diagnostico: trasvase, condiciones_atmosfericas_zonales: condiciones,
  } = datos.productos;
  const zonas = ["NORTE", "SUR", "ESTE", "OESTE"];
  const dias = [...new Set(diario.map((fila) => fila.fecha_inicio_lima))].sort();
  const niveles = [...new Set(trasvase.map((fila) => fila.nivel_hpa))];
  const horas = trasvase.filter((fila) => fila.nivel_hpa === niveles[0]);
  const vistas = ["integrado", "zonas", "aparente", "aps", "trasvase", "costa", "nubosidad", "verificacion"];
  const estados = {
    senal_potencial: "Señal potencial",
    sin_continuidad: "Sin continuidad NE–SE",
    sin_cobertura_continua: "Sin cobertura continua",
  };
  const estado = { zona: "ESTE", dia: dias[0] };
  const formatoLima = (opciones) => new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", ...opciones });
  const fechaCorta = formatoLima({ day: "numeric", month: "short" });
  const fechaDia = formatoLima({ weekday: "short", day: "numeric", month: "short" });
  const fechaHora = formatoLima({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const fechaCompleta = formatoLima({ day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const hora = formatoLima({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const fechaUTC = new Intl.DateTimeFormat("es-PE", {
    timeZone: "UTC", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });

  function valorNumerico(valor) {
    if (valor === "" || valor == null) return null;
    const n = Number(valor);
    return Number.isFinite(n) ? n : null;
  }

  function medir(valor, unidad, decimales = 1) {
    const n = valorNumerico(valor);
    if (n === null) return "—";
    const texto = new Intl.NumberFormat("es-PE", { maximumFractionDigits: decimales }).format(n);
    return unidad ? `${texto} ${unidad}` : texto;
  }

  function diaLocal(fecha) {
    return new Date(`${fecha}T12:00:00-05:00`);
  }

  function textoZona(zona) {
    return zona[0] + zona.slice(1).toLowerCase();
  }

  function crear(tipo, texto) {
    const nodo = document.createElement(tipo);
    if (texto !== undefined) nodo.textContent = texto;
    return nodo;
  }

  function configurarOpciones(control, opciones, inicial) {
    control.replaceChildren(...opciones.map(([valor, texto]) => new Option(texto, valor)));
    control.value = inicial;
  }

  function dibujarMetricas(destino, valores) {
    const tarjetas = valores.map(([etiqueta, cifra, nota, estilo]) => {
      const tarjeta = crear("div");
      tarjeta.className = "metrica";
      if (estilo) tarjeta.dataset[estilo] = "";
      const detalle = crear("dd", cifra);
      if (nota) detalle.append(crear("small", nota));
      tarjeta.append(crear("dt", etiqueta), detalle);
      return tarjeta;
    });
    id(destino).replaceChildren(...tarjetas);
  }

  function filaTabla(rotulo, columnas) {
    const fila = crear("tr");
    const titulo = crear("th", rotulo);
    titulo.scope = "row";
    fila.append(titulo, ...columnas.map((valor) => crear("td", valor)));
    return fila;
  }

  function seleccion() {
    return diario.find((fila) => fila.zona === estado.zona && fila.fecha_inicio_lima === estado.dia);
  }

  function vientoDesde(rumbo) {
    const valor = valorNumerico(rumbo);
    if (valor === null) return "Dirección sin dato";
    const cardinal = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"][Math.floor((valor + 22.5) / 45) % 8];
    return `Desde ${cardinal} · ${medir(valor, "°", 0)}`;
  }

  function dibujarZonas() {
    const d = seleccion();
    id("ventana-dia").textContent = `${fechaHora.format(new Date(d.desde_lima))} a ${fechaHora.format(new Date(d.hasta_lima))} PET`;
    for (const button of id("zonas-opciones").children) {
      button.setAttribute("aria-pressed", String(button.value === estado.zona));
    }
    for (const button of id("dias").children) {
      button.setAttribute("aria-pressed", String(button.value === estado.dia));
    }
    dibujarMetricas("metricas-zona", [
      ["Máxima / mínima", `${medir(d.tmax_media_c, "", 1)} / ${medir(d.tmin_media_c, "°C", 1)}`, "Temperatura a 2 m", "destacado"],
      ["Temperatura media", medir(d.temperatura_media_diaria_c, "°C"), "Ventana de 24 h"],
      ["Humedad relativa", medir(d.humedad_relativa_media_pct, "%"), "Promedio a 2 m"],
      ["Viento medio", medir(d.viento_rapidez_media_ms, "m/s"), vientoDesde(d.viento_direccion_desde_deg)],
    ]);

    const pronosticos = diario.filter((f) => f.zona === estado.zona)
      .sort((a, b) => a.fecha_inicio_lima.localeCompare(b.fecha_inicio_lima));
    id("tabla-diaria").tBodies[0].replaceChildren(...pronosticos.map((f) => {
      const fila = filaTabla(fechaDia.format(diaLocal(f.fecha_inicio_lima)), [
        medir(f.tmax_media_c, "°C"), medir(f.tmin_media_c, "°C"), medir(f.temperatura_media_diaria_c, "°C"),
      ]);
      if (f.fecha_inicio_lima === estado.dia) fila.dataset.seleccionado = "";
      return fila;
    }));

    const diagnosticos = condiciones.filter((f) => f.zona === estado.zona &&
      Number(f.paso_h) >= Number(d.paso_inicio_h) && Number(f.paso_h) < Number(d.paso_fin_h))
      .sort((a, b) => Number(a.paso_h) - Number(b.paso_h));
    id("tabla-condiciones").tBodies[0].replaceChildren(...diagnosticos.map((f) => {
      const conSenal = niveles.filter((nivel) => f[`estado_trasvase_regional_${nivel}_hpa`] === "senal_potencial");
      const conCobertura = niveles.some((nivel) => f[`estado_trasvase_regional_${nivel}_hpa`] === "sin_continuidad");
      const senal = conSenal.length ? `${conSenal.join(", ")} hPa` : (conCobertura ? "Sin señal" : "Sin cobertura continua");
      return filaTabla(hora.format(new Date(f.validez_lima)), [
        medir(f.humedad_relativa_2m_pct, "%"), medir(f.q_850_g_kg_medio, "g/kg"), medir(f.omega_500_pa_s_medio, "Pa/s", 3),
        senal,
      ]);
    }));
    for (const poligono of id("mapa-zonas")?.querySelectorAll("[data-zona]") ?? []) {
      poligono.setAttribute("aria-pressed", String(poligono.dataset.zona === estado.zona));
    }
    dibujarTemperatura();
  }

  function dibujarTemperatura() {
    const canvas = id("grafico-temperatura");
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const factor = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * factor);
    canvas.height = Math.round(height * factor);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(factor, factor);
    const serie = temperatura.filter((f) => f.zona === estado.zona)
      .map((f) => [Number(f.paso_h), valorNumerico(f.temperatura_media_c)]).sort((a, b) => a[0] - b[0]);
    const grados = serie.flatMap(([, t]) => t === null ? [] : [t]);
    if (!grados.length) return;
    const min = Math.min(...grados);
    const max = Math.max(...grados);
    const intervalo = Math.max(1, Math.ceil((max - min) / 4));
    const inferior = Math.floor(min / intervalo) * intervalo;
    const superior = Math.max(inferior + intervalo, Math.ceil(max / intervalo) * intervalo);
    const margen = { izq: 41, der: 19, arriba: 12, abajo: 30 };
    const ancho = width - margen.izq - margen.der;
    const alto = height - margen.arriba - margen.abajo;
    const x = (paso) => margen.izq + (paso - serie[0][0]) * ancho / (serie.at(-1)[0] - serie[0][0]);
    const y = (t) => margen.arriba + (superior - t) * alto / (superior - inferior);
    const d = seleccion();
    ctx.fillStyle = "#e2f2fa";
    ctx.fillRect(x(Number(d.paso_inicio_h)), margen.arriba, x(Number(d.paso_fin_h)) - x(Number(d.paso_inicio_h)), alto);
    ctx.font = "12px Segoe UI, sans-serif";
    ctx.textBaseline = "middle";
    ctx.textAlign = "right";
    for (let t = inferior; t <= superior; t += intervalo) {
      ctx.strokeStyle = "#dce7ee";
      ctx.beginPath();
      ctx.moveTo(margen.izq, y(t));
      ctx.lineTo(width - margen.der, y(t));
      ctx.stroke();
      ctx.fillStyle = "#4d6276";
      ctx.fillText(`${t}°`, margen.izq - 7, y(t));
    }
    ctx.textAlign = "center";
    for (const f of diario.filter((fila) => fila.zona === estado.zona)) {
      const etiqueta = fechaCorta.format(diaLocal(f.fecha_inicio_lima));
      ctx.fillText(etiqueta, x((Number(f.paso_inicio_h) + Number(f.paso_fin_h)) / 2), height - 12);
    }
    ctx.beginPath();
    ctx.strokeStyle = "#075d88";
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    let continuar = false;
    for (const [paso, temp] of serie) {
      if (temp === null) continuar = false;
      else if (continuar) ctx.lineTo(x(paso), y(temp));
      else {
        ctx.moveTo(x(paso), y(temp));
        continuar = true;
      }
    }
    ctx.stroke();
    canvas.setAttribute("aria-label", `Temperatura media de ${textoZona(estado.zona)} cada 3 horas, entre ${medir(min, "°C")} y ${medir(max, "°C")}.`);
  }

  function coordenada(valor, hemisferios) {
    const n = valorNumerico(valor);
    return n === null ? "—" : `${medir(Math.abs(n), "", 2)}° ${hemisferios[Number(n < 0)]}`;
  }

  function dibujarAPS() {
    const fila = aps.find((f) => f.paso_h === id("hora-aps").value);
    const centro = fila.criterio === "sin_centro" ? "Sin centro detectado" :
      `${coordenada(fila.centro_lat, ["N", "S"])} · ${coordenada(fila.centro_lon, ["E", "O"])}`;
    dibujarMetricas("metricas-aps", [
      ["Presión del centro", medir(fila.presion_centro_hpa, "hPa"), "Nivel medio del mar", "destacado"],
      ["Gradiente APS–Lima", medir(fila.gradiente_pa_km, "Pa/km", 3), "Diferencia por distancia"],
      ["Distancia a Lima", medir(fila.distancia_km, "km", 0), "Desde el centro"],
      ["Ubicación del centro", centro, [
        fila.salto === "True" ? `Posible cambio de máximo · ${medir(fila.desplazamiento_desde_anterior_km, "km", 0)}` : "",
        fila.varios_maximos_comparables === "True" ? "Varios máximos comparables" : "",
        fila.cerca_del_borde === "True" ? "Cerca del borde de búsqueda" : "",
      ].filter(Boolean).join(" · "), "contexto"],
    ]);
  }

  function dibujarTrasvase() {
    const fila = trasvase.find((f) => f.paso_h === id("hora-trasvase").value && f.nivel_hpa === id("nivel-trasvase").value);
    const conectado = fila.estado === "senal_potencial";
    const prefijo = conectado ? "flujo_borde_oeste_conectado" : "flujo_borde_oeste";
    const angulo = fila[`${prefijo}_hacia_deg`];
    const rumbo = fila[`${prefijo}_hacia_cardinal`];
    const direccion = rumbo ? `${rumbo} · ${medir(angulo, "°", 0)}` : "—";
    const apoyo = conectado ? "Celdas conectadas" : "Celdas válidas del borde oeste";
    dibujarMetricas("metricas-trasvase", [
      ["Diagnóstico regional", estados[fila.estado], `${fila.pasos_consecutivos_con_senal} pasos consecutivos con señal`, "contexto"],
      ["Flujo de humedad hacia", direccion, apoyo, "destacado"],
      ["Intensidad del flujo de humedad", medir(fila[`${prefijo}_magnitud_g_kg_m_s`], "(g/kg)·m/s", 2), apoyo],
      ["Celdas conectadas", medir(fila.celdas_conectadas_corredor, "", 0), "En el corredor exploratorio"],
    ]);
  }

  function cambiarMapa() {
    const paso = id("hora-mapa").value;
    const ruta = recursoVersionado(`datos/trasvase_f${paso.padStart(3, "0")}.png`);
    id("mapa-trasvase").src = ruta;
    id("mapa-trasvase").alt = `Humedad y viento a 700, 600 y 500 hPa, +${paso} horas de pronóstico.`;
    id("enlace-mapa").href = ruta;
  }

  const categoriasNubes = {
    BKN_OVC_base_inferior_1500m: "BKN u OVC < 1.500 m",
    BKN_OVC_base_1500m_o_mayor: "BKN u OVC ≥ 1.500 m",
    BKN_OVC_base_indeterminada: "BKN u OVC con base indeterminada",
    FEW_SCT: "FEW o SCT",
    VV: "Visibilidad vertical",
    sin_reporte: "Sin reporte emparejado",
    sin_codigo_de_cielo: "Cielo sin código",
  };

  function actualizarTabla(idTabla, filas, columnas, mensaje) {
    const cuerpo = id(idTabla).tBodies[0];
    if (filas.length) cuerpo.replaceChildren(...filas);
    else {
      const fila = crear("tr");
      const celda = crear("td", mensaje);
      celda.colSpan = columnas;
      fila.append(celda);
      cuerpo.replaceChildren(fila);
    }
  }

  function dibujarNubosidad() {
    const zona = id("nubes-zona").value;
    const dia = diario.find((f) => f.zona === zona && f.fecha_inicio_lima === id("nubes-dia").value);
    const inicio = Number(dia.paso_inicio_h);
    const final = Number(dia.paso_fin_h);
    const delDia = (f) => Number(f.paso_h) >= inicio && Number(f.paso_h) < final;
    const porZona = (f) => f.zona === zona && delDia(f);
    const directo = datos.productos.nubosidad_zonal ?? [];
    const fisica = datos.productos.diagnostico_nubosidad ?? [];

    id("descarga-nubes").hidden = id("figura-nubes").hidden = !directo.length;
    id("descarga-fisica").hidden = !fisica.length;
    if (directo.length) id("figura-nubes").querySelector("img").src = recursoVersionado("datos/nubosidad_zonal.png");
    actualizarTabla("tabla-nubes", directo.filter(porZona).map((f) => filaTabla(hora.format(new Date(f.validez_lima)), [
      medir(f.nubosidad_baja_pct, "%"), medir(f.nubosidad_total_pct, "%"),
    ])), 3, "Pronóstico de nubosidad no disponible");

    const viento = (f, nivel) => f[`viento_${nivel}_rapidez_ms`] ?
      `${medir(f[`viento_${nivel}_rapidez_ms`], "m/s")} · ${vientoDesde(f[`viento_${nivel}_desde_deg`])}` : "—";
    actualizarTabla("tabla-fisica", fisica.filter(porZona).map((f) => filaTabla(hora.format(new Date(f.validez_lima)), [
      medir(f.hr_2m_pct, "%"), medir(f.t_menos_td_2m_c, "°C"), medir(f.q_925_g_kg, "g/kg"), medir(f.q_850_g_kg, "g/kg"),
      medir(f.theta_925_k, "K"), medir(f.theta_850_k, "K"), medir(f.delta_theta_850_menos_925_k, "K"),
      viento(f, "10m"), viento(f, "925"), medir(f.omega_850_pa_s, "Pa/s", 3), medir(f.gradiente_costero_sur_norte_pa_km, "Pa/km", 3),
    ])), 12, "Diagnóstico meteorológico no disponible");

  }

  const monitor = datos.monitoreo;
  const fechasGoes = [...new Set((monitor?.filas ?? []).map((fila) => fila.objetivo_lima.slice(0, 10)))].sort().reverse();
  const casosGoes = datos.verificaciones ?? [];
  const periodoLima = (periodo) => periodo.map((f) => fechaCompleta.format(new Date(f))).join(" – ") + " PET";

  function dibujarMonitoreo() {
    const zona = id("goes-zona").value;
    const dia = id("goes-dia").value;
    const fechas = monitor?.adquisiciones ?? [];
    const monitoreo = (monitor?.filas ?? []).filter((f) => f.zona === zona);
    const ultima = monitoreo.findLast((f) => f.estado === "observado");
    const escena = fechas.at(-1);
    id("estado-goes").textContent = escena ? `Última adquisición disponible · ${fechaCompleta.format(new Date(escena))} PET` : "Monitoreo satelital sin datos disponibles";
    if (ultima && ultima.observacion_utc !== escena) {
      id("estado-goes").textContent += ` · Último dato válido de ${textoZona(zona)} · ${fechaCompleta.format(new Date(ultima.observacion_utc))} PET`;
    }
    if (monitor?.actualizacion) {
      id("estado-goes").textContent += ` · Actualización · ${fechaCompleta.format(new Date(monitor.actualizacion))} PET`;
    }
    if (monitor) id("periodo-goes").textContent = `Serie de ${periodoLima(monitor.periodo)}`;
    id("descarga-monitoreo").hidden = !monitor;
    const etiquetas = { observado: "Observado", pendiente_observacion: "Pendiente de observación", sin_escena: "Sin escena en la tolerancia",
      sin_pixeles_validos: "Sin píxeles válidos", error_adquisicion: "Error de adquisición" };
    actualizarTabla("tabla-monitoreo", monitoreo.filter((f) => f.objetivo_lima.startsWith(dia)).map((f) => filaTabla(hora.format(new Date(f.objetivo_lima)), [
      f.observacion_utc ? hora.format(new Date(f.observacion_utc)) : "—", medir(f.nubosidad_pct, "%"),
      medir(f.area_valida_pct, "%"), etiquetas[f.estado] ?? f.estado,
    ])), 5, "Sin horarios de observación para esta fecha");
    if (revision) {
      const disponibles = Object.entries(revision.escenas).filter(([utc]) => fechaCalendarioPet(utc) === dia).reverse();
      const selector = id("goes-escena");
      const anterior = selector.value;
      configurarOpciones(selector, disponibles.map(([utc]) => [utc, `Objetivo ${hora.format(new Date(utc))} PET`]),
        disponibles.some(([utc]) => utc === anterior) ? anterior : disponibles[0]?.[0]);
      selector.disabled = !disponibles.length;
      dibujarEscenaGoes();
    }
  }

  function fechaCalendarioPet(utc) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(utc));
  }

  function dibujarEscenaGoes() {
    const figura = id("mapa-goes-figura");
    if (!figura) return;
    const objetivo = id("goes-escena").value;
    const escena = revision.escenas[objetivo];
    const imagen = figura.querySelector("img");
    figura.hidden = false;
    imagen.hidden = !escena;
    if (!escena) {
      id("escaneo-goes").textContent = "Sin escena válida para esta fecha. La tabla conserva los horarios faltantes.";
      return;
    }
    const dato = monitor.filas.find((f) => f.objetivo_utc === objetivo && f.zona === id("goes-zona").value);
    imagen.src = recursoVersionado(`datos/escenas_goes/${escena.archivo}`);
    id("escaneo-goes").textContent = `Escaneo ${fechaCompleta.format(new Date(escena.escaneo_utc))} PET · DQF 0 · Área válida en ${textoZona(id("goes-zona").value)} ${medir(dato?.area_valida_pct, "%")}`;
  }

  function dibujarMetar() {
    if (!id("metar-dia")) return;
    const metar = datos.productos.contraste_nubosidad_spjc ?? [];
    const capas = datos.productos.contraste_nubosidad_spjc_capas ?? [];
    const estadisticos = datos.productos.contraste_nubosidad_spjc_estadisticos ?? [];
    id("descargas-metar").hidden = id("figura-metar").hidden = !metar.length;
    if (metar.length) id("figura-metar").querySelector("img").src = "datos/contraste_nubosidad_spjc_cajas.png";
    const dia = diario.find((f) => f.zona === estado.zona && f.fecha_inicio_lima === id("metar-dia").value);
    const delDia = (f) => Number(f.paso_h) >= Number(dia.paso_inicio_h) && Number(f.paso_h) < Number(dia.paso_fin_h);
    actualizarTabla("tabla-metar", metar.filter(delDia).map((f) => {
      const alturas = capas.filter((c) => c.paso_h === f.paso_h).map((c) => {
        const alt = c.cantidad === "VV" ? c.visibilidad_vertical_ft_agl : c.base_ft_agl;
        return `${c.cantidad} ${medir(alt, "ft", 0)}`;
      });
      return filaTabla(hora.format(new Date(f.validez_ifs_lima)), [
        medir(f.lcc_ifs_pct, "%"), f.observacion_utc ? `${f.observacion_utc.slice(11, 16)}Z` : "—",
        medir(f.desfase_min, "min", 1), alturas.join(" · ") || "—", categoriasNubes[f.categoria_observada] ?? f.categoria_observada,
      ]);
    }), 6, "Contraste SPJC no disponible");
    actualizarTabla("tabla-estadisticos", estadisticos.map((f) => filaTabla(categoriasNubes[f.categoria] ?? f.categoria, [
      f.casos, f.lcc_valido, medir(f.mediana_pct, "%"),
      f.p25_pct ? `${medir(f.p25_pct, "", 1)}–${medir(f.p75_pct, "%", 1)}` : "—",
    ])), 5, "Estadísticos no disponibles");
  }

  const metodoVerificacion = "malla_ifs_area_comun";
  const horasTres = 3 * 3600e3;
  let modoVerificacion = "reciente";
  const plazosVerificacion = { reciente: "1", corrida: "todos" };

  function universoVerificacion() {
    const reciente = modoVerificacion === "reciente";
    const caso = casosGoes.find((c) => c.id === id("caso-goes").value);
    const plazo = id("verif-horizonte").value;
    const corte = Date.parse(revision?.fecha_corte_pet ?? monitor?.actualizacion ?? datos.generacion);
    const hoy = fechaCalendarioPet(corte);
    const desde = fechaCalendarioPet(corte - 4 * 86400e3);
    const fuentes = reciente ? casosGoes : caso ? [caso] : [];
    const pares = new Map();
    for (const fuente of fuentes) for (const f of fuente.pares) {
      const paso = Number(f.paso_h);
      const dia = f.validez_lima.slice(0, 10);
      if (f.metodo !== metodoVerificacion || (plazo !== "todos" && Math.floor((paso - 6) / 24) + 1 !== Number(plazo))) continue;
      if (reciente && (dia < desde || dia > hoy || Date.parse(f.validez_utc) > corte)) continue;
      const clave = `${f.zona}|${Date.parse(f.validez_utc)}`;
      const anterior = pares.get(clave);
      const valido = estadoPar(f, corte) === "valido";
      const anteriorValido = anterior && estadoPar(anterior, corte) === "valido";
      if (!anterior || (valido && !anteriorValido) ||
          (valido === anteriorValido && paso < Number(anterior.paso_h))) pares.set(clave, f);
    }
    return { reciente, caso, plazo, corte, hoy, desde, pares: [...pares.values()].sort((a, b) => Date.parse(a.validez_utc) - Date.parse(b.validez_utc)) };
  }

  function estadoPar(f, corte) {
    if (Date.parse(f.validez_utc) > corte) return "futuro";
    const escaneo = Date.parse(f.observacion_utc);
    if (f.estado === "pendiente_observacion" || !Number.isFinite(escaneo) || escaneo > corte) return "sin_escena";
    const desfase = Math.abs(escaneo - Date.parse(f.validez_utc)) / 60_000;
    const area = valorNumerico(f.area_comun_pct);
    if (f.estado === "valido" && desfase <= 10 && area !== null && area >= 80 - 1e-9 &&
        valorNumerico(f.error_pp) !== null) return "valido";
    return "excluido";
  }

  function metricasVerificacion(validos) {
    const media = (v) => v.reduce((s, x) => s + x, 0) / v.length;
    const mediaCuadrados = (v) => media(v.map((x) => x ** 2));
    const n = validos.length;
    if (!n) return { n, sesgo_pp: null, mae_pp: null, rmse_pp: null, pearson_r: null };
    const errores = validos.map((f) => Number(f.error_pp));
    const coberturas = validos.filter((f) => valorNumerico(f.tcc_ifs_pct) !== null && valorNumerico(f.acmf_pct) !== null);
    let pearson = null;
    if (coberturas.length === n && n >= 3) {
      const ifs = coberturas.map((f) => Number(f.tcc_ifs_pct));
      const obs = coberturas.map((f) => Number(f.acmf_pct));
      const mi = media(ifs);
      const mo = media(obs);
      const ai = ifs.map((v) => v - mi);
      const ao = obs.map((v) => v - mo);
      const di = Math.sqrt(mediaCuadrados(ai));
      const dobs = Math.sqrt(mediaCuadrados(ao));
      if (di > 1e-9 && dobs > 1e-9) pearson = media(ai.map((v, i) => v * ao[i])) / (di * dobs);
    }
    return { n, sesgo_pp: media(errores), mae_pp: media(errores.map(Math.abs)), rmse_pp: Math.sqrt(mediaCuadrados(errores)), pearson_r: pearson };
  }

  function textoPar(f) {
    const e = [
      `${fechaHora.format(new Date(f.validez_utc))} PET · ${textoZona(f.zona)}`,
      `IFS TCC ${medir(f.tcc_ifs_pct, "%", 2)} · GOES ACMF ${medir(f.acmf_pct, "%", 2)} · Diferencia ${textoConSigno(f.error_pp, "pp", 2)}`,
      `IFS ${fechaUTC.format(new Date(f.inicializacion_utc))} UTC · +${f.paso_h} h · Escaneo ${fechaHora.format(new Date(f.observacion_utc))} PET`,
    ];
    if (valorNumerico(f.area_comun_pct) !== null) e[2] += ` · Área común ${medir(f.area_comun_pct, "%", 2)}`;
    return e;
  }

  function graficoVerificacion(contenedor, validos, amplitud, hoy) {
    const porDia = new Map();
    const porValidez = new Map();
    for (const f of validos) {
      const dia = f.validez_lima.slice(0, 10);
      const instante = Date.parse(f.validez_utc);
      if (!porDia.has(dia)) porDia.set(dia, []);
      porDia.get(dia).push(instante);
      porValidez.set(instante, f);
    }
    const slots = [];
    const grupos = [];
    for (const [dia, horas] of porDia) {
      const inicio = slots.length;
      for (let ms = Math.min(...horas); ms <= Math.max(...horas); ms += horasTres) slots.push({ ms, par: porValidez.get(ms) });
      grupos.push({ inicio, fin: slots.length, dia });
    }
    const ns = "http://www.w3.org/2000/svg";
    const grafico = document.createElementNS(ns, "svg");
    const poner = (raiz, tag, attr, texto) => {
      const e = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attr)) e.setAttribute(k, v);
      if (texto != null) e.textContent = texto;
      raiz.append(e);
      return e;
    };
    const ancho = Math.max(316, slots.length * (slots.length > 10 ? 23 : 32) + 65, contenedor.clientWidth || 700);
    grafico.setAttribute("viewBox", `0 0 ${ancho} 257`);
    grafico.setAttribute("role", "group");
    grafico.setAttribute("aria-label", "Diferencia de nubosidad IFS menos GOES. Selecciona una barra para consultar el par.");
    grafico.style.width = `${ancho}px`;
    const inicio = 54, fin = ancho - 12;
    const paso = (fin - inicio) / slots.length;
    const y = (v) => 105 - v * 72 / amplitud;
    const x = (i) => inicio + (i + .5) * paso;
    poner(grafico, "text", { x: 8, y: 17, "font-weight": 700 }, "Diferencia de nubosidad (pp)");
    [-amplitud, -amplitud / 2, 0, amplitud / 2, amplitud].forEach((v) => {
      poner(grafico, "line", { x1: inicio, x2: fin, y1: y(v), y2: y(v), stroke: v ? "#dce5ec" : "#455d73", "stroke-width": v ? 1 : 1.5 });
      poner(grafico, "text", { x: inicio - 7, y: y(v) + 4, "text-anchor": "end" }, medir(v, "", 2));
    });
    const resumen = id("verif-par");
    const mostrar = (f) => resumen.replaceChildren(...textoPar(f).map((t, i) => crear(i ? "p" : "strong", t)));
    for (const { inicio: primero, fin: ultimo, dia } of grupos) {
      const medio = (x(primero) + x(ultimo - 1)) / 2;
      poner(grafico, "text", { x: medio, y: 220, "text-anchor": "middle" }, fechaCorta.format(diaLocal(dia)));
      if (dia === hoy) poner(grafico, "text", { x: medio, y: 234, "text-anchor": "middle", "font-size": 10 }, "Día en curso");
      if (primero) poner(grafico, "line", { x1: inicio + primero * paso, x2: inicio + primero * paso, y1: 31, y2: 201, stroke: "#a6b7c7", "stroke-dasharray": "3 4" });
      for (let i = primero; i < ultimo; i++) {
        if (paso >= 33 || i === primero || i === ultimo - 1 || (i - primero) % 2 === 0) {
          poner(grafico, "text", { x: x(i), y: 198, "text-anchor": "middle", "font-size": 10 }, hora.format(new Date(slots[i].ms)));
        }
      }
    }
    slots.forEach(({ ms, par }, i) => {
      if (!par) {
        const marca = poner(grafico, "text", { x: x(i), y: 182, "text-anchor": "middle", "aria-label": `${hora.format(new Date(ms))} PET, sin par válido` }, "×");
        poner(marca, "title", {}, `${fechaHora.format(new Date(ms))} PET · Sin par válido`);
        return;
      }
      const error = Number(par.error_pp);
      const barra = poner(grafico, "g", { class: "verif-barra", role: "button", tabindex: 0, "aria-label": textoPar(par).join(". ") });
      const anchoBarra = Math.min(paso * .72, 57);
      poner(barra, "rect", { class: "zona-pulsable", x: x(i) - paso / 2, y: 31, width: paso, height: 149, fill: "transparent" });
      poner(barra, "rect", { x: x(i) - anchoBarra / 2, y: Math.min(y(0), y(error)), width: anchoBarra,
        height: Math.max(Math.abs(y(error) - y(0)), 1.5), fill: error >= 0 ? "#9b3c1a" : "#075c83" });
      poner(barra, "title", {}, textoPar(par).join("\n"));
      barra.addEventListener("pointerenter", () => mostrar(par));
      barra.addEventListener("focus", () => mostrar(par));
      barra.addEventListener("click", () => mostrar(par));
      barra.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          mostrar(par);
        }
      });
    });
    poner(grafico, "text", { x: ancho / 2, y: 251, "text-anchor": "middle" }, "Fecha y hora PET");
    id("verif-leyenda").querySelector(".faltante").hidden = slots.every(({ par }) => par);
    const marco = crear("div");
    marco.className = "grafico-revision";
    if (ancho > contenedor.clientWidth) {
      marco.tabIndex = 0;
      marco.setAttribute("aria-label", "Gráfico con desplazamiento horizontal");
    }
    marco.append(grafico);
    contenedor.append(marco);
    resumen.hidden = false;
    mostrar(validos[0]);
  }

  function dibujarVerificacion() {
    const u = universoVerificacion();
    const zona = id("verif-zona").value;
    const filas = u.pares.filter((f) => f.zona === zona);
    const validos = filas.filter((f) => estadoPar(f, u.corte) === "valido");
    const fin = validos.at(-1);
    const alcance = u.reciente ? `Ventana PET del ${fechaCorta.format(diaLocal(u.desde))} al ${fechaCorta.format(diaLocal(u.hoy))}`
      : u.caso ? `IFS del ${fechaUTC.format(new Date(u.caso.inicializacion))} UTC` : "Sin corridas archivadas";
    const plazo = u.plazo === "todos" ? "Corrida completa" : `Día ${u.plazo} del pronóstico`;
    id("estado-verificacion").textContent = [textoZona(zona), alcance, plazo, fin && periodoLima([validos[0].validez_utc, fin.validez_utc]),
      "Método de área común"].filter(Boolean).join(" · ");
    const vista = id("verif-grafico");
    vista.replaceChildren();
    id("verif-par").hidden = !validos.length;
    id("verif-leyenda").hidden = !validos.length;
    if (validos.length) {
      const amplitud = Math.max(10, Math.ceil(Math.max(...u.pares.filter((p) => estadoPar(p, u.corte) === "valido")
        .map((p) => Math.abs(Number(p.error_pp)))) / 10) * 10);
      graficoVerificacion(vista, validos, amplitud, u.hoy);
    } else {
      const aviso = crear("p", "Aún no hay pares válidos para esta zona y horizonte.");
      aviso.className = "verif-vacio";
      vista.append(aviso);
    }
    const n = { valido: 0, sin_escena: 0, excluido: 0, futuro: 0 };
    filas.forEach((f) => { n[estadoPar(f, u.corte)]++; });
    const candidatos = filas.length;
    id("verif-muestra").textContent = candidatos ?
      `${n.valido + n.excluido} con observación disponible · ${n.excluido} excluidos por calidad · ${n.sin_escena} sin escena utilizable · ${n.futuro} futuros pendientes. ${validos.length < 10 ? "Contraste exploratorio. N limitado." : ""}` :
      "No hay horarios archivados en esta selección.";
    const m = metricasVerificacion(validos);
    const fila = crear("tr");
    const celdas = [
      `${m.n} / ${candidatos}`, m.sesgo_pp === null ? "—" : textoConSigno(m.sesgo_pp, "", 1),
      medir(m.mae_pp, "", 1), medir(m.rmse_pp, "", 1), medir(m.pearson_r, "", 2),
    ];
    fila.append(...celdas.map((celda) => crear("td", celda)));
    id("verif-metricas").setAttribute("aria-label", `Métricas de ${textoZona(zona)} · ${plazo}`);
    actualizarTabla("verif-metricas", [fila], 5, "");
    id("verif-corte").textContent = `Corte del archivo ${fechaCompleta.format(new Date(u.corte))} PET. El denominador corresponde a los horarios del horizonte y la zona seleccionados.`;
    id("descarga-pares").disabled = !candidatos;
    id("descarga-metricas").disabled = !candidatos;
    for (const [tipo, nombre] of [["pares", "goes19_pares_ifs"], ["metricas", "goes19_metricas_ifs"]]) {
      const enlace = id(`archivo-${tipo}-goes`);
      enlace.hidden = u.reciente || !u.caso;
      if (!enlace.hidden) enlace.href = recursoVersionado(`datos/verificacion/${u.caso.id}/${nombre}.csv`);
    }
  }

  function exportarVerificacion(tipo) {
    const u = universoVerificacion();
    const zona = id("verif-zona").value;
    const pares = u.pares.filter((f) => f.zona === zona);
    if (!pares.length) return;
    const filas = tipo === "pares" ? pares.map((f) => ({ ...f, estado_en_seleccion: estadoPar(f, u.corte) })) :
      [{ zona, modo: modoVerificacion, horizonte: u.plazo, corrida: u.caso?.inicializacion ?? "", metodo: metodoVerificacion,
        horarios: pares.length, ...metricasVerificacion(pares.filter((f) => estadoPar(f, u.corte) === "valido")) }];
    const columnas = Object.keys(filas[0]);
    const escapar = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
    const lineas = [columnas.join(","), ...filas.map((f) => columnas.map((c) => escapar(f[c])).join(","))];
    const url = URL.createObjectURL(new Blob([lineas.join("\n") + "\n"], { type: "text/csv;charset=utf-8" }));
    const a = crear("a");
    a.href = url;
    a.download = `goes19_${tipo}_${modoVerificacion}_${zona.toLowerCase()}_${u.plazo}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function cambiarModoVerificacion(modo) {
    modoVerificacion = modo;
    const reciente = modo === "reciente";
    for (const b of id("modo-verificacion").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.value === modo));
    id("etiqueta-caso-goes").hidden = reciente;
    const opciones = [1, 2, 3, 4, 5].map((n) => [String(n), `Día ${n}`]);
    if (!reciente) opciones.unshift(["todos", "Corrida completa"]);
    configurarOpciones(id("verif-horizonte"), opciones, plazosVerificacion[modo]);
    dibujarVerificacion();
  }

  function dibujarAparente() {
    const diaria = datos.productos.temperatura_aparente_avh_diaria ?? [];
    const intervalo = (menor, mayor) => menor && mayor ? `${medir(menor, "")} / ${medir(mayor, "°C")}` : "—";
    actualizarTabla("tabla-aparente", diaria.map((f) => filaTabla(fechaDia.format(new Date(f.desde_lima)), [
      intervalo(f.aire_min_c, f.aire_max_c), intervalo(f.aparente_min_c, f.aparente_max_c),
      medir(f.aparente_media_c, "°C"),
    ])), 4, "Estimación puntual sin datos disponibles");
  }

  const circulacion = datos.productos.flujo_norte_850 ?? [];
  const costa3h = datos.costa_3h;
  const tramos = { frente_a_lima: "Frente a Lima", costa_al_norte: "Costa al norte" };
  function dibujarCosta() {
    actualizarTabla("tabla-costa", circulacion.filter((f) => f.tramo === id("tramo-costa").value).map((f) =>
      filaTabla(fechaHora.format(new Date(f.validez_lima)), [
        medir(f.v_media_ms, "m/s"), vientoDesde(f.rumbo_vector_medio_desde_deg), medir(f.area_valida_flujo_norte_pct, "%"),
        medir(f.area_valida_flujo_sur_pct, "%"), medir(f.t_850_media_en_flujo_norte_c, "°C"), medir(f.q_850_media_en_flujo_norte_g_kg, "g/kg"),
      ])), 7, "Circulación costera sin datos disponibles");
  }

  function dibujarCosta925() {
    const filas = revision?.costa925 ?? [];
    id("panel-costa925").hidden = !filas.length;
    if (!filas.length) return;
    const paso = id("hora-costa925").value;
    const datosPaso = filas.filter((f) => f.paso_h === paso);
    if (!datosPaso.length) return;
    if (!costa3h) id("mapa-costa925").src = `datos/costa925_f${paso.padStart(3, "0")}.png`;
    actualizarTabla("tabla-costa925", datosPaso.map((f) => filaTabla(f.tramo, [
      f.estado, medir(f.rapidez_max_ms, "m/s"), vientoDesde(f.direccion_desde_deg), medir(f.area_compatible_pct, "%"),
      medir(f.area_mayor_20_pct, "%"), medir(f.cobertura_pct, "%"), f.celdas_conectadas,
    ])), 8, "Sin resultados válidos");
    const f = datosPaso[0];
    id("contexto-costa925").textContent = `Misma validez · Gradiente costero ${medir(f.gradiente_pa_km, "Pa/km", 3)} · Oeste IFS: LCC ${medir(f.lcc_oeste_pct, "%")}, TCC ${medir(f.tcc_oeste_pct, "%")}, HR a 2 m ${medir(f.hr_oeste_pct, "%")}.`;
  }

  function dibujarMapasCosteros() {
    if (!costa3h) {
      dibujarCosta925();
      return;
    }
    const dia = id("fecha-costa3h").value;
    const h = id("hora-costa3h").value;
    const nivel = id("nivel-costa3h").value;
    const fila = costa3h.registros.find((f) => f.validez_lima.slice(0, 16) === `${dia}T${h}`);
    const mapa = id("mapa-costa3h");
    const recurso = fila?.[nivel];
    mapa.hidden = !recurso;
    id("falta-costa3h").hidden = Boolean(recurso);
    if (recurso) {
      mapa.alt = `Viento y ${nivel === "850" ? "humedad específica" : "rapidez del viento"} a ${nivel} hPa · ${dia}, ${h} PET`;
      mapa.setAttribute("src", recursoVersionado(`datos/${recurso}`));
    } else mapa.removeAttribute("src");
    const eta = fila ? ` · +${fila.paso_h} h · ${fechaUTC.format(new Date(fila.validez_utc))} UTC` : "";
    id("validez-costa3h").textContent = `IFS ${fechaUTC.format(new Date(costa3h.inicializacion_utc))} UTC · ${dia} ${h} PET${eta}`;
    const leyenda = nivel === "850" ? "Sombreado de humedad específica (g/kg)." :
      "Rapidez (m/s). Contorno amarillo para 8–20 m/s con procedencia ESE–SSO y componente hacia el norte. Magenta por encima de 20 m/s.";
    const soloMapa = fila && fila.paso_h % 6 !== 0 ? " Esta validez muestra el mapa de pronóstico IFS. El diagnóstico se calcula cada 6 h." : "";
    id("leyenda-costa3h").textContent = `${leyenda} Las flechas apuntan hacia donde sopla el viento.${soloMapa}`;
    id("figura-costa3h-hov").hidden = !costa3h.hovmoller;
    if (costa3h.hovmoller) id("costa3h-hov").setAttribute("src", recursoVersionado(`datos/${costa3h.hovmoller}`));

    const evaluar925 = nivel === "925" && fila && (revision?.costa925 ?? []).some((f) => Number(f.paso_h) === fila.paso_h);
    if (evaluar925) {
      id("hora-costa925").value = String(fila.paso_h);
      dibujarCosta925();
    } else id("panel-costa925").hidden = true;
  }

  const vocabulario = {
    pp: ["Puntos porcentuales (pp)", "Diferencia entre dos porcentajes de cobertura. Por ejemplo, 70 % − 50 % = +20 pp."],
    TCC: ["Cobertura nubosa total (TCC)", "Porcentaje de cobertura nubosa total pronosticado por IFS."],
    LCC: ["Cobertura nubosa baja (LCC)", "Porcentaje de cobertura nubosa baja pronosticado por IFS."],
    ACMF: ["Máscara de nubosidad (ACMF)", "Clasificación del ABI de GOES‑19 que se agrega a cobertura nubosa observada. Describe la fracción horizontal, sin distinguir la altura de las nubes."],
    DQF: ["Indicador de calidad satelital (DQF)", "DQF 0 identifica los píxeles de buena calidad que se utilizan en el análisis."],
    HR: ["Humedad relativa (HR)", "Humedad del aire con respecto a la saturación, expresada en porcentaje."],
    q: ["Humedad específica (q)", "Gramos de vapor de agua por kilogramo de aire (g/kg)."],
    omega: ["Velocidad vertical en presión (ω)", "Se expresa en Pa/s. Un valor negativo indica ascenso y uno positivo, descenso."],
    estabilidad: ["Estabilidad estática seca (Δθ₈₅₀−₉₂₅)", "Temperatura potencial seca a 850 hPa menos la de 925 hPa, en kelvin. Identificar una inversión requiere un perfil vertical."],
    adveccion: ["Advecciones a 850 hPa", "Tendencias horizontales instantáneas expresadas en °C/6 h o g/kg/6 h. El signo positivo indica calentamiento o humectación y el negativo, enfriamiento o secamiento. Se exige al menos 80 % de área válida."],
    flujo_c: ["Circulación marina a 850 hPa", "La fracción del norte (315°–45°) usa solo el área de viento válido. La cobertura usa toda el área marina del tramo. El predominio requiere además que la componente meridional media apunte hacia el sur."],
    delta: ["Cambio en 24 h (Δ24 h)", "Valor pronosticado menos el valor del mismo horario 24 h antes. La evidencia indica si ambos provienen de la misma inicialización."],
    gradiente: ["Gradiente costero fijo (Pa/km)", "Presión al norte menos presión al sur, dividida por la distancia. Un signo negativo indica presión mayor en el extremo sur."],
    gradiente_aps: ["Gradiente APS–Lima (Pa/km)", "Presión del centro del anticiclón menos presión en Lima, dividida por la distancia entre ambos puntos."],
    hPa: ["Hectopascal (hPa)", "Unidad de presión. Un hectopascal equivale a 100 pascales."],
    PET: ["Hora de Lima (PET)", "Hora local de Perú, UTC−5."],
    UTC: ["Tiempo universal coordinado (UTC)", "Referencia de tiempo empleada para identificar las corridas del modelo."],
    horizonte: ["Horizonte", "Horas transcurridas desde la inicialización IFS hasta la validez del pronóstico."],
    area_comun: ["Método de área común", "La agregación conservativa de GOES a la malla IFS compara únicamente la superficie válida compartida."],
    cobertura: ["Cobertura válida", "Porcentaje de superficie del sector que aporta datos utilizables."],
    pares: ["Pares válidos (N)", "Horarios de la zona seleccionada con pronóstico y observación que cumplen los controles espaciales y temporales."],
    sesgo: ["Sesgo (pp)", "Promedio de IFS menos GOES. Positivo indica sobreestimación media y negativo, subestimación media."],
    MAE: ["Error absoluto medio (MAE)", "Promedio de las diferencias absolutas, en puntos porcentuales."],
    RMSE: ["Raíz del error cuadrático medio (RMSE)", "Raíz del promedio de las diferencias al cuadrado, en puntos porcentuales. Da mayor peso a diferencias grandes."],
    Pearson: ["Correlación de Pearson (r)", "Asociación lineal adimensional entre ambas coberturas. Requiere tres pares como mínimo y variación en ambas series. La magnitud del error se describe con el MAE o el RMSE."],
  };

  function ayuda(control, claves, titulo = "Cómo interpretar los términos") {
    const resumen = crear("summary");
    const icono = crear("span", "i");
    icono.className = "icono-info";
    icono.setAttribute("aria-hidden", "true");
    resumen.append(icono, titulo);
    const lista = crear("dl");
    for (const clave of claves) {
      const [nombre, texto] = vocabulario[clave];
      lista.append(crear("dt", nombre), crear("dd", texto));
    }
    control.replaceChildren(resumen, lista);
  }

  const horasDiag = ["01:00", "07:00", "13:00", "19:00"];
  const reglasDiag = {
    A: { titulo: "Flujo de humedad desde el este", icono: "←", linea: "Evalúa flujo de humedad desde el este, ascenso y humedad superficial.",
      metodo: "Evalúa la conexión y persistencia del corredor a 500 hPa, el flujo hacia el oeste, el ascenso y la humedad a 2 m. Los niveles de 600 y 700 hPa aportan contexto. Indica condiciones favorables, sin confirmar precipitación.",
      claves: ["HR", "omega", "q", "hPa", "cobertura"],
      valores: [["flujo_borde_oeste_conectado_componente_oeste_g_kg_m_s", "Componente zonal del flujo de humedad hacia el oeste", "(g/kg)·m/s", 2, "500 hPa"], ["omega_500_pa_s_medio", "Velocidad vertical a 500 hPa", "Pa/s", 3], ["hr_2m_pct", "Humedad relativa", "%", 2]] },
    B: { titulo: "Viento costero", icono: "↑", linea: "Evalúa gradiente de presión costero e intensificación del viento del sur.",
      metodo: "Compara el signo y el cambio en 24 h del gradiente costero fijo con la componente norte y la rapidez del viento a 10 m. Dos muestras consecutivas respaldan la persistencia. La regla describe intensificación con componente del sur.",
      claves: ["gradiente", "delta", "horizonte", "PET", "UTC"],
      valores: [["gradiente_costero_sur_norte_pa_km", "Gradiente costero", "Pa/km", 3], ["delta_rapidez_24h", "Cambio de rapidez en 24 h", "m/s", 2], ["viento_10m_v_ms", "Componente norte del viento", "m/s", 2]] },
    C: { titulo: "Cambio de temperatura", icono: "↕", linea: "Compara temperatura y nubosidad en 24 h y muestra el contexto de viento marino.",
      metodo: "El disparador es un cambio de al menos 1 °C respecto del mismo horario 24 h antes. La nubosidad total se contrasta con el régimen diurno o nocturno. El posible ingreso de flujo del norte se describe aparte usando dos tramos de mar y tiempos separados por 6 h.",
      claves: ["TCC", "delta", "flujo_c", "pp", "q", "horizonte", "cobertura"],
      valores: [["delta_T_24h", "Cambio térmico en 24 h", "°C", 2], ["temperatura_media_c", "Temperatura a 2 m", "°C", 2], ["delta_TCC_24h", "Cambio de nubosidad total", "pp", 2]] },
    D: { titulo: "Nubosidad baja", icono: "☁", linea: "Evalúa respaldo físico a la nubosidad baja pronosticada por IFS.",
      metodo: "Con cobertura baja del IFS de al menos 70 %, combina humedad superficial, estabilidad seca entre 850 y 925 hPa, advección de humedad y persistencia. Describe el respaldo del pronóstico del modelo.",
      claves: ["LCC", "HR", "estabilidad", "adveccion", "cobertura"],
      valores: [["nubosidad_baja_pct", "Cobertura nubosa baja", "%", 2], ["hr_2m_pct", "Humedad relativa", "%", 2], ["delta_theta_850_menos_925_k", "Estabilidad seca (850 − 925 hPa)", "K", 2]] },
  };
  const estadosDiag = {
    senal_consistente: ["Condiciones coherentes", "Coherente"], senal_parcial: ["Respaldo parcial", "Parcial"],
    sin_senal: ["No se cumplen los criterios", "No cumple"], datos_insuficientes: ["Evaluación limitada", "Limitada"],
  };
  const escenarios = datos.productos.escenarios_integrados ?? [];
  const evidencias = datos.productos.escenarios_evidencias ?? [];
  const advecciones = { adveccion_termica_850_c_6h: "Advección térmica a 850 hPa",
    adveccion_humedad_850_g_kg_6h: "Advección de humedad a 850 hPa" };
  const modoRevision = () => revision?.variantes[id("diag-referencia").value];
  let reglaAbierta = null;

  function textoConSigno(valor, unidad, decimales) {
    return (Number(valor) > 0 ? "+" : "") + medir(valor, unidad, decimales);
  }

  function evidenciaDe(fila) {
    const tabla = (modoRevision()?.evidencias ?? evidencias);
    return tabla.filter((e) => e.algoritmo === fila.algoritmo && e.zona === fila.zona && e.validez_utc === fila.validez_utc);
  }

  function adveccionDeContexto(fila, evidencia) {
    const variable = "adveccion_humedad_850_g_kg_6h";
    if (fila.algoritmo !== "D" || evidenciaActual(fila, evidencia, variable)) return [];
    const dato = datos.productos.diagnostico_integrado?.find((e) =>
      e.variable === variable && e.dominio === fila.zona && e.validez_utc === fila.validez_utc);
    if (!dato) return [];
    return [{ variable, valor: dato.valor, unidad: dato.unidad, cobertura_pct: dato.cobertura_valida_pct,
      resultado: "criterio_no_aplicado", razon: "Dato técnico de la tabla maestra para este horario.",
      calidad_fuente: dato.calidad, origen: dato.fuente, tiempo_fuente_utc: dato.validez_utc,
      inicializacion_fuente_utc: dato.inicializacion_utc, horizonte_fuente_h: dato.paso_h }];
  }

  function evidenciaActual(fila, evidencia, variable, nivel) {
    const coincidencias = evidencia.filter((e) => e.variable === variable && e.tiempo_fuente_utc === fila.validez_utc &&
      (!nivel || nivel === e.nivel));
    return coincidencias.find((e) => e.umbral) ?? coincidencias[0];
  }

  function motivoTarjeta(f, evidencia) {
    const actual = (variable, nivel) => evidenciaActual(f, evidencia, variable, nivel);
    const falla = (v, nivel) => actual(v, nivel)?.resultado === "falso";
    const limitado = f.estado === "datos_insuficientes";
    const cumple = f.estado === "senal_consistente";
    if (f.algoritmo === "C" && f.subtipo) return f.razon ? `${f.mensaje}. ${f.razon}.` : f.mensaje;
    if (limitado) {
      const causas = f.causas_revision ?? "";
      if (causas.includes("sin_t_menos_24") || f.referencia_24h === "sin_antecedente_exacto") return "Falta el pronóstico válido del mismo horario 24 horas antes.";
      if (causas.includes("cobertura_inferior_80")) {
        const campos = [...new Set(evidencia.filter((e) => e.umbral && e.resultado === "no_evaluable" &&
          valorNumerico(e.cobertura_pct) !== null && Number(e.cobertura_pct) < 80 - 1e-9).map((e) =>
          e.variable.startsWith("adveccion") ? "advección" : "estabilidad seca"))];
        const causa = `Área válida inferior al 80 % para ${campos.length ? campos.join(" y ") : "los campos en altura"}.`;
        if (f.algoritmo === "C" && f.subtipo) return `${f.mensaje}. ${causa}`;
        if (f.algoritmo === "D" && actual("nubosidad_baja_pct")?.resultado === "verdadero") return `Nubosidad baja elevada. ${causa}`;
        return causa;
      }
      if (causas.includes("campo_historico_no_archivado")) return "Faltan los campos en altura de esta corrida archivada.";
      return f.razon || "Falta un dato necesario para evaluar el mecanismo.";
    }
    if (f.algoritmo === "A") {
      if (cumple) return "Condiciones favorables para precipitación asociadas al flujo de humedad desde el este.";
      if (falla("estado", "500 hPa")) return "El flujo de humedad a 500 hPa no forma un corredor continuo.";
      if (falla("flujo_borde_oeste_conectado_componente_oeste_g_kg_m_s", "500 hPa")) return "El corredor se conecta, pero la componente zonal del flujo de humedad hacia el oeste no es positiva.";
      const motivos = [falla("omega_500_pa_s_medio") && "ascenso", falla("hr_2m_pct") && "humedad superficial",
        (falla("pasos_consecutivos_con_senal") || falla("muestras_adyacentes_compatibles")) && "persistencia"].filter(Boolean);
      return motivos.length ? `Hay flujo de humedad desde el este. Falta respaldo de ${motivos.join(" y ")}.` : f.razon;
    }
    if (f.algoritmo === "B") {
      if (cumple) return "El gradiente y el viento favorecen una intensificación persistente del flujo del sur.";
      const causas = [falla("gradiente_costero_sur_norte_pa_km") && "el gradiente no favorece el flujo del sur",
        falla("delta_G_24h") && "el gradiente no se intensifica",
        (falla("viento_10m_v_ms") || falla("delta_v_24h")) && "la componente hacia el norte no cumple el criterio",
        falla("delta_rapidez_24h") && "la rapidez no aumenta", falla("muestras_adyacentes_compatibles") && "aún no se confirma la persistencia"].filter(Boolean);
      if (!causas.length) return f.razon || "El gradiente y el viento no coinciden con todos los criterios.";
      return causas.slice(0, 3).map((c) => c[0].toUpperCase() + c.slice(1)).join(". ") + ".";
    }
    if (f.algoritmo === "C") {
      if (f.estado === "sin_senal") return `${f.razon}.`;
      return f.razon ? `${f.mensaje}. ${f.razon}.` : f.mensaje;
    }
    if (falla("nubosidad_baja_pct")) return "Cobertura nubosa baja inferior al umbral del 70 %.";
    if (cumple) return "Coinciden humedad, estabilidad y advección favorables para la nubosidad baja prevista.";
    const causas = [falla("hr_2m_pct") && "humedad superficial", falla("delta_theta_850_menos_925_k") && "estabilidad seca",
      falla("adveccion_humedad_850_g_kg_6h") && "advección de humedad", falla("muestras_adyacentes_compatibles") && "persistencia"].filter(Boolean);
    return causas.length ? `Nubosidad baja elevada. Falta respaldo de ${causas.join(" y ")}.` : f.razon;
  }

  function detalleEscenario(f, evidencia) {
    reglaAbierta = f.algoritmo;
    id("diag-caso").hidden = false;
    id("diag-detalle").open = true;
    id("diag-titulo").textContent = `Evidencia · ${f.algoritmo} · ${reglasDiag[f.algoritmo].titulo} · ${hora.format(new Date(f.validez_lima))} PET`;
    id("diag-contexto").textContent = [f.mensaje_revision ?? f.mensaje, f.algoritmo !== "C" && f.razon, `Reglas ${f.version}`].filter(Boolean).join(" · ");
    id("diag-metodo").textContent = reglasDiag[f.algoritmo].metodo;
    const referencia = { misma_corrida: "Referencia de 24 h de la misma corrida.",
      comparacion_entre_pronosticos: "Referencia de 24 h de otra inicialización IFS.",
      sin_antecedente_exacto: "Falta una referencia exacta de 24 h." }[f.referencia_24h];
    id("diag-limite").textContent = [referencia, f.superficie && `Datos disponibles · ${f.superficie}`, f.limitacion].filter(Boolean).join(" ");
    ayuda(id("diag-ayuda"), reglasDiag[f.algoritmo].claves, "Variables y unidades de esta evidencia");
    const traducciones = Object.fromEntries(reglasDiag[f.algoritmo].valores.map(([variable, etiqueta]) => [variable, etiqueta]));
    if (f.algoritmo === "C") Object.assign(traducciones, {
      contexto_marino_850: "Contexto regional compartido",
      area_valida_flujo_norte_pct: "Proporción del área válida con viento del norte",
      v_media_ms: "Componente meridional media",
      t_850_media_en_flujo_norte_c: "Temperatura del flujo del norte frente a Lima",
      q_850_media_en_flujo_norte_g_kg: "Humedad específica del flujo del norte frente a Lima",
    });
    const registros = [...evidencia, ...adveccionDeContexto(f, evidencia)];
    actualizarTabla("diag-evidencia", registros.map((e) => {
      const numerico = valorNumerico(e.valor);
      const area = valorNumerico(e.cobertura_pct);
      const parcial = area !== null && area < 80 - 1e-9 && (e.variable.startsWith("adveccion_") || e.variable === "delta_theta_850_menos_925_k");
      const observacion = [parcial && "Área válida inferior al 80 %. Valor bruto de área parcial, sin representatividad zonal.", e.razon,
        e.calidad_fuente?.replaceAll("_", " ")].filter(Boolean).join(" · ");
      const tramo = { frente_a_lima: "Frente a Lima", costa_al_norte: "Costa al norte" }[e.dominio];
      const etiqueta = advecciones[e.variable] ?? traducciones[e.variable] ?? e.variable.replaceAll("_", " ");
      return filaTabla(tramo && (e.variable === "area_valida_flujo_norte_pct" || e.variable === "v_media_ms") ? `${etiqueta} · ${tramo}` : etiqueta, [
        numerico === null ? e.valor || "—" : medir(numerico, e.unidad, 6), e.umbral || "—", medir(area, "%", 1),
        e.resultado.replaceAll("_", " "), `${e.origen} · ${fechaHora.format(new Date(e.tiempo_fuente_utc))} PET${e.inicializacion_fuente_utc && Number(e.horizonte_fuente_h) >= 0 ? ` · IFS ${fechaUTC.format(new Date(e.inicializacion_fuente_utc))} UTC · +${e.horizonte_fuente_h} h` : ""}`, observacion,
      ]);
    }), 7, "Sin evidencias disponibles");
  }

  function dibujarEscenarios(elegirHora = false) {
    const zona = id("diag-zona").value;
    const dia = id("diag-dia").value;
    const filas = (modoRevision()?.filas ?? escenarios).filter((f) => f.zona === zona && f.validez_lima.startsWith(dia) && Number(f.paso_h) >= 6);
    const selector = id("diag-hora");
    const disponible = (h) => filas.some((f) => f.validez_lima.slice(11, 16) === h);
    if (elegirHora || !selector.value) {
      const futuro = dia === fechaCalendarioPet(Date.now()) && horasDiag.find((h) => disponible(h) && Date.parse(`${dia}T${h}:00-05:00`) > Date.now());
      selector.value = futuro || horasDiag.find(disponible) || horasDiag[0];
    }
    const elegida = selector.value;
    id("diag-validez").textContent = `IFS ${fechaUTC.format(new Date(datos.inicializacion))} UTC · ${textoZona(zona)} · ${fechaDia.format(diaLocal(dia))}, ${elegida} PET`;
    id("modo-referencia").textContent = id("diag-referencia").value === "misma_corrida" ?
      "Compara con el mismo horario 24 h antes dentro de la corrida." : "En los primeros horarios puede usar el mismo plazo de la corrida anterior.";
    const detalle = id("diag-detalle");
    if (!detalle.open) reglaAbierta = null;
    id("diag-tarjetas").replaceChildren(...Object.entries(reglasDiag).map(([alg, regla]) => {
      const carta = crear("article");
      carta.className = "panel diag-carta";
      carta.dataset.algoritmo = alg;
      const filasRegla = new Map(filas.filter((f) => f.algoritmo === alg).map((f) => [f.validez_lima.slice(11, 16), f]));
      const fila = filasRegla.get(elegida);
      const evidencia = fila ? evidenciaDe(fila) : [];
      const titulo = crear("h3");
      const icono = crear("span", regla.icono);
      icono.className = "diag-icono";
      icono.setAttribute("aria-hidden", "true");
      titulo.append(icono, `${alg} · ${regla.titulo}`);
      const intro = crear("p", regla.linea);
      intro.className = "diag-intro";
      const badge = crear("span", fila ? estadosDiag[fila.estado][0] : "No disponible");
      badge.className = "estado-diag";
      badge.dataset.estado = fila?.estado ?? "no_disponible";
      const motivo = crear("p", fila ? motivoTarjeta(fila, evidencia) : "Sin evaluación para este horario.");
      motivo.className = "diag-motivo";
      const magnitudes = crear("dl");
      magnitudes.className = "diag-magnitudes";
      for (const [variable, etiqueta, unidad, decimales, nivel] of regla.valores) {
        const e = fila && evidenciaActual(fila, evidencia, variable, nivel);
        const fuente = e ?? (fila && datos.productos.diagnostico_integrado?.find((n) =>
          n.variable === variable && n.dominio === zona && n.validez_utc === fila.validez_utc && n.calidad === "disponible"));
        const area = valorNumerico(e?.cobertura_pct ?? fuente?.cobertura_valida_pct);
        if (valorNumerico(fuente?.valor) === null || (area !== null && area < 80 - 1e-9)) continue;
        const valor = variable.startsWith("delta_") ? textoConSigno(fuente.valor, unidad, decimales) : medir(fuente.valor, unidad, decimales);
        const elemento = crear("div");
        elemento.append(crear("dt", etiqueta), crear("dd", valor));
        magnitudes.append(elemento);
      }
      const turno = crear("div");
      turno.className = "diag-turnos";
      turno.setAttribute("role", "group");
      turno.setAttribute("aria-label", `Horarios PET de ${regla.titulo}`);
      horasDiag.forEach((h) => {
        const f = filasRegla.get(h);
        const boton = crear("button");
        boton.type = "button";
        boton.dataset.hora = h;
        boton.dataset.estado = f?.estado ?? "no_disponible";
        const texto = f ? estadosDiag[f.estado] : ["No disponible", "No disponible"];
        boton.append(crear("strong", h), crear("small", texto[1]));
        boton.setAttribute("aria-label", `${h} PET · ${texto[0]}`);
        boton.setAttribute("aria-pressed", String(h === elegida));
        boton.addEventListener("click", () => {
          selector.value = h;
          dibujarEscenarios();
          id("diag-tarjetas").querySelector(`[data-algoritmo="${alg}"] [data-hora="${h}"]`)?.focus({ preventScroll: true });
        });
        turno.append(boton);
      });
      const ver = crear("button", "Ver evidencia");
      ver.className = "enlace diag-evidencia-boton";
      ver.type = "button";
      ver.disabled = !fila;
      ver.setAttribute("aria-label", `Ver evidencia de ${regla.titulo}`);
      ver.setAttribute("aria-controls", "diag-detalle");
      if (fila) ver.addEventListener("click", () => {
        detalleEscenario(fila, evidencia);
        id("diag-titulo").focus();
      });
      if (fila && reglaAbierta === alg) detalleEscenario(fila, evidencia);
      else if (!fila && reglaAbierta === alg) {
        id("diag-caso").hidden = true;
        id("diag-titulo").textContent = "Evidencia y archivos del diagnóstico";
      }
      carta.append(titulo, intro, badge, motivo, magnitudes, turno, ver);
      if (alg === "C" && fila) {
        const mar = evidenciaActual(fila, evidencia, "contexto_marino_850");
        if (mar) {
          const valores = [["t_850_media_en_flujo_norte_c", "T", "°C"], ["q_850_media_en_flujo_norte_g_kg", "q", "g/kg"]]
            .map(([variable, nombre, unidad]) => {
              const dato = evidenciaActual(fila, evidencia, variable);
              return dato?.resultado === "contexto" && valorNumerico(dato.valor) !== null
                ? `${nombre} ${medir(dato.valor, unidad, 2)}` : null;
            }).filter(Boolean);
          const contexto = crear("p", [mar.valor, valores.length ? `850 hPa, ${elegida} PET · ${valores.join(" · ")}` : ""].filter(Boolean).join(". "));
          contexto.className = "diag-intro";
          turno.before(contexto);
        }
      }
      return carta;
    }));
  }

  function configurarMapa() {
    const mapa = id("mapa-zonas");
    if (!mapa) return;
    const ns = "http://www.w3.org/2000/svg";
    const crearSVG = (tag, attrs) => {
      const elem = document.createElementNS(ns, tag);
      for (const [clave, valor] of Object.entries(attrs)) elem.setAttribute(clave, valor);
      return elem;
    };
    const xy = (lon, lat) => [(lon + 77.29) * 285 + 39, (-11.50 - lat) * 281 + 20];
    for (const f of datos.zonas) {
      const poligonos = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
      const d = poligonos.flatMap((p) => p.map((anillo) => anillo.map(([lon, lat], i) =>
        `${i ? "L" : "M"}${xy(lon, lat).join(",")}`).join(" ") + "Z")).join(" ");
      const poligono = crearSVG("path", {d, "data-zona": f.id, tabindex: "0", role: "button", "aria-label": textoZona(f.id)});
      const activar = () => {
        estado.zona = f.id;
        if (revision) id("diag-zona").value = f.id;
        id("mapa-estado").textContent = `Zona ${textoZona(f.id)} seleccionada`;
        dibujarZonas();
      };
      poligono.addEventListener("click", activar);
      poligono.addEventListener("keydown", (e) => {if (["Enter", " "].includes(e.key)) {e.preventDefault(); activar();}});
      mapa.append(poligono);
    }
    for (const e of datos.estaciones) {
      const [x, y] = xy(e.longitud, e.latitud);
      const coordenadas = `${e.latitud}°, ${e.longitud}°`;
      const referencia = `Referencia ${textoZona(e.zona_referencia)}`;
      const ubicacion = e.poligonos.length ? `polígono ${e.poligonos.map(textoZona).join(" / ")}` : "fuera de los polígonos";
      const diferencia = e.poligonos.includes(e.zona_referencia) ? "" : ` · ${ubicacion}`;
      const detalle = `${e.nombre} · ${coordenadas} · ${referencia}${diferencia}`;
      const grupo = crearSVG("g", {tabindex: "0", role: "button", "data-estacion": e.sigla,
                                    "aria-label": detalle, class: "estacion"});
      const marca = crearSVG("circle", {cx: x, cy: y, r: 5});
      const nombre = crearSVG("text", {x: x + 9, y: y + 4});
      nombre.textContent = e.sigla;
      const titulo = crearSVG("title", {});
      titulo.textContent = detalle;
      const mostrar = () => {
        id("mapa-detalle").textContent = detalle;
        id("mapa-detalle").hidden = false;
      };
      grupo.addEventListener("focus", mostrar);
      grupo.addEventListener("pointerenter", mostrar);
      grupo.addEventListener("click", mostrar);
      grupo.addEventListener("keydown", (ev) => { if (ev.key === "Escape") id("mapa-detalle").hidden = true; });
      grupo.append(titulo, marca, nombre);
      mapa.append(grupo);
      const ficha = crear("li");
      ficha.append(crear("strong", `${e.sigla} · ${referencia}`), crear("span", e.nombre), crear("small", `${coordenadas}${diferencia}`));
      id("leyenda-estaciones").append(ficha);
    }
  }

  function mostrarVista(hash) {
    const vista = vistas.includes(hash.slice(1)) ? hash.slice(1) : "integrado";
    for (const nombre of vistas) id(nombre).hidden = nombre !== vista;
    for (const enlace of document.querySelectorAll("[data-vista]")) {
      if (enlace.dataset.vista === vista) enlace.setAttribute("aria-current", "page");
      else enlace.removeAttribute("aria-current");
    }
    if (vista === "zonas") dibujarTemperatura();
    if (vista === "integrado") dibujarEscenarios();
    if (vista === "nubosidad") { dibujarNubosidad(); dibujarMonitoreo(); }
    if (vista === "verificacion") { dibujarVerificacion(); dibujarMetar(); }
    if (vista === "costa") dibujarMapasCosteros();
  }

  function configurarSegmentos(contenedor, opciones, propiedad) {
    for (const [valor, titulo] of opciones) {
      const boton = crear("button", titulo);
      boton.type = "button";
      boton.value = valor;
      boton.addEventListener("click", () => {
        estado[propiedad] = valor;
        dibujarZonas();
      });
      id(contenedor).append(boton);
    }
  }

  const etiquetaHora = (fila) => `${fechaHora.format(new Date(fila.validez_lima))} · +${fila.paso_h} h`;
  configurarSegmentos("zonas-opciones", zonas.map((zona) => [zona, textoZona(zona)]), "zona");
  configurarSegmentos("dias", dias.map((dia) => [dia, fechaDia.format(diaLocal(dia))]), "dia");
  const opcionesZona = zonas.map((zona) => [zona, textoZona(zona)]);
  const fechaActual = fechaCalendarioPet(Date.now());
  configurarOpciones(id("diag-zona"), opcionesZona, estado.zona);
  configurarOpciones(id("diag-dia"), dias.map((d) => [d, fechaDia.format(diaLocal(d))]), dias.includes(fechaActual) ? fechaActual : estado.dia);
  configurarOpciones(id("diag-hora"), horasDiag.map((h) => [h, h]), "");
  const tieneReferencia = Boolean(revision?.variantes?.corrida_anterior);
  id("diag-avanzado").hidden = !tieneReferencia;
  id("enlace-conteos").hidden = !revision;
  id("enlace-referencia").hidden = !tieneReferencia;
  id("diag-dia").addEventListener("change", () => dibujarEscenarios(true));
  for (const selector of ["diag-zona", "diag-hora", "diag-referencia"]) {
    id(selector).addEventListener("change", () => dibujarEscenarios());
  }
  for (const control of document.querySelectorAll("[data-ayuda]")) ayuda(control, control.dataset.ayuda.split(" "));
  configurarOpciones(id("nubes-zona"), zonas.map((zona) => [zona, textoZona(zona)]), estado.zona);
  configurarOpciones(id("nubes-dia"), dias.map((dia) => [dia, fechaDia.format(diaLocal(dia))]), estado.dia);
  configurarOpciones(id("goes-dia"), fechasGoes.map((dia) => [dia, fechaDia.format(diaLocal(dia))]), fechasGoes[0]);
  configurarOpciones(id("goes-zona"), zonas.map((zona) => [zona, textoZona(zona)]), estado.zona);
  id("goes-dia").disabled = !fechasGoes.length;
  configurarOpciones(id("caso-goes"), casosGoes.map((c) => [c.id, `${fechaUTC.format(new Date(c.inicializacion))} UTC`]), casosGoes[0]?.id);
  id("caso-goes").disabled = !casosGoes.length;
  configurarOpciones(id("verif-zona"), opcionesZona, estado.zona);
  cambiarModoVerificacion("reciente");
  for (const boton of id("modo-verificacion").querySelectorAll("button")) {
    boton.addEventListener("click", () => cambiarModoVerificacion(boton.value));
  }
  for (const selector of ["caso-goes", "verif-zona", "verif-horizonte"]) {
    id(selector).addEventListener("change", () => {
      plazosVerificacion[modoVerificacion] = id("verif-horizonte").value;
      dibujarVerificacion();
    });
  }
  for (const tipo of ["pares", "metricas"]) id(`descarga-${tipo}`).addEventListener("click", () => exportarVerificacion(tipo));
  if (id("metar-dia")) configurarOpciones(id("metar-dia"), dias.map((dia) => [dia, fechaDia.format(diaLocal(dia))]), estado.dia);
  configurarOpciones(id("tramo-costa"), Object.entries(tramos), "frente_a_lima");
  id("metar-dia")?.addEventListener("change", dibujarMetar);
  id("goes-dia").addEventListener("change", dibujarMonitoreo);
  id("goes-zona").addEventListener("change", dibujarMonitoreo);
  id("tramo-costa").addEventListener("change", dibujarCosta);
  id("nubes-zona").addEventListener("change", dibujarNubosidad);
  id("nubes-dia").addEventListener("change", dibujarNubosidad);
  configurarOpciones(id("hora-aps"), aps.map((f) => [f.paso_h, etiquetaHora(f)]), aps[0].paso_h);
  configurarOpciones(id("nivel-trasvase"), niveles.map((nivel) => [nivel, `${nivel} hPa`]), niveles.at(-1));
  configurarOpciones(id("hora-trasvase"), horas.map((f) => [f.paso_h, etiquetaHora(f)]), horas[0].paso_h);
  configurarOpciones(id("hora-mapa"), horas.filter((f) => datos.mapas_trasvase.includes(Number(f.paso_h)))
    .map((f) => [f.paso_h, etiquetaHora(f)]), String(datos.mapas_trasvase[0]));
  id("hora-aps").addEventListener("change", dibujarAPS);
  id("nivel-trasvase").addEventListener("change", dibujarTrasvase);
  id("hora-trasvase").addEventListener("change", dibujarTrasvase);
  id("hora-mapa").addEventListener("change", cambiarMapa);
  if (costa3h) {
    id("panel-costa3h").hidden = false;
    id("figuras-costa-previas").hidden = true;
    id("costa3h-csv").hidden = !costa3h.filas_850;
    id("mapa-costa925").parentElement.hidden = true;
    id("hora-costa925").parentElement.hidden = true;
    const fechas = [...new Set(costa3h.registros.map((f) => f.validez_lima.slice(0, 10)))];
    const horas = [...new Set(costa3h.registros.map((f) => f.validez_lima.slice(11, 16)))];
    configurarOpciones(id("fecha-costa3h"), fechas.map((d) => [d, fechaDia.format(diaLocal(d))]), fechas[0]);
    configurarOpciones(id("hora-costa3h"), horas.map((h) => [h, h]), horas[0]);
    for (const control of ["fecha-costa3h", "hora-costa3h", "nivel-costa3h"]) id(control).addEventListener("change", dibujarMapasCosteros);
    id("mapa-costa3h").addEventListener("error", () => {
      id("mapa-costa3h").hidden = true;
      id("falta-costa3h").hidden = false;
    });
  }
  if (revision) {
    const fuenteMapa = id("fuente-mapa-zonas");
    if (fuenteMapa) fuenteMapa.hidden = false;
    id("selector-escena-goes").hidden = false;
    const tiempos925 = [...new Map(revision.costa925.map((f) => [f.paso_h, f])).values()];
    configurarOpciones(id("hora-costa925"), tiempos925.map((f) => [f.paso_h, etiquetaHora(f)]),
      tiempos925.find((f) => f.paso_h === "6")?.paso_h);
    id("goes-escena").addEventListener("change", dibujarEscenaGoes);
    id("hora-costa925").addEventListener("change", dibujarCosta925);
  }
  window.addEventListener("hashchange", () => mostrarVista(window.location.hash));
  new ResizeObserver(dibujarTemperatura).observe(id("grafico-temperatura").parentElement);

  id("ciclo").textContent = `${fechaUTC.format(new Date(datos.inicializacion))} UTC`;
  id("generacion").textContent = `${fechaHora.format(new Date(datos.generacion))} PET`;
  id("periodo").textContent = periodoLima(datos.validez);
  const escenaReciente = monitor?.adquisiciones.at(-1);
  id("ultima-escena").textContent = escenaReciente ? `${fechaHora.format(new Date(escenaReciente))} PET` : "Sin datos";
  if (datos.version_paquete && location.hostname === "fsarl.github.io") {
    id("tipo-fecha").textContent = "Publicación en Pages";
    id("generacion").textContent = "Sin confirmar";
    fetch(recursoVersionado("index.html"), { cache: "no-store" }).then(async (respuesta) => {
      const fecha = respuesta.headers.get("last-modified");
      const coincide = (await respuesta.text()).includes(`src="datos.js?v=${datos.version_paquete}"`);
      if (respuesta.ok && coincide && fecha && Date.parse(fecha) >= Date.parse(datos.generacion)) {
        id("generacion").textContent = `${fechaCompleta.format(new Date(fecha))} PET`;
      }
    }).catch(() => {});
  }
  const comprobarVigencia = () => {
    const expirado = Date.now() >= Date.parse(datos.validez.at(-1));
    const avisos = [];
    const minuto = 60_000;
    const ahora = Date.now();
    // Ventana de proceso tras cada cron UTC, 60 min para IFS y 45 min para GOES.
    const dia = 1440 * minuto;
    const esperada = Math.floor((ahora - (11 * 60 + 43 + 60) * minuto) / dia) * dia;
    if (expirado) {
      avisos.push(`La validez del IFS terminó el ${fechaCompleta.format(new Date(datos.validez.at(-1)))} PET.`);
    } else if (Date.parse(datos.inicializacion) < esperada) {
      avisos.push(`IFS con desfase. Falta la corrida del ${fechaUTC.format(new Date(esperada))} UTC.`);
    }
    const intervalo = 180 * minuto;
    const objetivo = Math.floor((ahora - (35 + 45) * minuto) / intervalo) * intervalo;
    if (!escenaReciente || Date.parse(escenaReciente) < objetivo - 10 * minuto) {
      avisos.push("GOES-19 con desfase. Falta la última escena esperada.");
    }
    const huecos = new Set(monitor?.filas.filter(f => f.estado !== "observado").map(f => f.objetivo_utc));
    if (huecos.size) avisos.push(`GOES-19 presenta datos incompletos en ${huecos.size} horarios.`);
    id("ifs-expirado").hidden = !avisos.length;
    id("ifs-expirado").textContent = avisos.join(" ");
    id("corrida-nubes").textContent = `${expirado ? "Corrida histórica" : "Corrida IFS"} · ${id("ciclo").textContent} · ${id("periodo").textContent}`;
  };
  comprobarVigencia();
  setInterval(comprobarVigencia, 60_000);
  for (const figura of document.querySelectorAll("[data-monitoreo]")) {
    figura.hidden = !monitor?.figuras.includes(figura.dataset.monitoreo);
    if (!figura.hidden) figura.querySelector("img").src = recursoVersionado(`datos/${figura.dataset.monitoreo}`);
  }
  for (const figura of document.querySelectorAll("[data-figura]")) {
    if (costa3h && figura.closest("#figuras-costa-previas")) continue;
    figura.hidden = !datos.figuras.includes(figura.dataset.figura);
    if (!figura.hidden) figura.querySelector("img").src = recursoVersionado(`datos/${figura.dataset.figura}`);
  }
  for (const enlace of document.querySelectorAll("[data-producto]")) {
    enlace.hidden = !datos.productos[enlace.dataset.producto]?.length;
  }
  configurarMapa();
  dibujarAparente();
  dibujarCosta();
  id("aplicacion").hidden = false;
  dibujarZonas();
  dibujarAPS();
  dibujarTrasvase();
  cambiarMapa();
  mostrarVista(window.location.hash);
})();
