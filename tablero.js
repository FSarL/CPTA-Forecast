(() => {
  "use strict";

  const id = (nombre) => document.getElementById(nombre);
  const datos = window.datosPronostico;
  if (!datos) {
    id("error").textContent = "Faltan los datos de la corrida. Abre el index.html generado por preparar_tablero.py.";
    id("error").hidden = false;
    return;
  }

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
      ["Transporte hacia", direccion, apoyo, "destacado"],
      ["Intensidad del transporte", medir(fila[`${prefijo}_magnitud_g_kg_m_s`], "(g/kg)·m/s", 2), apoyo],
      ["Celdas conectadas", medir(fila.celdas_conectadas_corredor, "", 0), "En el corredor exploratorio"],
    ]);
  }

  function cambiarMapa() {
    const paso = id("hora-mapa").value;
    const ruta = `datos/trasvase_f${paso.padStart(3, "0")}.png`;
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
    if (directo.length) id("figura-nubes").querySelector("img").src = "datos/nubosidad_zonal.png";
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

  function dibujarVerificacion() {
    const caso = casosGoes.find((c) => c.id === id("caso-goes").value);
    const metodo = id("metodo-goes").value;
    const grupo = id("grupo-goes").value;
    const metricas = (caso?.metricas ?? []).filter((f) => f.metodo === metodo && f.agrupacion === grupo);
    const pares = (caso?.pares ?? []).filter((p) => p.metodo === metodo);
    const validos = pares.filter((p) => p.estado === "valido");
    const pendientes = pares.filter((p) => p.estado === "pendiente_observacion" || new Date(p.validez_utc) > Date.now()).length;
    const limites = validos.map((f) => f.validez_utc).sort();
    const horizonte = validos.map((f) => Number(f.paso_h));
    const resumen = validos.length ? `Periodo con pares válidos · ${periodoLima([limites[0], limites.at(-1)])} · Horizonte +${Math.min(...horizonte)} a +${Math.max(...horizonte)} h · ${validos.length} pares` : "Sin pares válidos para este método";
    id("estado-verificacion").textContent = caso ? `Corrida evaluada · ${fechaUTC.format(new Date(caso.inicializacion))} UTC. ${resumen}` : "Verificación satelital sin datos disponibles";
    if (pendientes) id("estado-verificacion").textContent += ` · ${pendientes} pares pendientes de observación`;
    const base = `datos/verificacion/${caso?.id}/`;
    for (const [selector, ruta] of [["descarga-pares", "goes19_pares_ifs.csv"], ["descarga-metricas", "goes19_metricas_ifs.csv"]]) {
      id(selector).hidden = !caso;
      if (caso) id(selector).href = base + ruta;
    }
    id("metodo-figuras").hidden = !caso?.figuras.length;
    id("metodo-figuras").textContent = caso ? `Figuras de la corrida del ${fechaUTC.format(new Date(caso.inicializacion))} UTC · Malla IFS y superficie común (agregación conservativa)` : "";
    for (const figura of document.querySelectorAll("[data-verificacion]")) {
      figura.hidden = !caso?.figuras.includes(figura.dataset.verificacion);
      if (!figura.hidden) figura.querySelector("img").src = base + figura.dataset.verificacion;
    }
    const sufijo = grupo.includes("horizonte") ? " h" : "";
    actualizarTabla("tabla-goes", metricas.map((f) => filaTabla(grupo === "zona" ? textoZona(f.zona) : `${textoZona(f.zona)} · ${f.grupo}${sufijo}`, [
      `${f.n_validos} / ${f.n_total}`, medir(f.bias_pp, "pp"), medir(f.mae_pp, "pp"), medir(f.rmse_pp, "pp"), medir(f.pearson_r, "", 2),
    ])), 6, "Aún no hay métricas para este método");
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
  const tramos = { frente_a_lima: "Frente a Lima", costa_al_norte: "Costa al norte" };
  function dibujarCosta() {
    actualizarTabla("tabla-costa", circulacion.filter((f) => f.tramo === id("tramo-costa").value).map((f) =>
      filaTabla(fechaHora.format(new Date(f.validez_lima)), [
        medir(f.v_media_ms, "m/s"), vientoDesde(f.rumbo_vector_medio_desde_deg), medir(f.area_valida_flujo_norte_pct, "%"),
        medir(f.area_valida_flujo_sur_pct, "%"), medir(f.t_850_media_en_flujo_norte_c, "°C"), medir(f.q_850_media_en_flujo_norte_g_kg, "g/kg"),
      ])), 7, "Circulación costera sin datos disponibles");
  }

  function dibujarIntegrado() {
    const variables = datos.productos.diagnostico_integrado_variables ?? [];
    const cantidad = datos.productos.diagnostico_integrado?.length ?? 0;
    id("estado-integrado").textContent = cantidad ? `${cantidad.toLocaleString("es-PE")} registros organizados por validez, variable y dominio` : "Tabla maestra sin datos disponibles";
    actualizarTabla("tabla-integrado", variables.map((f) => filaTabla(f.variable.replaceAll("_", " "), [
      f.unidad, f.fuente, f.n_validos, f.n_total,
    ])), 5, "Variables sin datos disponibles");
  }

  const nombresSenal = { senal_consistente: "Consistente", senal_parcial: "Parcial",
    sin_senal: "Sin señal", datos_insuficientes: "Datos insuficientes" };
  const reglas = ["A", "B", "C", "D"];
  const escenarios = datos.productos.escenarios_integrados ?? [];
  const evidencias = datos.productos.escenarios_evidencias ?? [];

  function detalleEscenario(f) {
    id("diag-detalle").hidden = false;
    id("diag-titulo").textContent = `${f.algoritmo} · ${f.mensaje} · ${hora.format(new Date(f.validez_lima))} PET`;
    id("diag-contexto").textContent = [nombresSenal[f.estado], f.razon,
      f.persistencia === "True" ? "Dos muestras válidas separadas por 6 h" : "", `Reglas ${f.version}`].filter(Boolean).join(" · ");
    id("diag-limite").textContent = f.limitacion;
    const detalle = evidencias.filter((e) => e.algoritmo === f.algoritmo && e.zona === f.zona && e.validez_utc === f.validez_utc);
    actualizarTabla("diag-evidencia", detalle.map((e) => filaTabla(e.variable.replaceAll("_", " "), [
      valorNumerico(e.valor) === null ? e.valor || "—" : medir(e.valor, e.unidad, 6),
      e.umbral || "—", medir(e.cobertura_pct, "%", 1), e.resultado.replaceAll("_", " "),
      `${e.origen} · ${fechaHora.format(new Date(e.tiempo_fuente_utc))} PET`, e.razon,
    ])), 7, "Sin evidencias disponibles");
  }

  function graficarAdvecciones(zona) {
    const maestros = datos.productos.diagnostico_integrado ?? [];
    const paneles = [["adveccion_termica_850_c_6h", "Advección térmica", "°C/6 h"],
      ["adveccion_humedad_850_g_kg_6h", "Advección de humedad específica", "g/kg por 6 h"]];
    id("diag-advecciones").replaceChildren(...paneles.map(([variable, titulo, unidad]) => {
      const figura = crear("figure");
      figura.className = "figura";
      figura.append(crear("figcaption", `${titulo} (${unidad})`));
      const datosZona = maestros.filter((f) => f.variable === variable && f.dominio === zona && Number(f.paso_h) >= 6);
      const validos = datosZona.filter((f) => valorNumerico(f.valor) !== null);
      if (!validos.length) {
        figura.append(crear("p", "Datos insuficientes para graficar"));
        return figura;
      }
      const ns = "http://www.w3.org/2000/svg";
      const grafico = document.createElementNS(ns, "svg");
      grafico.setAttribute("viewBox", "0 0 420 155");
      grafico.setAttribute("role", "img");
      grafico.setAttribute("aria-label", `${titulo}, ${unidad} con línea cero y cobertura dinámica`);
      const maximo = Math.max(.001, ...validos.map((f) => Math.abs(Number(f.valor))));
      const x = (paso) => 27 + (Number(paso) - 6) / 114 * 373;
      const y = (valor) => 65 - Number(valor) / maximo * 50;
      function elemento(tag, attrs, texto) {
        const nodo = document.createElementNS(ns, tag);
        for (const [k, v] of Object.entries(attrs)) nodo.setAttribute(k, v);
        if (texto) nodo.textContent = texto;
        grafico.append(nodo);
        return nodo;
      }
      elemento("line", { x1: 27, x2: 400, y1: 65, y2: 65, stroke: "#506577", "stroke-dasharray": "4 3" });
      elemento("text", { x: 8, y: 69 }, "0");
      for (const paso of [6, 30, 54, 78, 102, 120]) elemento("text", { x: x(paso), y: 139, "text-anchor": "middle" }, `+${paso} h`);
      let anterior = null;
      for (const f of validos) {
        const completa = Number(f.cobertura_valida_pct) >= 80 - 1e-9;
        if (completa && anterior && Number(f.paso_h) - Number(anterior.paso_h) === 6) {
          elemento("line", { x1: x(anterior.paso_h), y1: y(anterior.valor), x2: x(f.paso_h), y2: y(f.valor), stroke: "#34758e" });
        }
        const punto = elemento("circle", { cx: x(f.paso_h), cy: y(f.valor), r: 3, stroke: "#28586e", fill: completa ? "#28586e" : "white" });
        const etiqueta = document.createElementNS(ns, "title");
        etiqueta.textContent = `+${f.paso_h} h · ${medir(f.valor, unidad, 3)} · área ${medir(f.cobertura_valida_pct, "%")}`;
        punto.append(etiqueta);
        anterior = completa ? f : null;
      }
      figura.append(grafico, crear("small", `Extremos del eje ±${medir(maximo, unidad, 3)} · ${datosZona.length - validos.length} muestras sin dato`));
      return figura;
    }));
  }

  function dibujarEscenarios() {
    const zona = id("diag-zona").value;
    const dia = id("diag-dia").value;
    const filas = escenarios.filter((f) => f.zona === zona && f.validez_lima.startsWith(dia) && Number(f.paso_h) >= 6);
    const horarios = [...new Set(filas.map((f) => f.validez_utc))];
    id("descargas-escenarios").hidden = !escenarios.length;
    id("diag-detalle").hidden = true;
    actualizarTabla("diag-matriz", horarios.map((tiempo) => {
      const fila = filaTabla(hora.format(new Date(tiempo)), []);
      for (const algoritmo of reglas) {
        const f = filas.find((s) => s.validez_utc === tiempo && s.algoritmo === algoritmo);
        const celda = crear("td");
        if (f) {
          const boton = crear("button", nombresSenal[f.estado]);
          boton.type = "button";
          boton.className = "senal-celda";
          boton.dataset.estado = f.estado;
          boton.setAttribute("aria-label", `${algoritmo} · ${hora.format(new Date(tiempo))} · ${nombresSenal[f.estado]}`);
          boton.addEventListener("click", () => detalleEscenario(f));
          celda.append(boton);
        }
        fila.append(celda);
      }
      return fila;
    }), 5, "Esta corrida no contiene una evaluación integrada");
    const resumen = (datos.productos.escenarios_diarios ?? []).filter((f) => f.zona === zona && f.dia_lima === dia);
    id("diag-resumen").textContent = resumen.map((f) => [f.algoritmo,
      f.horas_consistentes && `Consistente ${f.horas_consistentes}`,
      f.horas_parciales && `Parcial ${f.horas_parciales}`,
      f.horas_insuficientes && `Datos insuficientes ${f.horas_insuficientes}`].filter(Boolean).join(" · ")
    ).join("  /  ");
    graficarAdvecciones(zona);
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
  configurarOpciones(id("diag-zona"), zonas.map((z) => [z, textoZona(z)]), estado.zona);
  configurarOpciones(id("diag-dia"), dias.map((d) => [d, fechaDia.format(diaLocal(d))]), estado.dia);
  id("diag-zona").addEventListener("change", dibujarEscenarios);
  id("diag-dia").addEventListener("change", dibujarEscenarios);
  configurarOpciones(id("nubes-zona"), zonas.map((zona) => [zona, textoZona(zona)]), estado.zona);
  configurarOpciones(id("nubes-dia"), dias.map((dia) => [dia, fechaDia.format(diaLocal(dia))]), estado.dia);
  configurarOpciones(id("goes-dia"), fechasGoes.map((dia) => [dia, fechaDia.format(diaLocal(dia))]), fechasGoes[0]);
  configurarOpciones(id("goes-zona"), zonas.map((zona) => [zona, textoZona(zona)]), estado.zona);
  id("goes-dia").disabled = !fechasGoes.length;
  configurarOpciones(id("caso-goes"), casosGoes.map((c) => [c.id, `${fechaUTC.format(new Date(c.inicializacion))} UTC`]), casosGoes[0]?.id);
  id("caso-goes").disabled = !casosGoes.length;
  if (id("metar-dia")) configurarOpciones(id("metar-dia"), dias.map((dia) => [dia, fechaDia.format(diaLocal(dia))]), estado.dia);
  configurarOpciones(id("tramo-costa"), Object.entries(tramos), "frente_a_lima");
  id("metar-dia")?.addEventListener("change", dibujarMetar);
  id("metodo-goes").addEventListener("change", dibujarVerificacion);
  id("caso-goes").addEventListener("change", dibujarVerificacion);
  id("goes-dia").addEventListener("change", dibujarMonitoreo);
  id("goes-zona").addEventListener("change", dibujarMonitoreo);
  id("grupo-goes").addEventListener("change", dibujarVerificacion);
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
  window.addEventListener("hashchange", () => mostrarVista(window.location.hash));
  new ResizeObserver(dibujarTemperatura).observe(id("grafico-temperatura").parentElement);

  id("ciclo").textContent = `${fechaUTC.format(new Date(datos.inicializacion))} UTC`;
  id("generacion").textContent = `${fechaHora.format(new Date(datos.generacion))} PET`;
  id("periodo").textContent = periodoLima(datos.validez);
  const comprobarVigencia = () => {
    const expirado = Date.now() >= Date.parse(datos.validez.at(-1));
    id("ifs-expirado").hidden = !expirado;
    if (expirado) id("ifs-expirado").textContent = `Corrida histórica del IFS. Su validez terminó el ${fechaCompleta.format(new Date(datos.validez.at(-1)))} PET. El monitoreo GOES‑19 muestra su propia fecha de actualización.`;
    id("corrida-nubes").textContent = `${expirado ? "Corrida histórica" : "Corrida IFS"} · ${id("ciclo").textContent} · ${id("periodo").textContent}`;
  };
  comprobarVigencia();
  setInterval(comprobarVigencia, 60_000);
  for (const figura of document.querySelectorAll("[data-monitoreo]")) {
    figura.hidden = !monitor?.figuras.includes(figura.dataset.monitoreo);
    if (!figura.hidden) figura.querySelector("img").src = `datos/${figura.dataset.monitoreo}`;
  }
  for (const figura of document.querySelectorAll("[data-figura]")) {
    figura.hidden = !datos.figuras.includes(figura.dataset.figura);
    if (!figura.hidden) figura.querySelector("img").src = `datos/${figura.dataset.figura}`;
  }
  for (const enlace of document.querySelectorAll("[data-producto]")) {
    enlace.hidden = !datos.productos[enlace.dataset.producto]?.length;
  }
  configurarMapa();
  dibujarAparente();
  dibujarCosta();
  dibujarIntegrado();
  id("aplicacion").hidden = false;
  dibujarZonas();
  dibujarAPS();
  dibujarTrasvase();
  cambiarMapa();
  mostrarVista(window.location.hash);
})();
