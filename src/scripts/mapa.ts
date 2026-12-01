import L from 'leaflet';

interface CampusData {
  nombre: string;
  lat: number;
  lng: number;
}

interface PuntoData {
  id: string;
  letra: string;
  residuos: string[];
  nombre: string;
  estado: string;
  estadoTexto: string;
  lat: number;
  lng: number;
}

// Tres ondas que salen del marcador. Sin residuo elegido, salen de los puntos activos;
// con un residuo elegido en la portada, de los puntos que lo reciben.
const ONDAS =
  '<svg class="ondas" viewBox="0 0 88 88" aria-hidden="true" focusable="false">' +
  '<circle class="onda" cx="44" cy="44" r="30"></circle>'.repeat(3) +
  '</svg>';

// Círculo del marcador, dibujado a tinta. El de un punto inactivo va punteado (ver Mapa.astro).
const TRAZO_PIN =
  '<svg class="pin-trazo" viewBox="0 0 32 32" aria-hidden="true" focusable="false">' +
  '<circle cx="16" cy="16" r="14.5"></circle>' +
  '</svg>';

// Anotación a lápiz junto al campus, con una flecha que apunta al lugar.
const ANOTACION_CAMPUS =
  '<span class="anotacion" aria-hidden="true">' +
  '<svg class="anotacion-flecha" viewBox="0 0 28 22" focusable="false">' +
  '<path d="M26 20C18 19 10 15 4 5M4 5l1 7M4 5l7 1"></path>' +
  '</svg>' +
  '<span class="anotacion-texto">el campus</span>' +
  '</span>';

// Cada cuánto cambian los filtros del mapa para que las líneas "hiervan", como dibujo animado a mano.
const PASO_HERVOR_MS = 170;
const FILTROS_HERVOR = ['hervor-0', 'hervor-1', 'hervor-2'];

const sinMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');

const contenedor = document.getElementById('mapa');

