/* Invitación de Joseline & Carlos — animaciones y formulario por pasos.
   Todo es "mejora progresiva": si GSAP/Lenis no cargan (CDN caído), la página
   sigue funcionando y el formulario se envía igual. */
(function () {
  'use strict';

  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasGsap = !!(window.gsap && window.ScrollTrigger && window.SplitText);
  // La fecha la pone el servidor (evento.config.js) en window.FECHA_BODA
  var FECHA_BODA = new Date(window.FECHA_BODA || '2027-02-26T00:00:00-05:00').getTime();

  if (hasGsap) gsap.registerPlugin(ScrollTrigger, SplitText);

  /* ---------- Scroll suave (Lenis) ---------- */
  var lenis = null;
  if (!reduce && window.Lenis && hasGsap) {
    lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.95 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
    gsap.ticker.lagSmoothing(0);
  }
  function bloquearScroll(b) {
    if (lenis) { b ? lenis.stop() : lenis.start(); }
    document.documentElement.style.overflow = b ? 'hidden' : '';
  }
  function irA(destino, offset) {
    if (lenis) lenis.scrollTo(destino, { offset: offset || 0, duration: 1.4 });
    else {
      var el = typeof destino === 'string' ? $(destino) : destino;
      if (el && el.scrollIntoView) el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
    }
  }

  $$('a[href^="#"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var id = a.getAttribute('href');
      var t = id.length > 1 ? document.querySelector(id) : null;
      if (!t) return;
      e.preventDefault();
      irA(t, id === '#inicio' ? 0 : -70);
    });
  });

  /* ---------- Barra fija "Confirmar asistencia" (celular) ----------
     Visible cuando ya se pasó la portada y el formulario todavía no está en pantalla. */
  var barra = $('#barra-confirmar');
  if (barra && 'IntersectionObserver' in window) {
    var heroVisible = true, rsvpVisible = false, pieVisible = false;
    var actualizarBarra = function () {
      var mostrar = !heroVisible && !rsvpVisible && !pieVisible;
      barra.classList.toggle('is-visible', mostrar);
      barra.setAttribute('aria-hidden', mostrar ? 'false' : 'true');
      barra.tabIndex = mostrar ? 0 : -1;
    };
    var vigilar = function (sel, fn) {
      var el = $(sel);
      if (!el) return;
      new IntersectionObserver(function (es) { fn(es[0].isIntersecting); actualizarBarra(); }, { threshold: 0.05 }).observe(el);
    };
    vigilar('.hero', function (v) { heroVisible = v; });
    vigilar('#rsvp', function (v) { rsvpVisible = v; });
    vigilar('.pie', function (v) { pieVisible = v; });
  }

  /* ---------- Entrada del hero ---------- */
  var heroTl = null;
  function prepararHero() {
    if (!hasGsap || reduce || !$('#hero-names')) return;
    heroTl = gsap.timeline({ paused: true });
    if ($('#hero-img')) heroTl.fromTo('#hero-img', { scale: 1.28 }, { scale: 1, duration: 2.8, ease: 'power2.out' }, 0);
    // Los nombres en caligrafía se "escriben" de izquierda a derecha, como a pluma
    heroTl.fromTo('#hero-names .linea', { clipPath: 'inset(-30% 100% -30% -10%)', y: 8 }, { clipPath: 'inset(-30% -10% -30% -10%)', y: 0, duration: 1.7, ease: 'power2.inOut', stagger: 0.6, clearProps: 'clipPath' }, 0.35)
      .from('#hero-eyebrow', { opacity: 0, y: 16, duration: 0.9, ease: 'power2.out' }, 0.3)
      .from('#hero-meta', { opacity: 0, y: 22, duration: 1, ease: 'power2.out' }, 1.0)
      .from('#nav', { opacity: 0, y: -14, duration: 0.9, ease: 'power2.out' }, 1.1);
  }

  /* ---------- El sobre (solo en la invitación) ---------- */
  var overlay = $('#sobre-overlay');
  var sobreAbierto = false;
  // Mientras el sobre está cerrado, el resto de la página no se puede alcanzar con el teclado
  // ni con lectores de pantalla (es un diálogo modal).
  function fondoInerte(b) {
    ['#nav', 'main', 'footer'].forEach(function (s) { var el = $(s); if (el) { if (b) el.setAttribute('inert', ''); else el.removeAttribute('inert'); } });
  }
  function abrirSobre() {
    if (sobreAbierto) return;
    sobreAbierto = true;
    fondoInerte(false);
    if (!hasGsap || reduce) {
      overlay.hidden = true;
      bloquearScroll(false);
      return;
    }
    gsap.timeline({ defaults: { ease: 'power3.inOut' } })
      .to('#sello', { scale: 1.12, duration: 0.16, ease: 'power2.out' })
      // El sello se parte en dos: cada mitad sale girando hacia su lado
      .set('.sello-pulso', { display: 'none' }, '<')  // la animación CSS del pulso ignoraría un opacity:0
      .to('.sello-mitad.izq', { xPercent: -42, yPercent: 22, rotate: -26, opacity: 0, duration: 0.65, ease: 'power2.in' })
      .to('.sello-mitad.der', { xPercent: 42, yPercent: 22, rotate: 24, opacity: 0, duration: 0.65, ease: 'power2.in' }, '<')
      .to('.cinta-v', { scaleY: 0, duration: 0.55, ease: 'power3.in' }, '<.1')
      .to('#sobre-hint', { opacity: 0, duration: 0.3 }, '<')
      .to('#sobre-flap', { rotateX: 180, duration: 0.95 }, '-=.08')
      .set('#sobre-flap', { zIndex: 1 }, '-=.48')
      .to('#carta', { yPercent: -64, duration: 1.05, ease: 'power3.out' }, '-=.18')
      .to('#sobre-intro', { opacity: 0, y: -14, duration: 0.55 }, '<')
      .to('#sobre-escena', { scale: 1.12, opacity: 0, duration: 1, ease: 'power2.in' }, '+=.3')
      .to(overlay, { opacity: 0, duration: 0.9, ease: 'power2.inOut' }, '<.4')
      .add(function () { if (heroTl) heroTl.restart(); }, '<.15')
      .add(function () {
        overlay.hidden = true;
        bloquearScroll(false);
        ScrollTrigger.refresh();
        // Si el invitado llegó con #rsvp en la URL (p. ej. "cambiar mi respuesta"), lo llevamos directo
        if (location.hash === '#rsvp') irA('#rsvp', -70);
      });
  }
  if (overlay) {
    bloquearScroll(true);
    fondoInerte(true);
    $('#sello').addEventListener('click', abrirSobre);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sobreAbierto) abrirSobre(); });
    setTimeout(function () { if (!sobreAbierto) $('#sello').focus({ preventScroll: true }); }, 400);
    // Quien vuelve a "cambiar mi respuesta" no necesita ver el sobre otra vez
    if (location.hash === '#rsvp') { overlay.hidden = true; sobreAbierto = true; bloquearScroll(false); fondoInerte(false); }
  }

  /* ---------- Animaciones al hacer scroll ---------- */
  function animacionesScroll() {
    if (!hasGsap) return;
    var mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', function () {
      if ($('#inicio')) {
        ScrollTrigger.create({
          trigger: '#inicio', start: 'bottom top+=80',
          onEnter: function () { $('#nav').classList.add('nav--solid'); },
          onLeaveBack: function () { $('#nav').classList.remove('nav--solid'); }
        });
        if ($('.hero-media img')) gsap.to('.hero-media img', { yPercent: 10, ease: 'none', scrollTrigger: { trigger: '#inicio', start: 'top top', end: 'bottom top', scrub: true } });
        gsap.to('.hero-content', { yPercent: -18, opacity: 0.2, ease: 'none', scrollTrigger: { trigger: '#inicio', start: 'top top', end: 'bottom top', scrub: true } });
      }

      if ($('#intro-texto')) {
        var introSplit = SplitText.create('#intro-texto', { type: 'words' });
        gsap.fromTo(introSplit.words, { opacity: 0.14 }, { opacity: 1, stagger: 0.06, ease: 'none', scrollTrigger: { trigger: '#intro-texto', start: 'top 78%', end: 'bottom 52%', scrub: true } });
      }

      $$('.parallax-img').forEach(function (img) {
        gsap.fromTo(img, { yPercent: -10 }, { yPercent: 0, ease: 'none', scrollTrigger: { trigger: img.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } });
      });

      if ($('#foto-ancha')) {
        gsap.fromTo('#foto-ancha', { clipPath: 'inset(14% 10% 14% 10%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'none', scrollTrigger: { trigger: '#foto-ancha', start: 'top 90%', end: 'top 30%', scrub: true } });
      }

      $$('.reveal-titulo, .galeria-head h2, .dia-sticky h2, .vestimenta h2, .rsvp-intro h2, .faq h2, .cuenta-head h2').forEach(function (h) {
        // Sin máscara: la caligrafía (Pinyon) tiene trazos largos que una máscara recortaría
        var s = SplitText.create(h, { type: 'lines' });
        gsap.from(s.lines, { y: 40, opacity: 0, duration: 1.1, ease: 'power3.out', stagger: 0.1, scrollTrigger: { trigger: h, start: 'top 86%' } });
      });

      $$('.reveal-fila').forEach(function (f) {
        gsap.from(f.children, { y: 30, opacity: 0, duration: 0.9, ease: 'power3.out', stagger: 0.08, scrollTrigger: { trigger: f, start: 'top 85%' } });
      });

      if ($('#itin')) {
        gsap.fromTo('#itin-fill', { scaleY: 0 }, { scaleY: 1, ease: 'none', scrollTrigger: { trigger: '#itin', start: 'top 70%', end: 'bottom 60%', scrub: true } });
        $$('#itin li').forEach(function (li) {
          gsap.from(li, { x: 24, opacity: 0, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: li, start: 'top 82%' } });
        });
      }

      if ($('#sin-blanco')) {
        gsap.from('#sin-blanco', { y: 30, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: '#sin-blanco', start: 'top 88%' } });
        gsap.from('#sin-blanco .sw', { scale: 0.5, rotate: -40, duration: 1, ease: 'back.out(1.8)', delay: 0.15, scrollTrigger: { trigger: '#sin-blanco', start: 'top 88%' } });
      }
      $$('.tablero .look').forEach(function (l, i) {
        gsap.from(l, { y: 50, opacity: 0, duration: 1, ease: 'power3.out', delay: (i % 4) * 0.08, scrollTrigger: { trigger: l, start: 'top 92%' } });
      });

      if ($('#pie-mono')) {
        gsap.from('#pie-mono', { yPercent: 40, opacity: 0, duration: 1.4, ease: 'power3.out', scrollTrigger: { trigger: '.pie', start: 'top 80%' } });
      }
    });

  }

  /* ---------- Galería en carrusel: las fotos avanzan solas, en bucle ----------
     Se puede deslizar con el dedo (o la rueda); al soltar, sigue sola a los pocos segundos.
     Solo se mueve cuando está en pantalla, y nunca si la persona pidió reducir el movimiento. */
  (function () {
    var scroller = $('.galeria-scroller');
    var track = $('#galeria-track');
    if (!scroller || !track) return;
    // Copia de las fotos al final: al llegar a la mitad se vuelve al inicio sin que se note
    Array.prototype.slice.call(track.children).forEach(function (el) {
      var copia = el.cloneNode(true);
      copia.setAttribute('aria-hidden', 'true');
      copia.querySelectorAll('img').forEach(function (img) { img.alt = ''; img.loading = 'eager'; });
      track.appendChild(copia);
    });
    if (reduce) return;
    var VELOCIDAD = window.innerWidth < 768 ? 34 : 48; // píxeles por segundo
    var enPantalla = false, pausaHasta = 0, ultimo = 0, pos = scroller.scrollLeft;
    var pausar = function () { pausaHasta = Date.now() + 3500; };
    ['pointerdown', 'touchstart', 'wheel', 'keydown'].forEach(function (ev) { scroller.addEventListener(ev, pausar, { passive: true }); });
    scroller.addEventListener('mouseenter', function () { pausaHasta = Infinity; });
    scroller.addEventListener('mouseleave', function () { pausaHasta = Date.now() + 800; });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { enPantalla = es[0].isIntersecting; }, { threshold: 0.1 }).observe(scroller);
    } else enPantalla = true;
    function paso(t) {
      var dt = ultimo ? Math.min(0.05, (t - ultimo) / 1000) : 0;
      ultimo = t;
      var mitad = track.scrollWidth / 2;
      if (enPantalla && !document.hidden && Date.now() > pausaHasta && mitad > scroller.clientWidth) {
        // Si la persona la movió con el dedo, se sigue desde donde la dejó
        if (Math.abs(scroller.scrollLeft - pos) > 2) pos = scroller.scrollLeft;
        pos += VELOCIDAD * dt;
        if (pos >= mitad) pos -= mitad;
        scroller.scrollLeft = pos;
      } else {
        pos = scroller.scrollLeft >= mitad ? scroller.scrollLeft - mitad : scroller.scrollLeft;
        if (scroller.scrollLeft >= mitad) scroller.scrollLeft = pos;
      }
      requestAnimationFrame(paso);
    }
    requestAnimationFrame(paso);
  })();

  /* ---------- Cuenta regresiva ---------- */
  function pad(n, l) { n = String(Math.floor(n)); while (n.length < l) n = '0' + n; return n; }
  // Cambia un número del contador. Siempre deja UN solo número visible:
  // antes, si el celular bloqueaba la pantalla o el invitado cambiaba de pestaña,
  // las animaciones se pausaban y los números se quedaban encimados.
  function ponerNum(el, val) {
    if (!el || el.getAttribute('data-v') === val) return;
    var spans = el.querySelectorAll('span');
    var viejo = spans[spans.length - 1] || null;
    // Limpia cualquier número que haya quedado a medias de antes
    for (var i = 0; i < spans.length - 1; i++) {
      if (hasGsap) gsap.killTweensOf(spans[i]);
      spans[i].remove();
    }
    var animar = viejo && hasGsap && !reduce && !document.hidden && el.hasAttribute('data-v');
    el.setAttribute('data-v', val);
    if (!animar) {
      if (viejo && hasGsap) gsap.killTweensOf(viejo);
      el.innerHTML = '<span>' + val + '</span>';
      return;
    }
    gsap.killTweensOf(viejo);
    gsap.set(viejo, { yPercent: 0 });
    var nuevo = document.createElement('span');
    nuevo.textContent = val;
    el.appendChild(nuevo);
    gsap.fromTo(nuevo, { yPercent: 100 }, { yPercent: 0, duration: 0.6, ease: 'power3.out' });
    gsap.to(viejo, { yPercent: -100, duration: 0.6, ease: 'power3.out', onComplete: function () { viejo.remove(); } });
  }
  if ($('#cd-d')) {
    var tick = function () {
      var d = Math.max(0, FECHA_BODA - Date.now());
      ponerNum($('#cd-d'), pad(d / 86400000, 3));
      ponerNum($('#cd-h'), pad((d % 86400000) / 3600000, 2));
      ponerNum($('#cd-m'), pad((d % 3600000) / 60000, 2));
      ponerNum($('#cd-s'), pad((d % 60000) / 1000, 2));
    };
    tick();
    setInterval(tick, 1000);
    // Al volver a la página (desbloquear el celular, regresar de otra pestaña)
    // se pone el tiempo correcto al instante, sin animaciones atrasadas.
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      $$('.cd-num').forEach(function (el) { el.removeAttribute('data-v'); });
      tick();
    });
  }

  /* ---------- RSVP por pasos (sobre el <form> real que hace POST) ---------- */
  var form = $('#rsvp-form');
  if (form) {
    var pasos = {};
    $$('.paso', form).forEach(function (p) { pasos[p.getAttribute('data-paso')] = p; });
    var flujo = ['asistencia'];
    var idx = 0;
    var inputAlergias = $('#alergias');
    var chipsSel = [];

    var asistenciaActual = function () {
      var r = $('input[name="asistencia"]:checked', form);
      return r ? r.value : null;
    };
    var armarFlujo = function (v) {
      flujo = v === 'no' ? ['asistencia', 'final'] : ['asistencia', 'alergias', 'final'];
      $('#campo-cancion').hidden = v === 'no';
      $('#final-titulo').innerHTML = v === 'no' ? '¿Quieres dejarles <em>unas palabras</em>?' : 'Un último <em>detalle</em>';
    };
    var pintarProgreso = function () {
      var total = flujo.length > 1 ? flujo.length : 3;
      $('#paso-lbl').textContent = 'Paso ' + (idx + 1) + ' de ' + total;
      $('#progreso').style.transform = 'scaleX(' + ((idx + 1) / total) + ')';
    };
    var mostrarPaso = function (nuevo, dir) {
      var actual = pasos[flujo[idx]];
      var siguiente = pasos[flujo[nuevo]];
      if (!siguiente || actual === siguiente) return;
      var cambiar = function () {
        actual.hidden = true;
        siguiente.hidden = false;
        idx = nuevo;
        pintarProgreso();
        var h = $('h3', siguiente);
        if (h) h.focus({ preventScroll: true });
        var card = $('#rsvp-card');
        if (card && card.getBoundingClientRect().top < 60) irA(card, -90);
        if (hasGsap && !reduce) gsap.fromTo(siguiente, { x: 40 * dir, opacity: 0 }, { x: 0, opacity: 1, duration: 0.55, ease: 'power3.out' });
      };
      if (hasGsap && !reduce) gsap.to(actual, { x: -40 * dir, opacity: 0, duration: 0.3, ease: 'power2.in', onComplete: cambiar });
      else cambiar();
    };

    // Estado inicial: solo se ve el primer paso. Si el servidor devolvió errores en los
    // datos (link general), se abre directo en el último paso, donde están esos campos.
    armarFlujo(asistenciaActual() || 'si');
    var inicial = form.getAttribute('data-paso-inicial');
    if (inicial && asistenciaActual() && flujo.indexOf(inicial) > -1) idx = flujo.indexOf(inicial);
    Object.keys(pasos).forEach(function (k) { pasos[k].hidden = k !== flujo[idx]; });
    pintarProgreso();
    if (asistenciaActual() && $('#nav-paso-1')) $('#nav-paso-1').hidden = false;
    if (idx > 0) {
      var primerError = $('[aria-invalid="true"], .aviso', pasos[flujo[idx]]);
      setTimeout(function () { if (primerError) primerError.focus ? primerError.focus({ preventScroll: true }) : null; }, 500);
    }

    // "¿Quisiste decir ...@gmail.com?": un toque corrige los dos campos de correo
    var sug = $('.sugerencia-correo', form);
    if (sug) sug.addEventListener('click', function () {
      form.email.value = form.email2.value = sug.getAttribute('data-correo');
      var e = $('#err-email'); if (e) e.remove();
      form.email.removeAttribute('aria-invalid');
      sug.remove();
    });

    // Marca visual de la opción elegida y del foco (también en celulares sin soporte de :has)
    var radios = $$('input[name="asistencia"]', form);
    var errorAsistencia = $('#error-asistencia');
    var pintarOpciones = function () {
      radios.forEach(function (r) { r.closest('.opcion').classList.toggle('is-sel', r.checked); });
    };
    pintarOpciones();
    radios.forEach(function (r) {
      r.addEventListener('focus', function () { if (r.matches(':focus-visible')) r.closest('.opcion').classList.add('is-focus'); });
      r.addEventListener('blur', function () { r.closest('.opcion').classList.remove('is-focus'); });
      r.addEventListener('change', function () { pintarOpciones(); if (errorAsistencia) errorAsistencia.hidden = true; });
    });

    // Elegir Sí / No. Con dedo o mouse avanza solo al siguiente paso; con teclado NO
    // (las flechas recorren las opciones y el invitado avanza con "Siguiente").
    var conPuntero = false;
    $('.opciones', form).addEventListener('pointerdown', function () { conPuntero = true; });
    $('.opciones', form).addEventListener('keydown', function () { conPuntero = false; });
    radios.forEach(function (r) {
      r.addEventListener('click', function () {
        armarFlujo(r.value);
        pintarOpciones();
        $('#nav-paso-1').hidden = false;
        pintarProgreso();
        if (conPuntero) setTimeout(function () { mostrarPaso(1, 1); }, 360);
        conPuntero = false;
      });
    });
    $$('[data-sig]', form).forEach(function (b) {
      b.addEventListener('click', function () {
        if (idx === 0 && !asistenciaActual()) { if (errorAsistencia) errorAsistencia.hidden = false; return; }
        mostrarPaso(idx + 1, 1);
      });
    });
    $$('[data-atras]', form).forEach(function (b) {
      b.addEventListener('click', function () { if (idx > 0) mostrarPaso(idx - 1, -1); });
    });

    // Enter en un campo de texto = siguiente paso (no enviar antes de tiempo)
    form.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'BUTTON') return;
      if (flujo[idx] !== 'final') {
        e.preventDefault();
        if (idx === 0 && !asistenciaActual()) { if (errorAsistencia) errorAsistencia.hidden = false; return; }
        mostrarPaso(idx + 1, 1);
      }
    });

    // Chips de alergias (se combinan con lo que escriban a mano al enviar)
    var pintarChips = function () {
      $$('.chip', form).forEach(function (c) { c.setAttribute('aria-pressed', String(chipsSel.indexOf(c.getAttribute('data-chip')) > -1)); });
    };
    $$('.chip', form).forEach(function (c) {
      c.addEventListener('click', function () {
        var v = c.getAttribute('data-chip');
        if (v === 'Ninguna') {
          // "Ninguna" solo desmarca los otros chips; lo escrito a mano se respeta
          chipsSel = chipsSel.indexOf('Ninguna') > -1 ? [] : ['Ninguna'];
        } else {
          chipsSel = chipsSel.filter(function (x) { return x !== 'Ninguna'; });
          var i = chipsSel.indexOf(v);
          if (i > -1) chipsSel.splice(i, 1); else chipsSel.push(v);
        }
        pintarChips();
      });
    });

    form.addEventListener('submit', function (e) {
      var v = asistenciaActual();
      if (!v) {
        e.preventDefault();
        if (idx !== 0) mostrarPaso(0, -1);
        if (errorAsistencia) errorAsistencia.hidden = false;
        return;
      }

      if (v === 'no') {
        inputAlergias.value = '';
        $('#cancion').value = '';
      } else {
        // "Mariscos, Sin gluten" + lo escrito, sin repetir y sin guardar "Ninguna"
        var partes = chipsSel.filter(function (x) { return x !== 'Ninguna'; });
        inputAlergias.value.split(',').forEach(function (t) { t = t.trim(); if (t) partes.push(t); });
        var vistos = {};
        inputAlergias.value = partes.filter(function (p) {
          var k = p.toLowerCase();
          if (vistos[k]) return false;
          vistos[k] = true;
          return true;
        }).join(', ');
      }

      var btn = $('#btn-enviar');
      var original = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span class="spin" aria-hidden="true"></span> Enviando';
      // Si el usuario vuelve con el botón "atrás" del navegador, reactivar el botón tal como estaba
      window.addEventListener('pageshow', function () { btn.disabled = false; btn.innerHTML = original; }, { once: true });
    });
  }

  /* ---------- Pétalos (página de gracias, cuando confirman) ---------- */
  function petalos() {
    if (reduce) return;
    var cv = document.createElement('canvas');
    cv.id = 'petalos';
    document.body.appendChild(cv);
    var ctx = cv.getContext('2d');
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = innerWidth * dpr;
    cv.height = innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var colores = ['#F3D6D0', '#EBC3BB', '#F7EBDD', '#E2C898', '#D9A9A0'];
    var ps = [];
    for (var i = 0; i < 70; i++) {
      ps.push({ x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * 0.8, r: 5 + Math.random() * 7, vy: 1 + Math.random() * 1.8, vx: -0.4 + Math.random() * 0.8, a: Math.random() * 6.28, va: -0.04 + Math.random() * 0.08, s: Math.random() * 6.28, c: colores[i % colores.length] });
    }
    var t0 = performance.now();
    (function frame(t) {
      var el = t - t0;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ctx.globalAlpha = el > 4200 ? Math.max(0, 1 - (el - 4200) / 1000) : 1;
      ps.forEach(function (p) {
        p.y += p.vy; p.s += 0.03; p.x += p.vx + Math.sin(p.s) * 0.7; p.a += p.va;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c;
        ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      });
      if (el < 5200) requestAnimationFrame(frame); else cv.remove();
    })(t0);
  }

  /* ---------- Arranque ---------- */
  function arrancar() {
    prepararHero();
    animacionesScroll();
    if (overlay && !overlay.hidden) {
      if (hasGsap && !reduce) gsap.from('#sobre-escena > *', { y: 24, opacity: 0, duration: 1, ease: 'power3.out', stagger: 0.14, delay: 0.1 });
    } else if (heroTl) {
      heroTl.play();
    }
    if (document.body.hasAttribute('data-petalos')) setTimeout(petalos, 700);
    if (location.hash === '#rsvp' && $('#rsvp')) setTimeout(function () { irA('#rsvp', -70); }, 150);
  }
  // Espera a las fuentes para que las animaciones midan bien, pero nunca más de 1.5 s (redes lentas)
  var arrancado = false;
  var arrancarUnaVez = function () { if (!arrancado) { arrancado = true; arrancar(); } };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(arrancarUnaVez);
  setTimeout(arrancarUnaVez, document.fonts ? 1500 : 0);
  window.addEventListener('load', function () { if (hasGsap) ScrollTrigger.refresh(); });
  // Las fotos que cargan tarde cambian la altura de la página: recalculamos las animaciones
  if (hasGsap) {
    var refrescar = null;
    $$('img[loading="lazy"]').forEach(function (img) {
      img.addEventListener('load', function () { clearTimeout(refrescar); refrescar = setTimeout(function () { ScrollTrigger.refresh(); }, 200); });
    });
  }
})();

/* Regalos: botón "Copiar" (número de Yappy / cuenta bancaria) */
(function () {
  function copiar(texto) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(texto);
    return new Promise(function (ok, mal) {
      var t = document.createElement('textarea');
      t.value = texto; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy') ? ok() : mal(); } catch (e) { mal(e); }
      document.body.removeChild(t);
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.reg-copiar');
    if (!b) return;
    var antes = b.dataset.texto || (b.dataset.texto = b.textContent);
    copiar(b.dataset.copiar).then(function () {
      b.textContent = '¡Copiado!'; b.classList.add('ok');
    }, function () {
      b.textContent = 'Mantén presionado el número para copiarlo';
    });
    clearTimeout(b._t);
    b._t = setTimeout(function () { b.textContent = antes; b.classList.remove('ok'); }, 2200);
  });
})();
