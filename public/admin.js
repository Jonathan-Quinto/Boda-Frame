(function () {
  'use strict';

  var buscador = document.getElementById('buscador');
  var filtros = document.getElementById('filtros');
  var filas = document.querySelectorAll('#tabla-invitados tbody tr');
  var filtroActivo = 'todos';

  function aplicarFiltros() {
    var texto = (buscador.value || '').toLowerCase().trim();
    filas.forEach(function (fila) {
      var coincideTexto = !texto || fila.getAttribute('data-nombre').indexOf(texto) !== -1;
      var coincideEstado = filtroActivo === 'todos' || fila.getAttribute('data-estado') === filtroActivo;
      fila.classList.toggle('is-hidden', !(coincideTexto && coincideEstado));
    });
  }

  if (buscador) {
    buscador.addEventListener('input', aplicarFiltros);
  }

  if (filtros) {
    filtros.querySelectorAll('.chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        filtros.querySelectorAll('.chip').forEach(function (c) { c.classList.remove('is-active'); });
        chip.classList.add('is-active');
        filtroActivo = chip.getAttribute('data-filtro');
        aplicarFiltros();
      });
    });
  }

  // Copiar link de invitación al portapapeles
  document.querySelectorAll('.link-copy').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var link = btn.getAttribute('data-link');
      navigator.clipboard.writeText(link).then(function () {
        var textoOriginal = btn.textContent;
        btn.textContent = '¡Copiado!';
        setTimeout(function () { btn.textContent = textoOriginal; }, 1500);
      }).catch(function () {
        window.prompt('Copia el link manualmente:', link);
      });
    });
  });

  // Aprobar / descartar pre-registros
  function accionPendiente(btn, accion) {
    var fila = btn.closest('tr');
    var id = btn.getAttribute('data-id');
    var cuerpo = {};
    if (accion === 'descartar' && !window.confirm('¿Descartar a ' + fila.cells[0].textContent + '? Se borra de la lista de pendientes.')) return;
    fila.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
    btn.textContent = accion === 'aprobar' ? 'Aprobando…' : 'Descartando…';
    fetch('/admin/invitados/' + id + '/' + accion, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo)
    })
      .then(function (r) {
        if (r.redirected || r.status === 401) { window.location = '/admin/login'; return null; } // la sesión expiró
        return r.json();
      })
      .then(function (data) {
        if (!data) return;
        if (!data.ok) { window.alert(data.error || 'No se pudo completar.'); window.location.reload(); return; }
        if (data.aviso) window.alert(data.aviso);
        window.location.reload();
      })
      .catch(function () { window.alert('No se pudo conectar. Intenta de nuevo.'); window.location.reload(); });
  }
  document.querySelectorAll('.btn-aprobar').forEach(function (b) { b.addEventListener('click', function () { accionPendiente(b, 'aprobar'); }); });
  document.querySelectorAll('.btn-descartar').forEach(function (b) { b.addEventListener('click', function () { accionPendiente(b, 'descartar'); }); });

  // Corregir un correo que rebotó
  document.querySelectorAll('.link-corregir').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var nuevo = window.prompt('Escribe el correo correcto:', btn.getAttribute('data-email'));
      if (!nuevo) return;
      fetch('/admin/invitados/' + btn.getAttribute('data-id') + '/correo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: nuevo.trim() })
      })
        .then(function (r) {
          if (r.status === 401) { window.location = '/admin/login'; return null; }
          return r.json();
        })
        .then(function (data) {
          if (!data) return;
          window.alert(data.ok ? data.aviso : (data.error || 'No se pudo corregir.'));
          if (data.ok) window.location.reload();
        })
        .catch(function () { window.alert('No se pudo conectar. Intenta de nuevo.'); });
    });
  });

  // Reenviar invitación a una persona
  document.querySelectorAll('.link-reenviar').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var id = btn.getAttribute('data-id');
      btn.classList.add('is-loading');
      var textoOriginal = btn.textContent;
      btn.textContent = 'Enviando…';

      fetch('/admin/invitados/' + id + '/reenviar', { method: 'POST' })
        .then(function (r) {
          if (r.status === 401) { window.location = '/admin/login'; return {}; }
          return r.json().catch(function () { return { error: 'El correo no salió. Revisa la configuración del correo.' }; });
        })
        .then(function (data) {
          btn.textContent = data.ok ? '¡Enviado!' : 'Error';
          if (!data.ok && data.error) window.alert(data.error);
        })
        .catch(function () {
          btn.textContent = 'Error';
        })
        .finally(function () {
          btn.classList.remove('is-loading');
          setTimeout(function () { btn.textContent = textoOriginal; }, 2000);
        });
    });
  });
})();
