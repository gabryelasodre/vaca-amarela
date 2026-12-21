const { Router } = require('express');
const painel = require('../controllers/painelController');
const saude = require('../controllers/saudeController');
const autenticacao = require('../controllers/autenticacaoController');
const animal = require('../controllers/animalController');
const lote = require('../controllers/loteController');
const pesagem = require('../controllers/pesagemController');
const manejo = require('../controllers/manejoController');
const { exigirLogin } = require('../middlewares/autenticacao');

const rotas = Router();

// Erros em funções assíncronas (ex.: banco caiu no meio do tratamento) seguem para a página de
// erro do app.js. O Express 4 não faz isso sozinho: a promessa rejeitada ficaria sem tratamento,
// a requisição sem resposta e, no Node 20+, o processo do servidor seria encerrado.
const protegida = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
for (const metodo of ['get', 'post']) {
  const original = rotas[metodo].bind(rotas);
  rotas[metodo] = (caminho, ...funcoes) => original(caminho, ...funcoes.map(protegida));
}

// Rotas públicas
rotas.get('/saude', saude.verificar);
rotas.get('/login', autenticacao.formulario);
rotas.post('/login', autenticacao.entrar);

// Daqui em diante, somente usuários autenticados (RF01)
rotas.use(exigirLogin);
rotas.post('/sair', autenticacao.sair);
rotas.get('/', painel.inicio);

rotas.get('/animais', animal.listar);
rotas.get('/animais/novo', animal.novo);
rotas.post('/animais', animal.salvar);
rotas.get('/animais/:id', animal.ficha);
rotas.get('/animais/:id/editar', animal.editar);
rotas.post('/animais/:id', animal.salvar);
rotas.post('/animais/:id/inativar', animal.inativar);
rotas.post('/animais/:id/reativar', animal.reativar);

rotas.get('/pesagens/nova', pesagem.nova);
rotas.post('/pesagens', pesagem.salvar);

rotas.get('/lotes', lote.listar);
rotas.post('/lotes', lote.criar);
rotas.get('/mais', painel.mais);

rotas.get('/manejos', manejo.listar);
rotas.get('/manejos/novo', manejo.novo);
rotas.post('/manejos', manejo.salvar);

module.exports = rotas;
