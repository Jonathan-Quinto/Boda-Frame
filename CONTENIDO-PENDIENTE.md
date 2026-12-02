# Contenido pendiente (para pedírselo a Josi)

Revisado el 02/12/2026. Ya están confirmados y **no** hace falta pedirlos: hora visible (4:30 p.m.),
lugar (Summit Rainforest & Golf Resort), link de "Cómo llegar", fecha límite (30/01/2027),
WhatsApp (6772-0192), vestimenta, regalos y correos de contacto.

| # | Qué falta | Dónde está | Qué sale hoy en la página |
|---|-----------|------------|---------------------------|
| 1 | **Foto del montaje de la ceremonia** en Summit | `evento.config.js:38` → guardar en `public/img/lugar/ceremonia.jpg` | Una foto de los jardines del resort de Wikimedia, con crédito del autor (`evento.config.js:42-46`) |
| 2 | **Hora de la recepción** | `evento.config.js:69` (`hora: ''`) | El paso del itinerario sale sin hora |
| 3 | **Hora de la cena** | `evento.config.js:70` | Sin hora |
| 4 | **Hora de la pista abierta** | `evento.config.js:71` | Sin hora |
| 5 | **¿Van niños?** Si es solo para adultos, poner `soloAdultos: true` | `evento.config.js:60` | No se dice nada |
| 6 | **Apellido del novio.** Hoy solo aparece "Carlos" (portada, firmas, correos y pie). Solo hace falta si quieren nombres completos | `evento.config.js:13` | "Carlos" |
| 7 | **Pies de las fotos de la galería** ("Juntos", "Para siempre"…): los puse yo y los novios pueden cambiarlos | `src/views/invitacion.ejs:142-146` | Textos provisionales |
| 8 | **Hoteles cercanos.** Se quitó la pregunta; solo si quieren volver a ponerla | `evento.config.js:74` (`preguntas`) | No aparece |
| 9 | **¿Avisos por correo de cada respuesta?** (gastan del tope de 95 correos por día) | variable `NOTIFICAR_RESPUESTAS_A` | Sin avisos |
| 10 | **Mapa incrustado:** hoy busca "Summit Rainforest & Golf Resort, Panamá" y no usa un pin exacto. Opcional: el código "Insertar mapa" de Google Maps del lugar exacto | `evento.config.js:35` | El mapa de la búsqueda |
| 11 | **Correo de respuesta (Reply-To):** a dónde llegan las respuestas de los invitados a los correos (¿el de Josi?) | variable `SMTP_REPLY_TO` | Las respuestas irían al remitente (boda@…) |
| 12 | **Nombre del remitente de los correos** (ej. "Joseline & Carlos") y dirección del dominio | variable `SMTP_FROM` | — (depende del dominio que compres) |

Notas:
- La hora real de la ceremonia (5:00 p.m.) está en `evento.config.js:55` (`interno`) y **no** se muestra a nadie. Está bien así.
- El texto de las fotos (`alt`) de la galería está en `src/views/invitacion.ejs:142-146` y `:178`. Ya describe las fotos reales.
