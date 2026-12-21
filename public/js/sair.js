// Ao tocar em "Sair", apaga os rascunhos de formulário guardados neste aparelho (envio-seguro.js),
// para que os dados não fiquem no celular depois da saída (importante em aparelho compartilhado).
// Se houver rascunho não salvo, pergunta antes, porque esses dados ainda não chegaram ao servidor.
(function () {
  'use strict';
  var PREFIXO = 'vaca-rascunho:';
  var form = document.querySelector('form[data-sair]');
  if (!form) return;

  function chavesRascunho() {
    var chaves = [];
    try {
      for (var i = 0; i < localStorage.length; i += 1) {
        var k = localStorage.key(i);
        if (k && k.indexOf(PREFIXO) === 0) chaves.push(k);
      }
    } catch (e) { /* armazenamento indisponível: não há rascunho */ }
    return chaves;
  }

  form.addEventListener('submit', function (e) {
    var chaves = chavesRascunho();
    if (!chaves.length) return;
    if (!window.confirm('Há um formulário com dados ainda NÃO salvos neste aparelho. Se sair, eles serão apagados. Sair mesmo assim?')) {
      e.preventDefault();
      return;
    }
    chaves.forEach(function (k) { try { localStorage.removeItem(k); } catch (erro) { /* ignora */ } });
  });
}());