if (contenedor) {
  const campusData: CampusData = JSON.parse(contenedor.dataset.campus || '{}');
  const puntosData: PuntoData[] = JSON.parse(contenedor.dataset.puntos || '[]');

  if (typeof campusData.lat !== 'number' || typeof campusData.lng !== 'number') {
    throw new Error('Las coordenadas del campus son requeridas para centrar el mapa.');
  }

  // El mapa parte centrado en el campus. Cuando ya están los marcadores, se encuadran todos los puntos.
  // Desactivamos el control de zoom predeterminado para moverlo abajo a la izquierda,
  // evitando que en teléfonos pequeños tape el contenido de los popups.
  const map = L.map(contenedor, {
    zoomControl: false,
    scrollWheelZoom: false, // Evita hacer zoom accidental con la rueda del mouse al desplazarse por la página
  }).setView([campusData.lat, campusData.lng], 16);

  // Botones de zoom abajo a la izquierda con textos en español
  L.control
    .zoom({
      position: 'bottomleft',
      zoomInTitle: 'Acercar',
      zoomOutTitle: 'Alejar',
    })
    .addTo(map);

  // Teselas de OpenStreetMap con su atribución en español
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">Colaboradores de OpenStreetMap</a>',
  }).addTo(map);

  const marcadores: { punto: PuntoData; marcador: L.Marker }[] = [];

  puntosData.forEach((punto) => {
    // La letra viene de los datos del sitio (A, B, C…), no de lo que escribe alguien. Igual se escapa.
    const letra = document.createElement('span');
    letra.textContent = punto.letra;
    const icono = L.divIcon({
      className: 'pin-mapa-icono',
      html: `<div class="pin-mapa pin-${punto.estado}" aria-hidden="true">${ONDAS}${TRAZO_PIN}<span class="pin-letra">${letra.innerHTML}</span></div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
      popupAnchor: [0, -18],
    });

    // Función que devuelve el HTML compilado y escapado por Astro desde la etiqueta <template>.
    // Pasamos una función a bindPopup para que Leaflet actualice el contenido cada vez que
    // se abra o redibuje el popup, evitando que un DocumentFragment quede vacío tras el autoPan.
    const obtenerContenidoPopup = () => {
      const plantilla = document.getElementById(
        `popup-plantilla-${punto.id}`,
      ) as HTMLTemplateElement | null;

      if (plantilla && plantilla.innerHTML) {
        return plantilla.innerHTML;
      }
      // Respaldo si falta la plantilla: el nombre va como texto, nunca como HTML.
      const respaldo = document.createElement('strong');
      respaldo.textContent = punto.nombre;
      return respaldo;
    };

    // Pasamos el title con nombre y estado para lectores de pantalla y accesibilidad
    const marcador = L.marker([punto.lat, punto.lng], {
      icon: icono,
      title: `${punto.letra}: ${punto.nombre} (${punto.estadoTexto})`,
    });
    marcadores.push({ punto, marcador });
    marcador
      .addTo(map)
      .bindPopup(obtenerContenidoPopup, {
        maxWidth: 240, // Evita desbordar la pantalla en anchos reducidos (375 px y 320 px)
        minWidth: 180,
        autoPanPadding: [12, 12], // Margen de seguridad para no quedar pegado al borde del mapa
      });
  });

  // Encuadra todos los puntos. Con un solo punto, el acercamiento máximo evita quedar pegado a la calle.
  const ACERCAMIENTO_MAXIMO = 16;
  const encuadrarTodos = (animar: boolean) => {
    if (marcadores.length === 0) return;
    const ubicaciones = marcadores.map(({ marcador }) => marcador.getLatLng());
    map.fitBounds(L.latLngBounds(ubicaciones), {
      maxZoom: ACERCAMIENTO_MAXIMO,
      padding: [48, 48],
      animate: animar && !sinMovimiento.matches,
    });
  };

  encuadrarTodos(false);

  // Anotación a lápiz en el campus (coordenadas de src/data/campus.json). Es solo un dibujo:
  // no se puede tocar ni enfocar, y el nombre del campus ya está en el texto de la página.
  L.marker([campusData.lat, campusData.lng], {
    icon: L.divIcon({
      className: 'anotacion-mapa-icono',
      html: ANOTACION_CAMPUS,
      iconSize: [96, 40],
      // Ancla negativa: la anotación queda abajo y a la derecha del lugar, sin tapar el marcador.
      iconAnchor: [-10, -12],
    }),
    interactive: false,
    keyboard: false,
  }).addTo(map);

  // Las líneas del mapa "hierven": cada cierto tiempo cambia el filtro que deforma el trazo.
  // Solo corre mientras el mapa se ve y si el teléfono no pide menos movimiento.
  let hervor: number | undefined;
  let mapaVisible = true;

  const detenerHervor = () => {
    window.clearInterval(hervor);
    hervor = undefined;
    contenedor.style.removeProperty('--hervor');
  };

  const actualizarHervor = () => {
    const debeHervir = mapaVisible && !document.hidden && !sinMovimiento.matches;
    if (!debeHervir) {
      detenerHervor();
      return;
    }
    if (hervor !== undefined) return;
    let paso = 0;
    hervor = window.setInterval(() => {
      paso = (paso + 1) % FILTROS_HERVOR.length;
      contenedor.style.setProperty('--hervor', `url(#${FILTROS_HERVOR[paso]})`);
    }, PASO_HERVOR_MS);
  };

  new IntersectionObserver(([entrada]) => {
    mapaVisible = entrada.isIntersecting;
    actualizarHervor();
  }).observe(contenedor);
  document.addEventListener('visibilitychange', actualizarHervor);
  sinMovimiento.addEventListener('change', actualizarHervor);

  // Marca los puntos con ondas. Sin residuo (null), las ondas salen de los puntos activos.
  // Con un residuo, salen de los puntos que lo reciben y los demás se apagan. Devuelve los marcados.
  const marcar = (residuo: string | null) => {
    const marcados: L.LatLng[] = [];
    marcadores.forEach(({ punto, marcador }) => {
      const elemento = marcador.getElement();
      if (!elemento) return;
      const marcado = residuo === null ? punto.estado === 'activo' : punto.residuos.includes(residuo);
      elemento.classList.toggle('marcado', marcado);
      elemento.classList.toggle('apagado', residuo !== null && !marcado);
      if (marcado) marcados.push(marcador.getLatLng());
    });
    return marcados;
  };

  marcar(null);

  // La portada avisa qué residuo se eligió (src/scripts/portada.ts).
  document.addEventListener('residuo-elegido', (evento) => {
    const residuo = (evento as CustomEvent<{ residuo: string | null }>).detail.residuo;
    const marcados = marcar(residuo);

    if (residuo === null) {
      encuadrarTodos(true);
    } else if (marcados.length > 0) {
      map.fitBounds(L.latLngBounds(marcados), {
        maxZoom: ACERCAMIENTO_MAXIMO,
        padding: [48, 48],
        animate: !sinMovimiento.matches,
      });
    }
  });
}
