// Acesso aos dados de pesagens. A propriedade é sempre conferida pelo animal (RNF06).
const sql = require('../config/db');

function doAnimal(animalId) {
  return sql`
    SELECT id, data, peso_kg FROM pesagem
     WHERE animal_id = ${animalId}
     ORDER BY data, id`;
}

async function ultima(animalId) {
  const [p] = await sql`SELECT data, peso_kg FROM pesagem WHERE animal_id = ${animalId}
                         ORDER BY data DESC, id DESC LIMIT 1`;
  return p || null;
}

// Grava a pesagem. Se o mesmo formulário for enviado de novo (mesmo id_requisicao),
// nada é inserido e devolve-se { duplicada: true } – CA10.
async function registrar(dados) {
  const [nova] = await sql`
    INSERT INTO pesagem (animal_id, data, peso_kg, id_requisicao)
    VALUES (${dados.animal_id}, ${dados.data}, ${dados.peso_kg}, ${dados.id_requisicao})
    ON CONFLICT (id_requisicao) DO NOTHING
    RETURNING id`;
  if (nova) return { id: nova.id, duplicada: false };
  const [existente] = await sql`SELECT id, animal_id FROM pesagem WHERE id_requisicao = ${dados.id_requisicao}`;
  return { id: existente.id, animalId: existente.animal_id, duplicada: true };
}

function recentes(propriedadeId, limite = 5) {
  return sql`
    SELECT p.data, p.peso_kg, a.id AS animal_id, a.numero, a.nome
      FROM pesagem p JOIN animal a ON a.id = p.animal_id
     WHERE a.propriedade_id = ${propriedadeId}
     ORDER BY p.data DESC, p.id DESC
     LIMIT ${limite}`;
}

module.exports = { doAnimal, ultima, registrar, recentes };
