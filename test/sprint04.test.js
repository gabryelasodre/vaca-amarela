// Testes de integração da Sprint 04: cenário quantitativo do manejo de lote (CA07 / card #11)
// e verificações de segurança e privacidade (RNF06).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { sql, prepararBanco, iniciarServidor, cliente } = require('./ajuda');
const { hojeISO } = require('../src/validacao/comum');

let servidor; let base;
const uuid = () => crypto.randomUUID();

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

// ---------------------------------------------------------------- CA07 / card #11
test('CA07 – manejo em um lote com 18 animais gera 18 registros individuais', async () => {
  const c = await logado();
  await c.post('/lotes', { nome: 'Lote 18 animais', descricao: 'Teste do cenário do card #11' });
  const [lote] = await sql`SELECT id FROM lote WHERE nome = 'Lote 18 animais'`;
  for (let i = 1; i <= 18; i += 1) {
    const r = await c.post('/animais', {
      numero: String(100 + i), sexo: 'F', categoria: 'novilha', lote_id: String(lote.id),
    });
    assert.equal(r.status, 302, `animal ${100 + i}`);
  }
  // O formulário lista os 18 animais do lote, todos marcados
  const form = await c.get(`/manejos/novo?modo=lote&lote=${lote.id}`);
  const marcados = [...form.html.matchAll(/name="animais" value="(\d+)" checked/g)].map((m) => m[1]);
  assert.equal(marcados.length, 18);

  const id = uuid();
  const r = await c.post('/manejos', [
    ['modo', 'lote'], ['lote_id', String(lote.id)], ['tipo', 'vacina'], ['produto', 'Vacina teste 18 animais'],
    ['data_aplicacao', hojeISO()], ['id_requisicao', id], ...marcados.map((a) => ['animais', a]),
  ]);
  assert.equal(r.local, '/manejos');
  const [{ total, distintos }] = await sql`
    SELECT COUNT(*)::int AS total, COUNT(DISTINCT m.animal_id)::int AS distintos
      FROM manejo m JOIN manejo_coletivo mc ON mc.id = m.manejo_coletivo_id
     WHERE mc.id_requisicao = ${id}`;
  assert.equal(total, 18);
  assert.equal(distintos, 18);
  // Reenvio do mesmo formulário não acrescenta registros
  await c.post('/manejos', [
    ['modo', 'lote'], ['lote_id', String(lote.id)], ['tipo', 'vacina'], ['produto', 'Vacina teste 18 animais'],
    ['data_aplicacao', hojeISO()], ['id_requisicao', id], ...marcados.map((a) => ['animais', a]),
  ]);
  const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM manejo WHERE produto = 'Vacina teste 18 animais'`;
  assert.equal(n, 18);
  // Cada um dos 18 animais tem o manejo no próprio histórico
  const semRegistro = await sql`
    SELECT a.numero FROM animal a WHERE a.lote_id = ${lote.id}
       AND NOT EXISTS (SELECT 1 FROM manejo m WHERE m.animal_id = a.id AND m.produto = 'Vacina teste 18 animais')`;
  assert.equal(semRegistro.length, 0);
});

// ---------------------------------------------------------------- RNF06 – segurança
test('Segurança – cabeçalhos HTTP de proteção em todas as respostas', async () => {
  for (const caminho of ['/login', '/saude', '/animais', '/css/app.css']) {
    const r = await fetch(base + caminho, { redirect: 'manual' });
    const h = r.headers;
    assert.match(h.get('content-security-policy'), /default-src 'self'; script-src 'self'/, caminho);
    assert.match(h.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.equal(h.get('x-content-type-options'), 'nosniff');
    assert.equal(h.get('x-frame-options'), 'DENY');
    assert.equal(h.get('referrer-policy'), 'same-origin');
    assert.equal(h.get('x-powered-by'), null, 'não revela a tecnologia do servidor');
  }
});

test('Segurança – cookie de sessão HttpOnly/SameSite e nova sessão a cada login', async () => {
  const antes = await fetch(`${base}/animais`, { redirect: 'manual' });  // cria sessão anônima (voltarPara)
  const cookieAntes = antes.headers.get('set-cookie');
  assert.match(cookieAntes, /vaca\.sid=/);
  assert.match(cookieAntes, /HttpOnly/i);
  assert.match(cookieAntes, /SameSite=Lax/i);
  const sidAntes = cookieAntes.split(';')[0];
  const login = await fetch(`${base}/login`, {
    method: 'POST', redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: sidAntes },
    body: new URLSearchParams({ email: 'teste@vacaamarela.dev', senha: 'vaca123' }),
  });
  const sidDepois = login.headers.get('set-cookie').split(';')[0];
  assert.notEqual(sidDepois, sidAntes, 'o identificador da sessão muda no login (evita fixação de sessão)');
  // A sessão anterior não dá acesso
  const velha = await fetch(`${base}/`, { redirect: 'manual', headers: { cookie: sidAntes } });
  assert.equal(velha.status, 302);
});

test('Segurança – senhas guardadas somente como hash bcrypt', async () => {
  const usuarios = await sql`SELECT senha_hash FROM usuario`;
  assert.ok(usuarios.length >= 2);
  for (const u of usuarios) {
    assert.match(u.senha_hash, /^\$2[aby]\$1[0-9]\$/);
    assert.notEqual(u.senha_hash, 'vaca123');
  }
});

test('Segurança – 5 senhas erradas bloqueiam novas tentativas por 15 minutos', async () => {
  const c = cliente(base);
  for (let i = 1; i <= 5; i += 1) {
    const r = await c.post('/login', { email: 'outra@vacaamarela.dev', senha: `errada${i}` });
    assert.equal(r.status, 401);
  }
  const bloqueada = await c.post('/login', { email: 'outra@vacaamarela.dev', senha: 'vaca123' });
  assert.equal(bloqueada.status, 429);
  assert.match(bloqueada.html, /Muitas tentativas/);
  // O bloqueio é por e-mail: o outro usuário continua entrando normalmente
  const outro = await cliente(base).entrar('teste@vacaamarela.dev');
  assert.equal(outro.status, 302);
});

test('Segurança – textos digitados são exibidos como texto (sem execução de código – XSS)', async () => {
  const c = await logado();
  const r = await c.post('/animais', {
    numero: '901', nome: '<script>alert(1)</script>', sexo: 'F', categoria: 'matriz', lote_id: '1',
  });
  assert.equal(r.status, 302);
  const ficha = await c.get(r.local);
  assert.ok(!ficha.html.includes('<script>alert(1)</script>'));
  assert.match(ficha.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
});

test('Segurança – entradas com comandos SQL são tratadas como texto (injeção de SQL)', async () => {
  const c = await logado();
  const busca = await c.get(`/animais?busca=${encodeURIComponent("' OR 1=1 --")}`);
  assert.equal(busca.status, 200);
  assert.match(busca.html, /Animais <small class="text-muted">\(0\)/);
  const login = await cliente(base).post('/login', { email: "' OR '1'='1", senha: "' OR '1'='1" });
  assert.equal(login.status, 401);
  const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM animal`;
  assert.ok(n > 0, 'tabela intacta');
});

