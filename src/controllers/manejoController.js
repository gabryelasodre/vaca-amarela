// Manejo sanitário por animal ou por lote (RF05).
const crypto = require('crypto');
const { sucesso } = require('../servicos/resposta');
const animais = require('../models/animalModel');
const lotes = require('../models/loteModel');
const manejos = require('../models/manejoModel');
const { validarManejo, TIPOS } = require('../validacao/manejo');
const alertas = require('../servicos/alertas');
const { UUID, idValido, hojeISO } = require('../validacao/comum');

async function telaFormulario(res, pid, valores, erros, status = 200) {
  const [listaAnimais, listaLotes] = await Promise.all([animais.ativos(pid), lotes.listar(pid)]);
  const loteEscolhido = valores.modo === 'lote' && valores.lote_id
    ? listaLotes.find((l) => l.id === valores.lote_id) : null;
  const animaisDoLote = loteEscolhido ? listaAnimais.filter((a) => a.lote_id === loteEscolhido.id) : [];
  // Ao abrir o lote, todos os animais vêm marcados; em caso de erro, mantém o que o usuário marcou.
  const marcados = valores.animaisMarcados || animaisDoLote.map((a) => a.id);
  res.status(status).render('manejos/formulario', {
    titulo: 'Registrar manejo', ativo: 'manejos', valores, erros, tipos: TIPOS,
    animais: listaAnimais, lotes: listaLotes, animaisDoLote, marcados, hoje: hojeISO(),
  });
}

async function novo(req, res, next) {
  try {
    const q = req.query;
    const valores = {
      modo: q.modo === 'lote' ? 'lote' : 'animal',
      animal_id: idValido(q.animal_id || q.animal),
      lote_id: idValido(q.lote_id || q.lote),
      tipo: TIPOS[q.tipo] ? q.tipo : '',
      produto: String(q.produto || '').slice(0, 120),
      data_aplicacao: /^\d{4}-\d{2}-\d{2}$/.test(q.data_aplicacao || '') ? q.data_aplicacao : hojeISO(),
      proxima_aplicacao: /^\d{4}-\d{2}-\d{2}$/.test(q.proxima_aplicacao || '') ? q.proxima_aplicacao : '',
      observacoes: String(q.observacoes || '').slice(0, 500),
      id_requisicao: UUID.test(q.id_requisicao || '') ? q.id_requisicao : crypto.randomUUID(),
    };
    await telaFormulario(res, req.session.usuario.propriedadeId, valores, {});
  } catch (erro) { next(erro); }
}

async function salvar(req, res, next) {
  const pid = req.session.usuario.propriedadeId;
  const { dados, erros } = validarManejo(req.body);
  const reexibir = () => telaFormulario(res, pid, { ...dados, animaisMarcados: dados.animais }, erros, 422);
  try {
    let r; let destino;
    if (dados.modo === 'animal') {
      const animal = dados.animal_id && await animais.buscar(pid, dados.animal_id);
      if (dados.animal_id && (!animal || animal.situacao !== 'ativo')) erros.animal_id = 'Escolha um animal ativo da propriedade.';
      if (Object.keys(erros).length) return reexibir();
      r = await manejos.registrarIndividual(dados);
      destino = `/animais/${animal.id}`;
    } else {
      if (dados.lote_id && !(await lotes.pertence(pid, dados.lote_id))) erros.lote_id = 'Lote inválido.';
      // Só aceita animais ativos que estão no lote escolhido (impede ids de outra propriedade).
      const doLote = dados.lote_id && !erros.lote_id ? await animais.ativos(pid, dados.lote_id) : [];
      const permitidos = new Set(doLote.map((a) => a.id));
      if (dados.animais.some((id) => !permitidos.has(id))) erros.animais = 'Há animais marcados que não estão neste lote.';
      if (Object.keys(erros).length) return reexibir();
      r = await manejos.registrarLote(dados, dados.animais);
      destino = '/manejos';
    }
    req.session.aviso = r.duplicada
      ? 'Este manejo já tinha sido salvo. Nenhum registro duplicado foi criado.'
      : `Manejo salvo: ${dados.produto} em ${r.total} ${r.total > 1 ? 'animais' : 'animal'}.`;
    sucesso(req, res, destino);
  } catch (erro) { next(erro); }
}

async function listar(req, res, next) {
  try {
    const pid = req.session.usuario.propriedadeId;
    const [recentes, pendentes] = await Promise.all([
      manejos.recentes(pid), manejos.pendentes(pid, alertas.PRAZO_DIAS),
    ]);
    res.render('manejos/lista', {
      titulo: 'Manejos', ativo: 'manejos', tipos: TIPOS, recentes, alertas: alertas.agrupar(pendentes),
    });
  } catch (erro) { next(erro); }
}

module.exports = { novo, salvar, listar };
