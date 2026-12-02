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

  // Importar la lista de invitados (CSV): manda el archivo tal cual y muestra el resumen
  var formImportar = document.getElementById('form-importar');
  if (formImportar) {
    var esc = function (t) { var d = document.createElement('div'); d.textContent = t == null ? '' : String(t); return d.innerHTML; };
    formImportar.addEventListener('submit', function (e) {
      e.preventDefault();
      var archivo = document.getElementById('archivo-csv').files[0];
      var caja = document.getElementById('importar-resultado');
      var boton = document.getElementById('btn-importar');
      if (!archivo) return;
      boton.disabled = true;
      boton.textContent = 'Importando…';
      caja.hidden = false;
      caja.innerHTML = '<p>Revisando el archivo y los correos…</p>';
      fetch('/admin/importar', { method: 'POST', headers: { 'Content-Type': 'text/csv' }, body: archivo })
        .then(function (r) {
          if (r.status === 401 || r.redirected) { window.location = '/admin/login'; return null; }
          return r.json().catch(function () { return { error: 'El servidor no respondió bien. Revisa que el archivo pese menos de 2 MB.' }; });
        })
        .then(function (d) {
          if (!d) return;
          if (!d.ok) { caja.innerHTML = '<p class="importar-error">' + esc(d.error || 'No se pudo importar.') + '</p>'; return; }
          var html = '<p class="importar-total"><b>' + d.importados.length + '</b> importados · <b>' + d.saltadas.length + '</b> saltados' +
            (d.aprobados.length ? ' · <b>' + d.aprobados.length + '</b> pre-registros aprobados' : '') + '</p>';
          html += '<p class="importar-nota">Separador detectado: ' + esc(d.separador) + (d.sinEncabezado ? ' · sin encabezado (se asumió nombre, correo)' : '') + '</p>';
          var motivos = Object.keys(d.motivos || {});
          if (motivos.length) {
            html += '<ul class="importar-motivos">' + motivos.map(function (m) { return '<li>' + esc(m) + ': <b>' + d.motivos[m] + '</b></li>'; }).join('') + '</ul>';
          }
          if (d.saltadas.length) {
            html += '<details open><summary>Filas saltadas (' + d.saltadas.length + ')</summary><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Fila</th><th>Nombre</th><th>Correo</th><th>Motivo</th></tr></thead><tbody>' +
              d.saltadas.map(function (s) { return '<tr><td>' + s.fila + '</td><td>' + esc(s.nombre || '—') + '</td><td>' + esc(s.email || '—') + '</td><td>' + esc(s.motivo) + '</td></tr>'; }).join('') +
              '</tbody></table></div></details>';
          }
          if (d.importados.length) {
            html += '<details><summary>Importados y su link (' + d.importados.length + ')</summary><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Nombre</th><th>Correo</th><th>Link</th></tr></thead><tbody>' +
              d.importados.map(function (s) { return '<tr><td>' + esc(s.nombre) + '</td><td>' + esc(s.email) + '</td><td><code class="importar-link">' + esc(s.link) + '</code></td></tr>'; }).join('') +
              '</tbody></table></div></details>';
            html += '<p><button type="button" class="btn btn-ghost" id="btn-recargar" style="padding:8px 16px; font-size:12.5px;">Ver la lista actualizada</button></p>';
          }
          caja.innerHTML = html;
          var recargar = document.getElementById('btn-recargar');
          if (recargar) recargar.addEventListener('click', function () { window.location.reload(); });
        })
        .catch(function () { caja.innerHTML = '<p class="importar-error">No se pudo conectar. Intenta de nuevo.</p>'; })
        .finally(function () { boton.disabled = false; boton.textContent = 'Importar'; formImportar.reset(); });
    });
  }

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
