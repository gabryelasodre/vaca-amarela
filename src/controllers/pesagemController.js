// Pesagens (RF04): registro com validação no servidor e cálculo do GMD.
const crypto = require('crypto');
const { sucesso } = require('../servicos/resposta');
const animais = require('../models/animalModel');
const pesagens = require('../models/pesagemModel');
const { calcularGMD, formatarGMD } = require('../servicos/gmd');
const { UUID, texto, idValido, dataValida, hojeISO } = require('../validacao/comum');

const PESO_MIN = 1; const PESO_MAX = 1999.9;

function validarPesagem(corpo) {
  const erros = {};
  const pesoTexto = texto(corpo.peso_kg).replace(',', '.');
  const dados = {
    animal_id: idValido(corpo.animal_id),
    data: texto(corpo.data),
    peso_kg: pesoTexto === '' ? null : Number(pesoTexto),
    peso_texto: texto(corpo.peso_kg),
    id_requisicao: texto(corpo.id_requisicao),
  };
  if (!dados.animal_id) erros.animal_id = 'Escolha o animal.';
  if (!dados.data) erros.data = 'Informe a data da pesagem.';
  else if (!dataValida(dados.data)) erros.data = 'Data inválida.';
  else if (dados.data > hojeISO()) erros.data = 'A data da pesagem não pode ser futura.';
  if (dados.peso_kg === null) erros.peso_kg = 'Informe o peso em kg.';
  else if (!/^\d{1,4}(\.\d)?$/.test(pesoTexto) || dados.peso_kg < PESO_MIN || dados.peso_kg > PESO_MAX) {
    erros.peso_kg = 'Informe um peso entre 1 e 1999,9 kg (até uma casa decimal).';
  }
  if (!UUID.test(dados.id_requisicao)) erros.geral = 'Formulário expirado. Recarregue a página e tente novamente.';
  return { dados, erros };
}

async function telaFormulario(res, pid, valores, erros, status = 200) {
  const lista = await animais.ativos(pid);
  const escolhido = valores.animal_id ? lista.find((a) => a.id === valores.animal_id) : null;
  const anterior = escolhido ? await pesagens.ultima(escolhido.id) : null;
  res.status(status).render('pesagens/formulario', {
    titulo: 'Registrar pesagem', ativo: 'animais', animais: lista, valores, erros, anterior,
    hoje: hojeISO(), voltar: escolhido ? `/animais/${escolhido.id}` : '/animais',
  });
}

async function nova(req, res, next) {
  try {
    await telaFormulario(res, req.session.usuario.propriedadeId, {
      animal_id: idValido(req.query.animal), data: hojeISO(), id_requisicao: crypto.randomUUID(),
    }, {});
  } catch (erro) { next(erro); }
}

async function salvar(req, res, next) {
  const pid = req.session.usuario.propriedadeId;
  const { dados, erros } = validarPesagem(req.body);
  try {
    const animal = dados.animal_id && await animais.buscar(pid, dados.animal_id);
    if (dados.animal_id && (!animal || animal.situacao !== 'ativo')) erros.animal_id = 'Escolha um animal ativo da propriedade.';
    if (Object.keys(erros).length) return telaFormulario(res, pid, dados, erros, 422);

    const anterior = await pesagens.ultima(animal.id);
    const r = await pesagens.registrar(dados);
    if (r.duplicada) {
      req.session.aviso = 'Esta pesagem já tinha sido salva. Nenhum registro duplicado foi criado.';
      return sucesso(req, res, `/animais/${r.animalId}`);
    }
    let msg = `Pesagem salva: ${String(dados.peso_kg).replace('.', ',')} kg.`;
    if (anterior && anterior.data < dados.data) {
      msg += ` GMD desde a pesagem anterior: ${formatarGMD(calcularGMD(anterior, dados))} kg/dia.`;
    }
    req.session.aviso = msg;
    sucesso(req, res, `/animais/${animal.id}`);
  } catch (erro) { next(erro); }
}

module.exports = { nova, salvar, validarPesagem };
