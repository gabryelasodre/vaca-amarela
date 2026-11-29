// Consultas de leitura do rebanho para o painel (camada Model).
const sql = require('../config/db');

function resumoPorCategoria(propriedadeId) {
  return sql`
    SELECT categoria, COUNT(*)::int AS total
      FROM animal
     WHERE propriedade_id = ${propriedadeId} AND situacao = 'ativo'
     GROUP BY categoria
     ORDER BY categoria`;
}

function resumoPorLote(propriedadeId) {
  return sql`
    SELECT l.id, COALESCE(l.nome, 'Sem lote') AS nome, COUNT(*)::int AS total
      FROM animal a LEFT JOIN lote l ON l.id = a.lote_id
     WHERE a.propriedade_id = ${propriedadeId} AND a.situacao = 'ativo'
     GROUP BY l.id, l.nome
     ORDER BY l.nome NULLS LAST`;
}

module.exports = { resumoPorCategoria, resumoPorLote };
