/**
 * landing-connect.js — snippet para conectar un landing externo (Webflow/WordPress)
 * con el sistema. Se incrusta asi:
 *   <script src="https://algodiferente.do/landing-connect.js" data-landing="mi-slug"></script>
 *
 * Lee el mapeo de campos (GET /config), PRESENTA datos del padron (GET /lookup) y
 * ESCRIBE el registro (POST /register). Si la cedula no esta en el padron, abre su
 * propio modal para capturar foto frontal + trasera (multipart).
 *
 * Personalizacion opcional: define window.landingConnectNotify = function(msg, isError){...}
 * para mostrar mensajes con tu propio UI (si no, usa alert()).
 */
(function () {
  'use strict';

  var script = document.currentScript || (function () {
    var s = document.getElementsByTagName('script');
    return s[s.length - 1];
  })();
  var slug = script.getAttribute('data-landing');
  if (!slug) { console.error('[landing-connect] falta el atributo data-landing en el <script>'); return; }

  var apiOrigin;
  try { apiOrigin = new URL(script.src).origin; } catch (e) { apiOrigin = window.location.origin; }
  var base = apiOrigin + '/api/landing-pages/' + encodeURIComponent(slug);

  var config = null;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function digits(s) { return (s || '').replace(/\D/g, ''); }
  function parse(r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, body: j }; }); }

  function notify(msg, isError) {
    if (typeof window.landingConnectNotify === 'function') { window.landingConnectNotify(msg, isError); return; }
    alert(msg);
  }

  function elByExternalName(name) {
    return document.querySelector('[name="' + name + '"]') || document.getElementById(name);
  }
  function fieldByMapping(systemField) {
    if (!config || !config.field_mapping || !config.field_mapping.write) return null;
    var m = config.field_mapping.write.filter(function (w) { return w.system_field === systemField; })[0];
    return m ? elByExternalName(m.external_name) : null;
  }
  function buildWritePayload() {
    var payload = {};
    (config.field_mapping.write || []).forEach(function (w) {
      var el = elByExternalName(w.external_name);
      if (el) payload[w.external_name] = el.value;
    });
    return payload;
  }
  function setPresent(data) {
    (config.field_mapping.present || []).forEach(function (p) {
      var t = $(p.target);
      if (!t) return;
      var val = '';
      if (p.source === 'padron.full_name') val = data.full_name || '';
      else if (p.source === 'registration.status') val = data.registered ? 'Ya registrado' : 'Disponible';
      if ('value' in t) t.value = val; else t.textContent = val;
    });
  }

  function submitJson(payload) {
    return fetch(base + '/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    }).then(parse);
  }
  function submitMultipart(payload, front, back) {
    var fd = new FormData();
    Object.keys(payload).forEach(function (k) { fd.append(k, payload[k]); });
    fd.append('cedula_front', front);
    fd.append('cedula_back', back);
    return fetch(base + '/register', { method: 'POST', body: fd }).then(parse);
  }

  function showImageModal(onSend) {
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;z-index:2147483647;font-family:sans-serif';
    ov.innerHTML =
      '<div style="background:#fff;border-radius:12px;max-width:420px;width:92%;padding:22px;box-shadow:0 10px 40px rgba(0,0,0,.3)">' +
      '<h3 style="margin:0 0 6px">Verifica tu cedula</h3>' +
      '<p style="margin:0 0 14px;font-size:14px;color:#555">Tu cedula no aparece en el padron. Sube una foto <b>frontal</b> y <b>trasera</b> de la cedula para validacion.</p>' +
      '<label style="font-size:13px;display:block">Foto frontal</label>' +
      '<input type="file" accept="image/*" id="lc-front" style="display:block;margin:4px 0 12px;width:100%">' +
      '<label style="font-size:13px;display:block">Foto trasera</label>' +
      '<input type="file" accept="image/*" id="lc-back" style="display:block;margin:4px 0 12px;width:100%">' +
      '<div id="lc-modal-err" style="color:#c00;font-size:13px;min-height:16px"></div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px">' +
      '<button id="lc-cancel" type="button" style="padding:8px 14px;border:1px solid #ccc;background:#fff;border-radius:8px;cursor:pointer">Cancelar</button>' +
      '<button id="lc-send" type="button" style="padding:8px 14px;border:0;background:#2563eb;color:#fff;border-radius:8px;cursor:pointer">Enviar</button>' +
      '</div></div>';
    document.body.appendChild(ov);
    var close = function () { if (ov.parentNode) document.body.removeChild(ov); };
    $('#lc-cancel', ov).onclick = close;
    $('#lc-send', ov).onclick = function () {
      var f = $('#lc-front', ov).files[0], b = $('#lc-back', ov).files[0];
      if (!f || !b) { $('#lc-modal-err', ov).textContent = 'Sube ambas fotos.'; return; }
      $('#lc-send', ov).disabled = true;
      onSend(f, b, close, function (msg) { $('#lc-modal-err', ov).textContent = msg; $('#lc-send', ov).disabled = false; });
    };
  }

  function openImageFlow(payload) {
    showImageModal(function (front, back, close, fail) {
      submitMultipart(payload, front, back).then(function (res) {
        if (res.ok) { close(); notify(res.body.message || 'Registro recibido. Pendiente de validacion.', false); }
        else { fail(res.body.message || res.body.error || 'Error al enviar'); }
      }).catch(function () { fail('Error de conexion'); });
    });
  }

  function onCedulaBlur() {
    var el = fieldByMapping('cedula');
    if (!el) return;
    var c = digits(el.value);
    if (c.length !== 11) return;
    fetch(base + '/lookup?cedula=' + c).then(parse).then(function (res) {
      if (res.ok && res.body.found) { setPresent(res.body); el.setAttribute('data-lc-found', '1'); }
      else { el.setAttribute('data-lc-found', '0'); }
    }).catch(function () {});
  }

  function onSubmit(e) {
    var cedEl = fieldByMapping('cedula');
    var c = digits(cedEl ? cedEl.value : '');
    e.preventDefault();
    if (c.length !== 11) { notify('Error. Cantidad de numeros incompletos.', true); return; }
    var payload = buildWritePayload();
    var found = cedEl && cedEl.getAttribute('data-lc-found') === '1';
    if (found) {
      submitJson(payload).then(function (res) {
        if (res.ok) notify(res.body.message || 'Registro exitoso', false);
        else if (res.status === 422 && res.body.error === 'CEDULA_IMAGE_REQUIRED') openImageFlow(payload);
        else notify(res.body.message || res.body.error || 'Error', true);
      }).catch(function () { notify('Error de conexion', true); });
    } else {
      openImageFlow(payload);
    }
  }

  function init() {
    fetch(base + '/config').then(parse).then(function (res) {
      if (!res.ok) { console.error('[landing-connect] error de config', res.body); return; }
      config = res.body;
      var ced = fieldByMapping('cedula');
      if (ced) ced.addEventListener('blur', onCedulaBlur);
      var form = ced ? ced.closest('form') : document.querySelector('form');
      if (form) form.addEventListener('submit', onSubmit);
    }).catch(function (e) { console.error('[landing-connect]', e); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
