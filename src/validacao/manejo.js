// Validação do formulário de manejo sanitário (executada no servidor).
const { UUID, texto, idValido, dataValida, somarDias, hojeISO } = require('./comum');

const TIPOS = { vacina: 'Vacina', vermifugo: 'Vermífugo', medicamento: 'Medicamento', outro: 'Outro' };

// Campos repetidos (caixas de seleção) chegam como texto ou lista.
function lista(v) {
  if (v === undefined || v === null || v === '') return [];
  return (Array.isArray(v) ? v : [v]).map(idValido).filter(Boolean);
}

function validarManejo(corpo) {
  const erros = {};
  const dados = {
    modo: corpo.modo === 'lote' ? 'lote' : 'animal',
    animal_id: idValido(corpo.animal_id),
    lote_id: idValido(corpo.lote_id),
    animais: [...new Set(lista(corpo.animais))],
    tipo: texto(corpo.tipo),
    produto: texto(corpo.produto),
    data_aplicacao: texto(corpo.data_aplicacao),
    proxima_aplicacao: texto(corpo.proxima_aplicacao) || null,
    observacoes: texto(corpo.observacoes) || null,
    id_requisicao: texto(corpo.id_requisicao),
  };

  if (dados.modo === 'animal' && !dados.animal_id) erros.animal_id = 'Escolha o animal.';
  if (dados.modo === 'lote') {
    if (!dados.lote_id) erros.lote_id = 'Escolha o lote.';
    else if (dados.animais.length === 0) erros.animais = 'Marque pelo menos um animal do lote.';
  }
  if (!TIPOS[dados.tipo]) erros.tipo = 'Escolha o tipo de manejo.';
  if (!dados.produto) erros.produto = 'Informe o produto aplicado.';
  else if (dados.produto.length > 120) erros.produto = 'Use no máximo 120 caracteres.';
  if (!dados.data_aplicacao) erros.data_aplicacao = 'Informe a data da aplicação.';
  else if (!dataValida(dados.data_aplicacao)) erros.data_aplicacao = 'Data inválida.';
  else if (dados.data_aplicacao > hojeISO()) erros.data_aplicacao = 'A data da aplicação não pode ser futura.';
  if (dados.proxima_aplicacao) {
    if (!dataValida(dados.proxima_aplicacao)) erros.proxima_aplicacao = 'Data inválida.';
    else if (!erros.data_aplicacao && dados.proxima_aplicacao <= dados.data_aplicacao) {
      erros.proxima_aplicacao = 'A próxima aplicação deve ser depois da data da aplicação.';
    } else if (!erros.data_aplicacao && dados.proxima_aplicacao > somarDias(dados.data_aplicacao, 3 * 366)) {
      erros.proxima_aplicacao = 'Use uma data em até 3 anos.';
    }
  }
  if (dados.observacoes && dados.observacoes.length > 500) erros.observacoes = 'Use no máximo 500 caracteres.';
  if (!UUID.test(dados.id_requisicao)) erros.geral = 'Formulário expirado. Recarregue a página e tente novamente.';
  return { dados, erros };
}

module.exports = { validarManejo, TIPOS };
