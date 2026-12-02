/**
 * TODOS los datos del evento en un solo lugar.
 *
 * Para dejar la invitación lista, solo hay que editar este archivo (y cambiar las
 * fotos de public/img). Lo que diga "Por confirmar" aparece así en la página
 * hasta que lo cambies. En el itinerario, si un paso no tiene hora, simplemente no se muestra.
 *
 * Para usar el sistema en otra boda: copia el proyecto, cambia este archivo
 * y las fotos, y listo.
 */
module.exports = {
  novia: 'Joseline',
  novio: 'Carlos',
  iniciales: 'J & C',
  hashtag: '#JoselineYCarlos2027',

  // Fecha de la boda (AAAA-MM-DD). La fecha "de verdad" que usan los recordatorios
  // sale de FECHA_BODA en .env; si no está, se usa esta.
  fecha: '2027-02-26',
  diaSemana: 'Viernes',
  fechaLarga: '26 de febrero de 2027',
  ciudad: 'Panamá',
  zonaHoraria: 'America/Panama',

  // Último día para confirmar (AAAA-MM-DD, hora de Panamá). Después de ese día el formulario
  // se cierra. Manda FECHA_LIMITE_RSVP en .env; si no está, se usa esta.
  fechaLimite: '2027-01-30',

  // Ceremonia y recepción son en el mismo lugar.
  lugar: {
    nombre: 'Summit Rainforest & Golf Resort',
    region: 'Panamá, Provincia de Panamá',
    mapa: 'https://maps.app.goo.gl/UvUSkrrgipBzU2xV7',
    // Mapa incrustado (no necesita clave de Google). Vacío = sin mapa, solo el botón.
    mapaEmbed: 'https://www.google.com/maps/embed?origin=mfe&pb=!1m3!2m1!1sSummit+Rainforest+%26+Golf+Resort,+Panam%C3%A1!6i14',
    estacionamiento: 'El hotel cuenta con estacionamientos gratuitos para nuestros invitados.',
    // Foto del montaje de la ceremonia. Cuando guardes este archivo, reemplaza sola a la de respaldo.
    foto: '/img/lugar/ceremonia.jpg',
    fotoAlt: 'Montaje de la ceremonia en Summit: sillas blancas sobre el césped con montañas al fondo',
    // Mientras tanto: foto real de los jardines del resort (Wikimedia Commons, licencia CC BY 2.0:
    // se puede usar dando crédito al autor; el crédito aparece chiquito sobre la foto).
    fotoRespaldo: '/img/lugar/summit.jpg',
    fotoRespaldoAlt: 'Jardines de Summit con las montañas al fondo, al atardecer',
    fotoRespaldoCredito: 'Foto: gailhampshire · CC BY 2.0',
    fotoRespaldoFuente: 'https://commons.wikimedia.org/wiki/File:Radisson_Summit_grounds_-_Flickr_-_gailhampshire.jpg',
  },

  // Hora que VEN los invitados (invitación, cuenta regresiva, correos y calendario).
  // Es media hora antes a propósito, para que todos lleguen puntuales.
  hora: '4:30 p.m.',
  horaInicioCalendario: '16:30', // la misma, en formato 24 h

  // ⚠️ INTERNO: la ceremonia empieza de verdad a esta hora. NO se muestra a los invitados
  // (util.js lo quita antes de pasar los datos a las páginas y los correos).
  interno: {
    horaRealCeremonia: '5:00 p.m.',
  },

  // Aún no está definido si se aceptan niños: en false no se muestra nada al respecto (sitio, correos, calendario).
  soloAdultos: false,

  // Contacto. WHATSAPP_CONTACTO en .env manda sobre este número (formato 507XXXXXXXX, sin +).
  whatsapp: '50767720192',
  whatsappTexto: '6772-0192',
  correosContacto: ['jbmarketing507@gmail.com', 'Charlinjoan@icloud.com'],

  itinerario: [
    { hora: '4:30 p.m.', titulo: 'Ceremonia', texto: 'El momento del sí, al aire libre en Summit, rodeados de hermosos paisajes.' },
    { hora: '', titulo: 'Recepción', texto: 'Te recibimos con algo fresco mientras nos tomamos las fotos.' },
    { hora: '', titulo: 'Cena', texto: 'Ahí mismo, en el resort: no hay que moverse a ningún lado.' },
    { hora: '', titulo: 'Pista abierta', texto: 'Aquí suena la canción que nos pediste. Trae zapatos cómodos.' },
  ],

  preguntas: [
    { pregunta: '¿Puedo llevar acompañante?', respuesta: 'Cada invitación es personal. Si tu pareja también está invitada, recibirá la suya.' },
    { pregunta: '¿Hay estacionamiento?', respuesta: 'Sí. El hotel cuenta con estacionamientos gratuitos para nuestros invitados.' },
  ],

  // Guía de vestimenta: solo los colores que NO se pueden usar (círculos tachados).
  // Texto de Josi (29/11): vestimenta formal; evitar negro, blanco, crema y verde en todas sus tonalidades.
  vestimenta: {
    codigo: 'Vestimenta · formal',
    nota: 'Con cariño, te pedimos evitar estos colores en todas sus tonalidades: están reservados para los novios.',
    noPermitidos: [
      { nombre: 'Negro', colores: ['#111111'] },
      { nombre: 'Blanco', colores: ['#FFFFFF'] },
      { nombre: 'Crema', colores: ['#EFE3C8'] },
      { nombre: 'Verde', nota: 'incluido el oliva', colores: ['#6B7A3A', '#2F5D3A', '#8FB07A'] },
    ],
  },

  // Regalos (aporte opcional). Vacío/null = la sección no aparece.
  regalos: {
    texto: 'Gracias por ser parte de este momento tan especial. Si deseas bendecirnos con un aporte para nuestro nuevo comienzo, lo recibiremos con mucho cariño y gratitud.',
    // yappy: '6772-0192', // quitado el 02/12/2026: solo lluvia de sobres
    // Lluvia de sobres el día de la boda (reemplaza la cuenta de banco, pedido 02/12/2026).
    lluviaDeSobres: {
      titulo: 'Lluvia de sobres',
      texto: 'Si prefieres, el día de la boda tendremos una lluvia de sobres: puedes traer el tuyo a la recepción.',
    },
  },
};
