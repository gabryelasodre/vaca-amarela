// Responsividade e compatibilidade (card #19 – RNF01, RNF02, CA12).
// Abre as páginas principais em 360, 390, 768 e 1280 px e verifica, em cada uma:
//  - ausência de rolagem horizontal (o conteúdo cabe na largura da tela);
//  - altura mínima de 48 px em botões, campos e itens do menu (uso com o dedo, no curral);
//  - ausência de erros no console (inclusive bloqueios da política de segurança de conteúdo).
// Uso: node test/e2e/responsividade.e2e.js [chromium|firefox|webkit] [pasta-das-capturas]
const playwright = require('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const NAVEGADOR = process.argv[2] || 'chromium';
const CAPTURAS = process.argv[3] || null;
const LARGURAS = [360, 390, 768, 1280];
const PAGINAS = [
  ['Login', '/login', false],
  ['Início (painel)', '/', true],
  ['Animais (lista)', '/animais', true],
  ['Ficha do animal', '/animais/1', true],
  ['Cadastro de animal', '/animais/novo', true],
  ['Lotes', '/lotes', true],
  ['Registrar pesagem', '/pesagens/nova?animal=1', true],
  ['Manejos e alertas', '/manejos', true],
  ['Manejo no lote', '/manejos/novo?modo=lote&lote=1', true],
];

async function verificar(pagina) {
  return pagina.evaluate(() => {
    const doc = document.documentElement;
    const rolagem = doc.scrollWidth - window.innerWidth;
    const pequenos = [...document.querySelectorAll('.btn, button, .form-control, .form-select, .menu-inferior a')]
      .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; })
      .filter((e) => e.getBoundingClientRect().height < 47.5)
      .map((e) => `${e.tagName.toLowerCase()}${e.className ? '.' + String(e.className).split(' ')[0] : ''} (${Math.round(e.getBoundingClientRect().height)} px)`);
    return { rolagem, pequenos };
  });
}

(async () => {
  const navegador = await playwright[NAVEGADOR].launch({ env: { ...process.env, LANG: 'pt_BR.UTF-8' } });
  let falhas = 0; let verificacoes = 0;
  console.log(`Navegador: ${NAVEGADOR} ${navegador.version()}`);
  for (const largura of LARGURAS) {
    const contexto = await navegador.newContext({
      viewport: { width: largura, height: largura < 768 ? 800 : 900 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo',
      deviceScaleFactor: largura < 768 ? 2 : 1, hasTouch: largura < 768,
    });
    const pagina = await contexto.newPage();
    const erros = [];
    pagina.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
    pagina.on('pageerror', (e) => erros.push(e.message));
    let logado = false;
    for (const [nome, caminho, precisaLogin] of PAGINAS) {
      if (precisaLogin && !logado) {
        await pagina.goto(`${BASE}/login`);
        await pagina.fill('#email', 'teste@vacaamarela.dev');
        await pagina.fill('#senha', 'vaca123');
        await Promise.all([pagina.waitForURL(`${BASE}/`), pagina.click('button[type=submit]')]);
        logado = true;
      }
      erros.length = 0;
      await pagina.goto(BASE + caminho, { waitUntil: 'load' });
      const r = await verificar(pagina);
      const problemas = [];
      if (r.rolagem > 0) problemas.push(`rolagem horizontal de ${r.rolagem} px`);
      if (r.pequenos.length) problemas.push(`alvos menores que 48 px: ${r.pequenos.join(', ')}`);
      if (erros.length) problemas.push(`erros no console: ${erros.join(' | ')}`);
      verificacoes += 1;
      if (problemas.length) falhas += 1;
      console.log(`${problemas.length ? '✘' : '✔'} ${String(largura).padStart(4)} px  ${nome.padEnd(20)} ${problemas.join('; ') || 'sem rolagem horizontal, alvos ≥ 48 px, sem erros'}`);
      if (CAPTURAS && largura === 360) {
        await pagina.screenshot({ path: `${CAPTURAS}/${NAVEGADOR}-360-${caminho.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'inicio'}.png` });
      }
    }
    await contexto.close();
  }
  console.log(`\nResultado (${NAVEGADOR}): ${verificacoes - falhas} de ${verificacoes} páginas aprovadas`);
  await navegador.close();
  if (falhas) process.exitCode = 1;
})();
