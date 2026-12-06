// Lista de animais: em telas grandes os filtros ficam sempre abertos na coluna lateral.
// (Arquivo separado: a política de segurança de conteúdo não permite scripts dentro da página.)
(function () {
  var filtros = document.querySelector('.filtros');
  if (filtros && window.matchMedia('(min-width: 768px)').matches) filtros.open = true;
}());
