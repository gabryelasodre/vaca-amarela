// Formulário de manejo: ao trocar "Um animal/Um lote" ou o lote, recarrega o formulário
// (mantendo o que já foi digitado) para listar os animais do lote. Sem JavaScript,
// o botão "Mostrar animais do lote" faz o mesmo.
(function () {
  var form = document.getElementById('form-manejo');
  if (!form) return;
  var recarregar = form.querySelector('.js-recarregar');
  function aoMudar() { if (recarregar) recarregar.click(); }
  form.querySelectorAll('input[name="modo"]').forEach(function (r) { r.addEventListener('change', aoMudar); });
  var lote = form.querySelector('#lote_id');
  if (lote) lote.addEventListener('change', aoMudar);
  // Com JavaScript ativo a troca é automática; o botão fica oculto (continua sendo usado por aoMudar).
  if (recarregar) recarregar.parentElement.hidden = true;

  // Contagem dos animais marcados
  var contagem = form.querySelector('.js-contagem');
  if (contagem) {
    form.addEventListener('change', function (e) {
      if (e.target.name === 'animais') {
        contagem.textContent = form.querySelectorAll('input[name="animais"]:checked').length;
      }
    });
  }
}());
