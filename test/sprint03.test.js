// Testes de integração da Sprint 03: pesagens e GMD (RF04), manejo por animal e por lote (RF05),
// alertas (RF06), painel (RF09), envio sem duplicidade (RNF03) e isolamento (RNF06).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { sql, prepararBanco, iniciarServidor, cliente } = require('./ajuda');
const { calcularGMD, historicoComGMD, formatarGMD } = require('../src/servicos/gmd');
const { hojeISO, somarDias } = require('../src/validacao/comum');

let servidor; let base;
const hoje = hojeISO();
const uuid = () => crypto.randomUUID();
const texto = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
// Somente o quadro de alertas da página /manejos (sem o aviso de confirmação e sem a lista de registros)
const quadroAlertas = (html) => { const t = texto(html); return t.slice(t.indexOf('Alertas de manejo'), t.indexOf('Últimos registros')); };

before(async () => {
  await prepararBanco();
  servidor = await iniciarServidor();
  base = `http://localhost:${servidor.address().port}`;
});

after(async () => {
  servidor.close();
  await sql.end();
});

async function logado(email = 'teste@vacaamarela.dev') {
  const c = cliente(base);
  await c.entrar(email);
  return c;
}

// ---------------------------------------------------------------- CA05 / RF04
test('CA05 – cálculo do GMD conferido manualmente em 3 casos', () => {
  // (441,5 − 420) ÷ 30 dias = 0,7167 kg/dia
  assert.equal(formatarGMD(calcularGMD({ data: '2026-09-01', peso_kg: 420 }, { data: '2026-10-01', peso_kg: 441.5 })), '0,72');
  // (310 − 250) ÷ 61 dias = 0,9836 kg/dia (período que atravessa a virada do mês)
  assert.equal(formatarGMD(calcularGMD({ data: '2026-08-31', peso_kg: 250 }, { data: '2026-10-31', peso_kg: 310 })), '0,98');
  // perda de peso: (291 − 300) ÷ 15 dias = −0,6 kg/dia
  assert.equal(formatarGMD(calcularGMD({ data: '2026-11-01', peso_kg: 300 }, { data: '2026-11-16', peso_kg: 291 })), '-0,60');
  // mesma data: GMD não se aplica
  assert.equal(calcularGMD({ data: '2026-11-01', peso_kg: 300 }, { data: '2026-11-01', peso_kg: 305 }), null);

  const h = historicoComGMD([
    { data: '2026-09-01', peso_kg: '420.0' }, { data: '2026-10-01', peso_kg: '441.5' }, { data: '2026-10-31', peso_kg: '458.0' },
  ]);
  assert.equal(h.linhas[0].gmd, null);
  assert.equal(h.resumo.dias, 60);
  assert.equal(formatarGMD(h.resumo.gmd), '0,63');       // (458 − 420) ÷ 60 = 0,6333
});

test('CA05 – pesagem registrada aparece na ficha com o GMD desde a anterior', async () => {
  const c = await logado();
  const anterior = (await sql`SELECT data, peso_kg FROM pesagem WHERE animal_id = 3 ORDER BY data DESC LIMIT 1`)[0];
  const r = await c.post('/pesagens', { animal_id: '3', data: hoje, peso_kg: '300,5', id_requisicao: uuid() });
  assert.equal(r.status, 302);
  assert.equal(r.local, '/animais/3');
  const ficha = await c.get('/animais/3');
  const esperado = formatarGMD(calcularGMD(anterior, { data: hoje, peso_kg: 300.5 }));
  assert.match(texto(ficha.html), new RegExp(`Pesagem salva: 300,5 kg\\. GMD desde a pesagem anterior: ${esperado} kg/dia`));
  assert.match(texto(ficha.html), /300,5 kg/);
});

