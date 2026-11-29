// Ganho médio diário (GMD) – RF04 / CA05.
// GMD = (peso final − peso inicial) ÷ número de dias entre as duas pesagens.
const { diasEntre } = require('../validacao/comum');

function calcularGMD(inicial, final) {
  const dias = diasEntre(inicial.data, final.data);
  if (dias <= 0) return null;                       // mesma data: GMD não se aplica
  return (Number(final.peso_kg) - Number(inicial.peso_kg)) / dias;
}

// Recebe as pesagens em ordem cronológica e devolve cada uma com o GMD
// em relação à pesagem anterior, além do resumo do período completo.
function historicoComGMD(pesagens) {
  const linhas = pesagens.map((p, i) => ({
    ...p,
    peso_kg: Number(p.peso_kg),
    dias: i === 0 ? null : diasEntre(pesagens[i - 1].data, p.data),
    gmd: i === 0 ? null : calcularGMD(pesagens[i - 1], p),
  }));
  let resumo = null;
  if (linhas.length >= 2) {
    const primeira = linhas[0]; const ultima = linhas[linhas.length - 1];
    resumo = {
      ganho: ultima.peso_kg - primeira.peso_kg,
      dias: diasEntre(primeira.data, ultima.data),
      gmd: calcularGMD(primeira, ultima),
    };
  }
  return { linhas, resumo };
}

// 0.8571 -> "0,86"; null -> "—"
function formatarGMD(valor) {
  if (valor === null || valor === undefined) return '—';
  return valor.toFixed(2).replace('.', ',').replace(/^-0,00$/, '0,00');
}

module.exports = { calcularGMD, historicoComGMD, formatarGMD };