// ---------------------------------------------------------------- RNF06 – privacidade
test('Privacidade – páginas com dados do rebanho não ficam guardadas em cache', async () => {
  const c = await logado();
  for (const caminho of ['/', '/animais', '/animais/1', '/manejos']) {
    const r = await c.get(caminho);
    assert.equal(r.status, 200, caminho);
    assert.match(r.cabecalhos.get('cache-control'), /no-store/, caminho);
  }
});

// ---------------------------------------------------------------- revisão – datas
test('Datas – "hoje" segue o horário de Brasília, mesmo com o servidor em UTC', () => {
  // 22h30 de 21/12 em Brasília já é 22/12 em UTC (Render e EC2 rodam em UTC)
  assert.equal(hojeISO(new Date('2026-12-21T22:30:00-03:00')), '2026-12-21');
  assert.equal(hojeISO(new Date('2026-12-21T23:59:59-03:00')), '2026-12-21');
  assert.equal(hojeISO(new Date('2026-12-22T00:00:00-03:00')), '2026-12-22');
  assert.equal(hojeISO(new Date('2026-12-22T02:00:00Z')), '2026-12-21');
});

test('Datas – data de nascimento que não existe (31/02) é recusada sem erro no servidor', async () => {
  const c = await logado();
  const r = await c.post('/animais', {
    numero: '902', sexo: 'F', categoria: 'matriz', data_nascimento: '2026-02-31',
  });
  assert.equal(r.status, 422);
  assert.match(r.html, /Data inválida/);
  const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM animal WHERE numero = '902'`;
  assert.equal(n, 0);
});

// ---------------------------------------------------------------- revisão – itens menores
const limite = require('../src/servicos/limiteLogin');

test('Segurança – 20 senhas erradas do mesmo endereço, em e-mails diferentes, bloqueiam o endereço', () => {
  const ip = '203.0.113.7'; const agora = Date.now();
  for (let i = 0; i < limite.MAX_FALHAS_IP; i += 1) limite.registrarFalha(ip, `conta${i}@exemplo.com`, agora);
  assert.equal(limite.bloqueado(ip, 'nunca-tentado@exemplo.com', agora), true);
  assert.equal(limite.bloqueado('203.0.113.8', 'conta0@exemplo.com', agora), false, 'outro endereço segue livre');
  // Um login correto libera o e-mail, mas não zera a contagem do endereço
  limite.limpar(ip, 'conta0@exemplo.com');
  assert.equal(limite.bloqueado(ip, 'conta0@exemplo.com', agora), true);
  // Depois de 15 minutos, tudo é liberado
  assert.equal(limite.bloqueado(ip, 'conta0@exemplo.com', agora + limite.JANELA_MS + 1), false);
});

test('Segurança – a tabela de tentativas de login tem tamanho máximo (não esgota a memória)', () => {
  const agora = Date.now();
  for (let i = 0; i < limite.MAX_ENTRADAS + 500; i += 1) {
    limite.registrarFalha(`198.51.${Math.floor(i / 250)}.${i % 250}`, `x${i}@exemplo.com`, agora);
  }
  assert.ok(limite.tamanho() <= limite.MAX_ENTRADAS, `tamanho: ${limite.tamanho()}`);
});

test('Segurança – formulário enviado a partir de outro site é recusado (CSRF)', async () => {
  const c = await logado();
  const externo = await c.post('/lotes', { nome: 'Lote forjado' }, { 'sec-fetch-site': 'cross-site' });
  assert.equal(externo.status, 403);
  assert.match(externo.html, /Envio recusado/);
  const vizinho = await c.post('/lotes', { nome: 'Lote forjado' }, { 'sec-fetch-site': 'same-site' });
  assert.equal(vizinho.status, 403);
  const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM lote WHERE nome = 'Lote forjado'`;
  assert.equal(n, 0);
  // O próprio sistema continua enviando normalmente
  const proprio = await c.post('/lotes', { nome: 'Lote legítimo' }, { 'sec-fetch-site': 'same-origin' });
  assert.equal(proprio.status, 302);
});

test('Robustez – falha do banco durante o tratamento de um erro mostra a página de erro (servidor não cai)', async () => {
  const lotes = require('../src/models/loteModel');
  const { criar, listar } = lotes;
  const original = console.error;
  lotes.criar = async () => { const e = new Error('duplicado'); e.code = '23505'; throw e; };
  lotes.listar = async () => { throw new Error('banco indisponível (simulado)'); };
  console.error = () => {};
  try {
    const c = await logado();
    const r = await c.post('/lotes', { nome: 'Qualquer' });
    assert.equal(r.status, 500);
    assert.match(r.html, /Algo deu errado/);
  } finally {
    Object.assign(lotes, { criar, listar });
    console.error = original;
  }
  assert.equal((await fetch(`${base}/saude`)).status, 200, 'servidor continua no ar');
});
