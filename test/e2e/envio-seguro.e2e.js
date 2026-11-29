// Teste de ponta a ponta do envio seguro (card #13 – CA10), executado em navegador real.
// Simula: (1) envio sem conexão, (2) recarga da página com rascunho e
// (3) resposta perdida (o servidor grava, mas a confirmação não chega) seguida de reenvio.
//
// Pré-requisitos: aplicação rodando (npm run dev) com o banco preparado (npm run db:setup)
// e o Playwright instalado (npm i -D playwright && npx playwright install chromium).
// Uso: node test/e2e/envio-seguro.e2e.js [chromium|firefox|webkit] [pasta-das-capturas]
require('dotenv').config();
const assert = require('node:assert/strict');
const playwright = require('playwright');
const postgres = require('postgres');

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const NAVEGADOR = process.argv[2] || 'chromium';
const CAPTURAS = process.argv[3] || null;

(async () => {
  const sql = postgres(process.env.DATABASE_URL, { onnotice: () => {} });
  const navegador = await playwright[NAVEGADOR].launch({ env: { ...process.env, LANG: 'pt_BR.UTF-8' } });
  const contexto = await navegador.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo',
  });
  const pagina = await contexto.newPage();
  const foto = async (nome) => {
    if (CAPTURAS) await pagina.screenshot({ path: `${CAPTURAS}/${NAVEGADOR}-${nome}.png`, fullPage: true });
  };
  const contar = async (id) => Number((await sql`SELECT COUNT(*) FROM pesagem WHERE id_requisicao = ${id}`)[0].count);

  try {
    await pagina.goto(`${BASE}/login`);
    await pagina.fill('#email', 'teste@vacaamarela.dev');
    await pagina.fill('#senha', 'vaca123');
    await Promise.all([pagina.waitForURL(`${BASE}/`), pagina.click('button[type=submit]')]);

    // 1) Sem conexão: nada é enviado e os campos continuam preenchidos
    await pagina.goto(`${BASE}/pesagens/nova?animal=1`);
    await pagina.evaluate(() => localStorage.clear());
    await pagina.reload();
    const idReq = await pagina.inputValue('input[name=id_requisicao]');
    await pagina.fill('#peso_kg', '471,5');
    await contexto.setOffline(true);
    await pagina.click('text=Salvar pesagem');
    await pagina.waitForSelector('.aviso-offline');
    assert.equal(await pagina.inputValue('#peso_kg'), '471,5');
    assert.equal(await contar(idReq), 0);
    await foto('1-sem-conexao');
    console.log('✔ sem conexão: aviso exibido, campo mantido, nenhum registro gravado');

    // 2) Conexão volta e a página é recarregada: o rascunho é recuperado com o mesmo id_requisicao
    await contexto.setOffline(false);
    await pagina.reload();
    await pagina.waitForSelector('.aviso-rascunho');
    assert.equal(await pagina.inputValue('#peso_kg'), '471,5');
    assert.equal(await pagina.inputValue('input[name=id_requisicao]'), idReq);
    await foto('2-rascunho-recuperado');
    console.log('✔ recarga: rascunho recuperado com o mesmo id_requisicao');

    // 3) Resposta perdida: o servidor grava, mas a rede cai antes da confirmação
    await pagina.route('**/pesagens', async (rota) => {
      if (rota.request().method() !== 'POST') return rota.continue();
      await rota.fetch();               // a requisição chega ao servidor e é gravada
      await rota.abort('failed');       // ... mas a resposta não chega ao navegador
    }, { times: 1 });
    await pagina.click('text=Salvar pesagem');
    await pagina.waitForSelector('.aviso-falha');
    assert.equal(await contar(idReq), 1);
    assert.equal(await pagina.inputValue('#peso_kg'), '471,5');
    await foto('3-resposta-perdida');
    console.log('✔ resposta perdida: aviso exibido, dados mantidos, 1 registro no banco');

    // Reenvio: o servidor reconhece o id_requisicao e não duplica
    await Promise.all([pagina.waitForURL(`${BASE}/animais/1`), pagina.click('text=Salvar pesagem')]);
    assert.match(await pagina.textContent('.aviso-sucesso'), /já tinha sido salva/);
    assert.equal(await contar(idReq), 1);
    assert.equal(await pagina.evaluate(() => localStorage.getItem('vaca-rascunho:pesagem')), null);
    await foto('4-reenvio-sem-duplicidade');
    console.log('✔ reenvio: nenhum registro duplicado (id_requisicao ' + idReq + ') e rascunho apagado');
    console.log(`\nResultado (${NAVEGADOR}): 4 de 4 verificações aprovadas`);
  } catch (erro) {
    console.error('✘ falhou:', erro.message);
    process.exitCode = 1;
  } finally {
    await navegador.close();
    await sql.end();
  }
})();