test('CA05 – peso e data inválidos são recusados e o valor digitado é mantido', async () => {
  const c = await logado();
  for (const peso of ['0', '2000', 'abc', '350,55', '']) {
    const r = await c.post('/pesagens', { animal_id: '1', data: hoje, peso_kg: peso, id_requisicao: uuid() });
    assert.equal(r.status, 422, `peso ${peso}`);
    assert.match(r.html, /id="erro-peso_kg"/);
  }
  const futura = await c.post('/pesagens', { animal_id: '1', data: somarDias(hoje, 1), peso_kg: '400', id_requisicao: uuid() });
  assert.equal(futura.status, 422);
  assert.match(futura.html, /não pode ser futura/);
  assert.match(futura.html, /value="400"/);
});

// ---------------------------------------------------------------- CA06 / CA07 / RF05
test('CA06 – manejo individual aparece no histórico sanitário com tipo, produto e datas', async () => {
  const c = await logado();
  const proxima = somarDias(hoje, 60);
  const r = await c.post('/manejos', {
    modo: 'animal', animal_id: '4', tipo: 'medicamento', produto: 'Antibiótico teste CA06', data_aplicacao: hoje,
    proxima_aplicacao: proxima, id_requisicao: uuid(),
  });
  assert.equal(r.local, '/animais/4');
  const ficha = texto((await c.get('/animais/4')).html);
  const br = (iso) => iso.split('-').reverse().join('/');
  assert.match(ficha, new RegExp(`Antibiótico teste CA06 Medicamento Aplicação individual ${br(hoje)} próxima ${br(proxima)}`));
});

test('CA07 – manejo no lote gera um registro para cada animal marcado', async () => {
  const c = await logado();
  const form = await c.get('/manejos/novo?modo=lote&lote=1');
  const marcados = [...form.html.matchAll(/name="animais" value="(\d+)" checked/g)].map((m) => m[1]);
  assert.deepEqual(marcados.sort(), ['1', '2', '4']);       // animais ativos do lote Matrizes

  const id = uuid();
  const r = await c.post('/manejos', [
    ['modo', 'lote'], ['lote_id', '1'], ['tipo', 'vermifugo'], ['produto', 'Vermífugo teste CA07L'],
    ['data_aplicacao', hoje], ['id_requisicao', id], ['animais', '1'], ['animais', '4'],   // nº 02 desmarcado
  ]);
  assert.equal(r.local, '/manejos');
  const linhas = await sql`
    SELECT m.animal_id FROM manejo m JOIN manejo_coletivo mc ON mc.id = m.manejo_coletivo_id
     WHERE mc.id_requisicao = ${id} ORDER BY m.animal_id`;
  assert.deepEqual(linhas.map((l) => l.animal_id), [1, 4]);
  assert.match(texto((await c.get('/manejos')).html), /Manejo salvo: Vermífugo teste CA07L em 2 animais/);
});

test('CA07 – após trocar de lote, o histórico sanitário do animal continua completo', async () => {
  const c = await logado();
  await c.post('/manejos', [
    ['modo', 'lote'], ['lote_id', '1'], ['tipo', 'vacina'], ['produto', 'Vacina teste CA07'],
    ['data_aplicacao', hoje], ['id_requisicao', uuid()], ['animais', '2'],
  ]);
  // Transfere o nº 02 (Pintada) de Matrizes para Recria
  const editar = await c.post('/animais/2', { numero: '02', nome: 'Pintada', sexo: 'F', categoria: 'matriz', lote_id: '3' });
  assert.equal(editar.status, 302);
  const ficha = texto((await c.get('/animais/2')).html);
  assert.match(ficha, /Vacina teste CA07 Vacina Aplicado no lote Matrizes/);
  assert.match(ficha, /Matrizes → Recria/);
  // O manejo do lote não aparece para um animal que entrou no lote depois
  const fichaNovilha = texto((await c.get('/animais/3')).html);
  assert.doesNotMatch(fichaNovilha, /Vacina teste CA07/);
});

