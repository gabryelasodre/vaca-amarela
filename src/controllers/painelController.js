const rebanho = require('../models/rebanhoModel');
const manejos = require('../models/manejoModel');
const pesagens = require('../models/pesagemModel');
const alertas = require('../servicos/alertas');
const { TIPOS } = require('../validacao/manejo');

// Painel (RF09 / CA09): totais do rebanho, alertas de manejo e últimas pesagens.
async function inicio(req, res, next) {
  try {
    const pid = req.session.usuario.propriedadeId;
    const [categorias, porLote, pendentes, ultimasPesagens] = await Promise.all([
      rebanho.resumoPorCategoria(pid), rebanho.resumoPorLote(pid),
      manejos.pendentes(pid, alertas.PRAZO_DIAS), pesagens.recentes(pid, 5),
    ]);
    const total = categorias.reduce((soma, c) => soma + c.total, 0);
    res.render('paginas/inicio', {
      titulo: 'Início', ativo: 'inicio', categorias, porLote, total,
      alertas: alertas.agrupar(pendentes), tipos: TIPOS, ultimasPesagens,
    });
  } catch (erro) {
    next(erro);
  }
}

function emConstrucao(req, res) {
  const area = req.path.replace('/', '');
  res.render('paginas/mensagem', {
    titulo: 'Em construção', ativo: area,
    texto: 'Esta área será desenvolvida nas próximas sprints do projeto.',
  });
}

function mais(req, res) {
  res.render('paginas/mais', { titulo: 'Mais', ativo: 'mais' });
}

module.exports = { inicio, emConstrucao, mais };
