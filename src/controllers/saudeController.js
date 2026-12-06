const sql = require('../config/db');

const producao = process.env.NODE_ENV === 'production';

// Verifica se a aplicação está no ar e se consegue acessar o banco de dados.
// Em produção, a rota pública não informa a versão do banco nem detalhes de erro
// (evita expor informações úteis a um atacante – RNF06).
async function verificar(req, res) {
  const inicio = Date.now();
  try {
    const [linha] = await sql`SELECT version() AS versao`;
    const resposta = { aplicacao: 'ok', banco: 'ok', tempo_resposta_ms: Date.now() - inicio };
    if (!producao) resposta.versao_banco = linha.versao.split(',')[0];
    res.json(resposta);
  } catch (erro) {
    const resposta = { aplicacao: 'ok', banco: 'indisponível' };
    if (!producao) resposta.detalhe = erro.code || erro.message;
    res.status(503).json(resposta);
  }
}

module.exports = { verificar };