test('CA07 / CA14 – manejo no lote não aceita animal de fora do lote nem de outra propriedade', async () => {
  const c = await logado();
  for (const animal of ['3', '6']) {          // 3 = Recria; 6 = outra propriedade
    const r = await c.post('/manejos', [
      ['modo', 'lote'], ['lote_id', '1'], ['tipo', 'vacina'], ['produto', 'X'],
      ['data_aplicacao', hoje], ['id_requisicao', uuid()], ['animais', '1'], ['animais', animal],
    ]);
    assert.equal(r.status, 422, `animal ${animal}`);
    assert.match(r.html, /Há animais marcados que não estão neste lote/);
  }
  const semMarcar = await c.post('/manejos', [
    ['modo', 'lote'], ['lote_id', '1'], ['tipo', 'vacina'], ['produto', 'X'], ['data_aplicacao', hoje], ['id_requisicao', uuid()],
  ]);
  assert.match(semMarcar.html, /Marque pelo menos um animal do lote/);
});

// ---------------------------------------------------------------- CA08 / RF06
test('CA08 – alertas "Próximo" (até 7 dias) e "Atrasado"; somem após nova aplicação', async () => {
  const c = await logado();
  const individual = (produto, proxima) => c.post('/manejos', {
    modo: 'animal', animal_id: '5', tipo: 'medicamento', produto, data_aplicacao: somarDias(hoje, -20),
    proxima_aplicacao: proxima, id_requisicao: uuid(),
  });
  await individual('Produto em 3 dias', somarDias(hoje, 3));
  await individual('Produto vencido', somarDias(hoje, -2));
  await individual('Produto em 30 dias', somarDias(hoje, 30));

  let painel = quadroAlertas((await c.get('/manejos')).html);
  assert.match(painel, /Próximo Produto em 3 dias Medicamento Nº 05 · \S+ \(vence em 3 dias\)/);
  assert.match(painel, /Atrasado Produto vencido Medicamento Nº 05 · \S+ \(atrasado há 2 dias\)/);
  assert.doesNotMatch(painel, /Produto em 30 dias/);

  // Aplicação registrada hoje: o alerta "Atrasado" deixa de aparecer
  await c.post('/manejos', {
    modo: 'animal', animal_id: '5', tipo: 'medicamento', produto: 'produto VENCIDO', data_aplicacao: hoje, id_requisicao: uuid(),
  });
  painel = quadroAlertas((await c.get('/manejos')).html);
  assert.doesNotMatch(painel, /Produto vencido/i);
  assert.match(painel, /Produto em 3 dias/);
});

test('CA08 – manejo de lote vira um único alerta com o número de animais', async () => {
  const c = await logado();
  await c.post('/manejos', [
    ['modo', 'lote'], ['lote_id', '1'], ['tipo', 'vacina'], ['produto', 'Reforço teste'],
    ['data_aplicacao', somarDias(hoje, -30)], ['proxima_aplicacao', somarDias(hoje, 6)], ['id_requisicao', uuid()],
    ['animais', '1'], ['animais', '4'],
  ]);
  const inicio = texto((await c.get('/')).html);
  assert.match(inicio, /Próximo Reforço teste Vacina Lote Matrizes · 2 animais/);
});

// ---------------------------------------------------------------- CA09 / RF09
test('CA09 – totais do painel conferem com a lista de animais', async () => {
  const c = await logado();
  const html = (await c.get('/')).html;
  const total = Number(html.match(/class="numero-grande">(\d+)</)[1]);
  const lista = await c.get('/animais');
  const naLista = Number(lista.html.match(/Animais <small class="text-muted">\((\d+)\)/)[1]);
  assert.equal(total, naLista);

  const secao = (id) => html.slice(html.indexOf(`id="${id}"`), html.indexOf('</section>', html.indexOf(`id="${id}"`)));
  const soma = (trecho) => [...trecho.matchAll(/<strong>(\d+)<\/strong>/g)].reduce((s, m) => s + Number(m[1]), 0);
  assert.equal(soma(secao('t-categorias')), total);
  assert.equal(soma(secao('t-lotes')), total);
  assert.match(texto(html), /Últimas pesagens/);
});

