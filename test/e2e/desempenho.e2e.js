// Medição de desempenho das páginas principais em rede 4G simulada (card #14 – RNF04 / CA13).
// Perfil usado (mesmo do "Slow 4G" do Lighthouse): latência de 150 ms, download de 1,6 Mbit/s,
// upload de 750 kbit/s e processador 4x mais lento; cache desativado em todas as medições.
// Cada página é carregada 5 vezes; o critério é mediana ≤ 3 s até o evento "load".
//
// Uso: node test/e2e/desempenho.e2e.js   (aplicação rodando em http://localhost:3000)
const playwright = require('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const REPETICOES = 5;
const PAGINAS = [
  ['Início (painel)', '/'],
  ['Animais (lista)', '/animais'],
  ['Ficha do animal', '/animais/1'],
  ['Registrar pesagem', '/pesagens/nova?animal=1'],
  ['Registrar manejo (lote)', '/manejos/novo?modo=lote&lote=1'],
];

const mediana = (v) => { const o = [...v].sort((a, b) => a - b); return o[Math.floor(o.length / 2)]; };

(async () => {
  const navegador = await playwright.chromium.launch();
  const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR' });
  const pagina = await contexto.newPage();
  await pagina.goto(`${BASE}/login`);
  await pagina.fill('#email', 'teste@vacaamarela.dev');
  await pagina.fill('#senha', 'vaca123');
  await Promise.all([pagina.waitForURL(`${BASE}/`), pagina.click('button[type=submit]')]);

  const cdp = await contexto.newCDPSession(pagina);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8,
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  console.log(`Perfil: 4G simulado (150 ms, 1,6 Mbit/s ↓, 750 kbit/s ↑, CPU 4x), cache desativado, ${REPETICOES} medições por página`);
  console.log('Página'.padEnd(26), 'Medições (s)'.padEnd(36), 'Mediana', ' KB transf.', ' Resultado');
  let aprovadas = 0;
  for (const [nome, caminho] of PAGINAS) {
    const tempos = []; let kb = 0;
    for (let i = 0; i < REPETICOES; i += 1) {
      await pagina.goto(BASE + caminho, { waitUntil: 'load' });
      const nav = await pagina.evaluate(() => {
        const n = performance.getEntriesByType('navigation')[0];
        const recursos = performance.getEntriesByType('resource').reduce((s, r) => s + (r.transferSize || 0), 0);
        return { load: n.loadEventEnd, bytes: n.transferSize + recursos };
      });
      tempos.push(nav.load / 1000);
      kb = nav.bytes / 1024;
    }
    const m = mediana(tempos);
    const ok = m <= 3;
    if (ok) aprovadas += 1;
    console.log(nome.padEnd(26), tempos.map((t) => t.toFixed(2).replace('.', ',')).join('  ').padEnd(36),
      `${m.toFixed(2).replace('.', ',')} s`.padEnd(8), `${kb.toFixed(0).padStart(6)} KB`, ok ? '   aprovado' : '   REPROVADO');
  }
  console.log(`\n${aprovadas} de ${PAGINAS.length} páginas com mediana ≤ 3 s`);
  await navegador.close();
  if (aprovadas !== PAGINAS.length) process.exitCode = 1;
})();
