// Envio seguro dos formulários de pesagem e manejo (RNF03 / CA10 – sinal instável no curral).
//
// 1. Rascunho: tudo o que é digitado fica guardado neste aparelho (localStorage) até o
//    servidor confirmar o salvamento. Se a página for recarregada, o rascunho é recuperado.
// 2. Sem conexão: o envio não é tentado; os campos continuam preenchidos.
// 3. Conexão caiu durante o envio: os dados continuam no formulário. Ao tocar em Salvar de novo,
//    o mesmo id_requisicao é reenviado e o servidor não cria registro duplicado.
(function () {
  'use strict';
  var PREFIXO = 'vaca-rascunho:';
  var VALIDADE = 7 * 24 * 60 * 60 * 1000;   // rascunhos com mais de 7 dias são descartados

  var MENSAGENS = {
    offline: 'Sem conexão. Nada foi perdido: os dados continuam no formulário e guardados neste aparelho. Toque em Salvar quando o sinal voltar.',
    falha: 'Não foi possível confirmar o salvamento (a conexão caiu). Os dados continuam aqui. Toque em Salvar de novo: se o registro já tiver chegado, ele não será duplicado.',
    sessao: 'Sua sessão expirou. Os dados ficaram guardados neste aparelho: entre novamente e volte a este formulário.',
    online: 'Conexão restabelecida. Toque em Salvar para enviar.',
    rascunho: 'Rascunho recuperado: os dados ainda NÃO foram salvos. Confira e toque em Salvar.',
  };

  function urlAtual() { return location.pathname + location.search; }
  function chave(form) { return PREFIXO + form.getAttribute('data-envio-seguro'); }

  function ler(form) {
    try {
      var r = JSON.parse(localStorage.getItem(chave(form)) || 'null');
      if (r && Date.now() - r.salvoEm > VALIDADE) { localStorage.removeItem(chave(form)); return null; }
      return r;
    } catch (e) { return null; }
  }
  function gravar(form) {
    try {
      var campos = [];
      new FormData(form).forEach(function (v, k) { campos.push([k, v]); });
      localStorage.setItem(chave(form), JSON.stringify({ url: urlAtual(), salvoEm: Date.now(), campos: campos }));
    } catch (e) { /* armazenamento indisponível: segue sem rascunho */ }
  }
  function apagar(form) { try { localStorage.removeItem(chave(form)); } catch (e) { /* ignora */ } }

  function restaurar(form, rascunho) {
    var valores = {};
    rascunho.campos.forEach(function (c) { (valores[c[0]] = valores[c[0]] || []).push(c[1]); });
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.type === 'submit' || el.type === 'button') return;
      var lista = valores[el.name] || [];
      if (el.type === 'checkbox' || el.type === 'radio') el.checked = lista.indexOf(el.value) >= 0;
      else if (lista.length) el.value = lista[0];
    });
  }

  function aviso(form, tipo, extra) {
    var caixa = form.querySelector('.aviso-envio');
    if (!caixa) {
      caixa = document.createElement('div');
      caixa.className = 'aviso-envio';
      caixa.setAttribute('role', 'alert');
      form.insertBefore(caixa, form.firstChild);
    }
    caixa.className = 'aviso-envio aviso-' + tipo;
    caixa.textContent = MENSAGENS[tipo];
    if (extra) caixa.appendChild(extra);
    caixa.scrollIntoView({ block: 'nearest' });
  }

  function iniciar(form) {
    var botao = form.querySelector('button[type="submit"]:not([formmethod])');
    var textoBotao = botao ? botao.textContent : '';
    var enviando = false;

    // Recupera o rascunho deste mesmo endereço (não em páginas reexibidas com erro).
    var rascunho = ler(form);
    if (rascunho && rascunho.url === urlAtual() && form.getAttribute('data-restaurar') !== 'nao') {
      restaurar(form, rascunho);
      var descartar = document.createElement('button');
      descartar.type = 'button';
      descartar.className = 'btn btn-link p-0 ms-1 align-baseline';
      descartar.textContent = 'Descartar rascunho';
      descartar.addEventListener('click', function () { apagar(form); location.reload(); });
      aviso(form, 'rascunho', descartar);
    }

    var temporizador;
    form.addEventListener('input', function () {
      clearTimeout(temporizador);
      temporizador = setTimeout(function () { gravar(form); }, 300);
    });
    form.addEventListener('change', function () { gravar(form); });

    form.addEventListener('submit', function (e) {
      var origem = e.submitter;
      if (origem && origem.getAttribute('formmethod') === 'get') { gravar(form); return; }
      e.preventDefault();
      gravar(form);
      if (enviando) return;
      if (!navigator.onLine) { aviso(form, 'offline'); return; }

      enviando = true;
      if (botao) { botao.disabled = true; botao.textContent = 'Salvando…'; }
      fetch(form.action, {
        method: 'POST',
        body: new URLSearchParams(new FormData(form)),
        headers: { 'X-Envio-Seguro': '1', Accept: 'application/json' },
        credentials: 'same-origin',
      }).then(function (r) {
        var tipo = r.headers.get('content-type') || '';
        if (tipo.indexOf('application/json') >= 0) {
          return r.json().then(function (d) { apagar(form); location.href = d.destino; });
        }
        if (r.url.indexOf('/login') >= 0) {
          var link = document.createElement('a');
          link.href = '/login'; link.className = 'd-block mt-1'; link.textContent = 'Entrar novamente';
          aviso(form, 'sessao', link);
          return null;
        }
        // Dados inválidos (422): o servidor devolve a página com os erros indicados.
        return r.text().then(function (html) { document.open(); document.write(html); document.close(); });
      }).catch(function () {
        aviso(form, 'falha');
      }).then(function () {
        enviando = false;
        if (botao) { botao.disabled = false; botao.textContent = textoBotao; }
      });
    });

    window.addEventListener('online', function () {
      if (form.querySelector('.aviso-offline, .aviso-falha')) aviso(form, 'online');
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll('form[data-envio-seguro]'), iniciar);
}());