// ---------------------------------------------------------------- CA10 / RNF03
test('CA10 – reenviar a mesma pesagem (mesmo id_requisicao) não duplica', async () => {
  const c = await logado();
  const id = uuid();
  const dados = { animal_id: '1', data: hoje, peso_kg: '470', id_requisicao: id };
  await c.post('/pesagens', dados);
  const reenvio = await c.post('/pesagens', dados);
  assert.equal(reenvio.local, '/animais/1');
  assert.match(texto((await c.get('/animais/1')).html), /já tinha sido salva/);
  assert.equal(Number((await sql`SELECT COUNT(*) FROM pesagem WHERE id_requisicao = ${id}`)[0].count), 1);
});

test('CA10 – reenviar o mesmo manejo de lote não duplica e o envio seguro recebe JSON', async () => {
  const c = await logado();
  const id = uuid();
  const corpo = [['modo', 'lote'], ['lote_id', '2'], ['tipo', 'vacina'], ['produto', 'Teste CA10'],
    ['data_aplicacao', hoje], ['id_requisicao', id], ['animais', '5']];
  const primeiro = await c.post('/manejos', corpo, { 'X-Envio-Seguro': '1' });
  assert.equal(primeiro.status, 200);
  assert.deepEqual(JSON.parse(primeiro.html), { ok: true, destino: '/manejos' });
  await c.post('/manejos', corpo, { 'X-Envio-Seguro': '1' });
  const [{ coletivos }] = await sql`SELECT COUNT(*)::int AS coletivos FROM manejo_coletivo WHERE id_requisicao = ${id}`;
  const [{ individuais }] = await sql`
    SELECT COUNT(*)::int AS individuais FROM manejo m JOIN manejo_coletivo mc ON mc.id = m.manejo_coletivo_id
     WHERE mc.id_requisicao = ${id}`;
  assert.equal(coletivos, 1);
  assert.equal(individuais, 1);
});

// ---------------------------------------------------------------- CA14 / RNF06
test('CA14 – outra propriedade não registra pesagem/manejo nos animais e lotes da propriedade de teste', async () => {
  const c = await logado('outra@vacaamarela.dev');
  const pesagem = await c.post('/pesagens', { animal_id: '1', data: hoje, peso_kg: '400', id_requisicao: uuid() });
  assert.equal(pesagem.status, 422);
  const manejoAnimal = await c.post('/manejos', {
    modo: 'animal', animal_id: '1', tipo: 'vacina', produto: 'X', data_aplicacao: hoje, id_requisicao: uuid(),
  });
  assert.equal(manejoAnimal.status, 422);
  const manejoLote = await c.post('/manejos', [
    ['modo', 'lote'], ['lote_id', '1'], ['tipo', 'vacina'], ['produto', 'X'], ['data_aplicacao', hoje],
    ['id_requisicao', uuid()], ['animais', '1'],
  ]);
  assert.equal(manejoLote.status, 422);
  assert.match(manejoLote.html, /Lote inválido/);
  // Alertas e painel da outra propriedade não mostram dados da propriedade de teste
  const painel = texto((await c.get('/')).html);
  assert.match(painel, /0 atrasados 0 próximos/);
  assert.doesNotMatch(painel, /Estrela|Matrizes/);
});

// ---------------------------------------------------------------- correção encontrada no teste com o Firefox
test('CA01 – após o login volta à página pedida, ignorando pedidos de arquivos (ex.: ícone do site)', async () => {
  const c = cliente(base);
  await c.get('/animais/1');                 // página pedida antes do login
  await c.get('/icone-inexistente.png');     // pedido automático de arquivo feito pelo navegador
  const r = await c.entrar('teste@vacaamarela.dev');
  assert.equal(r.local, '/animais/1');
});
