/**
 * TODOS los datos del evento en un solo lugar.
 *
 * Para dejar la invitación lista, solo hay que editar este archivo (y cambiar las
 * fotos de public/img). Lo que diga "Por confirmar" aparece así en la página
 * hasta que lo cambies; las horas vacías ('') muestran "Hora por confirmar".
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
  ciudad: 'Ciudad de Panamá',
  zonaHoraria: 'America/Panama',

  // Fecha límite para responder (texto libre). Vacío = "Por confirmar".
  responderAntes: '',

  ceremonia: {
    nombre: 'Parroquia Ntra. Sra. del Carmen',
    direccion: 'Calle 49, Bella Vista',
    hora: '', // ej. '4:00 p.m.'
    mapa: 'https://www.google.com/maps/search/?api=1&query=Calle+49+Bella+Vista+Ciudad+de+Panam%C3%A1',
  },
  recepcion: {
    nombre: 'Hacienda Los Almendros',
    direccion: 'Vía Panamá–Chorrera, Km 12',
    hora: '', // ej. '6:30 p.m.'
    mapa: 'https://www.google.com/maps/search/?api=1&query=V%C3%ADa+Panam%C3%A1+Chorrera+Km+12',
  },

  // Hora de inicio para el archivo de calendario (24 h, hora local). Vacío = evento de todo el día.
  horaInicioCalendario: '', // ej. '16:00'

  itinerario: [
    { hora: '', titulo: 'Llegada de invitados', texto: 'Te recibimos con música suave y algo fresco para brindar.' },
    { hora: '', titulo: 'Ceremonia religiosa', texto: 'El momento del sí, en la Parroquia Ntra. Sra. del Carmen.' },
    { hora: '', titulo: 'Recepción y cena', texto: 'Nos movemos a Hacienda Los Almendros para cenar juntos.' },
    { hora: '', titulo: 'Pista abierta', texto: 'Aquí suena la canción que nos pediste. Trae zapatos cómodos.' },
  ],

  preguntas: [
    { pregunta: '¿Se permiten niños?', respuesta: 'Por confirmar. Lo actualizamos aquí muy pronto.' },
    { pregunta: '¿Hay parqueo en el lugar?', respuesta: 'Por confirmar. Lo actualizamos aquí muy pronto.' },
    { pregunta: '¿Hoteles cercanos recomendados?', respuesta: 'Por confirmar. Lo actualizamos aquí muy pronto.' },
  ],
};
