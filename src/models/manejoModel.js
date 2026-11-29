// Manejo sanitário (RF05). Toda aplicação gera UMA linha em `manejo` por animal tratado;
// no manejo por lote, as linhas ficam vinculadas a um `manejo_coletivo`. Assim o histórico
// de cada animal não depende do lote em que ele está hoje (CA06, CA07).
const sql = require('../config/db');

const CAMPOS = ['tipo', 'produto', 'data_aplicacao', 'proxima_aplicacao', 'observacoes'];

// Reenvio do mesmo formulário (mesmo id_requisicao) não grava de novo – CA10.
async function registrarIndividual(dados) {
  const [novo] = await sql`
    INSERT INTO manejo ${sql({ ...dados, realizado: true }, 'animal_id', ...CAMPOS, 'realizado', 'id_requisicao')}
    ON CONFLICT (id_requisicao) DO NOTHING
    RETURNING id`;
  return { duplicada: !novo, total: novo ? 1 : 0 };
}

async function registrarLote(dados, animalIds) {
  return sql.begin(async (tx) => {
    const [coletivo] = await tx`
      INSERT INTO manejo_coletivo (lote_id, tipo, produto, data_aplicacao, proxima_aplicacao, id_requisicao)
      VALUES (${dados.lote_id}, ${dados.tipo}, ${dados.produto}, ${dados.data_aplicacao},
              ${dados.proxima_aplicacao}, ${dados.id_requisicao})
      ON CONFLICT (id_requisicao) DO NOTHING
      RETURNING id`;
    if (!coletivo) return { duplicada: true, total: 0 };
    const linhas = animalIds.map((animalId) => ({
      animal_id: animalId, manejo_coletivo_id: coletivo.id, tipo: dados.tipo, produto: dados.produto,
      data_aplicacao: dados.data_aplicacao, proxima_aplicacao: dados.proxima_aplicacao,
      observacoes: dados.observacoes, realizado: true,
    }));
    await tx`INSERT INTO manejo ${sql(linhas, 'animal_id', 'manejo_coletivo_id', ...CAMPOS, 'realizado')}`;
    return { duplicada: false, total: linhas.length, coletivoId: coletivo.id };
  });
}

function doAnimal(animalId) {
  return sql`
    SELECT m.id, m.tipo, m.produto, m.data_aplicacao, m.proxima_aplicacao, m.observacoes,
           l.nome AS lote
      FROM manejo m
      LEFT JOIN manejo_coletivo mc ON mc.id = m.manejo_coletivo_id
      LEFT JOIN lote l ON l.id = mc.lote_id
     WHERE m.animal_id = ${animalId}
     ORDER BY m.data_aplicacao DESC, m.id DESC`;
}

// Últimos registros da propriedade: aplicações por lote (com nº de animais) e individuais.
async function recentes(propriedadeId, limite = 15) {
  const [coletivos, individuais] = await Promise.all([
    sql`SELECT mc.id, mc.tipo, mc.produto, mc.data_aplicacao, mc.proxima_aplicacao, mc.criado_em,
               l.nome AS lote, COUNT(m.id)::int AS animais
          FROM manejo_coletivo mc
          JOIN lote l ON l.id = mc.lote_id
          LEFT JOIN manejo m ON m.manejo_coletivo_id = mc.id
         WHERE l.propriedade_id = ${propriedadeId}
         GROUP BY mc.id, l.nome
         ORDER BY mc.data_aplicacao DESC, mc.id DESC LIMIT ${limite}`,
    sql`SELECT m.id, m.tipo, m.produto, m.data_aplicacao, m.proxima_aplicacao, m.criado_em,
               a.id AS animal_id, a.numero, a.nome
          FROM manejo m JOIN animal a ON a.id = m.animal_id
         WHERE a.propriedade_id = ${propriedadeId} AND m.manejo_coletivo_id IS NULL
         ORDER BY m.data_aplicacao DESC, m.id DESC LIMIT ${limite}`,
  ]);
  return [...coletivos.map((c) => ({ ...c, modo: 'lote' })), ...individuais.map((i) => ({ ...i, modo: 'animal' }))]
    .sort((a, b) => (b.data_aplicacao.localeCompare(a.data_aplicacao)) || (b.criado_em - a.criado_em))
    .slice(0, limite);
}

// Aplicações pendentes (próxima aplicação vencida ou em até `prazo` dias) de animais ativos,
// considerando só o registro mais recente de cada produto em cada animal.
function pendentes(propriedadeId, prazo) {
  return sql`
    SELECT m.id, m.animal_id, a.numero, a.nome, m.manejo_coletivo_id, m.tipo, m.produto,
           m.proxima_aplicacao, (m.proxima_aplicacao - CURRENT_DATE)::int AS dias,
           lc.id AS lote_aplicacao_id, lc.nome AS lote_aplicacao
      FROM manejo m
      JOIN animal a ON a.id = m.animal_id
      LEFT JOIN manejo_coletivo mc ON mc.id = m.manejo_coletivo_id
      LEFT JOIN lote lc ON lc.id = mc.lote_id
     WHERE a.propriedade_id = ${propriedadeId} AND a.situacao = 'ativo'
       AND m.proxima_aplicacao IS NOT NULL
       AND m.proxima_aplicacao <= CURRENT_DATE + ${prazo}::int
       AND NOT EXISTS (
             SELECT 1 FROM manejo m2
              WHERE m2.animal_id = m.animal_id AND lower(m2.produto) = lower(m.produto)
                AND (m2.data_aplicacao > m.data_aplicacao
                     OR (m2.data_aplicacao = m.data_aplicacao AND m2.id > m.id)))
     ORDER BY m.proxima_aplicacao, m.manejo_coletivo_id NULLS LAST, m.id`;
}

module.exports = { registrarIndividual, registrarLote, doAnimal, recentes, pendentes };
