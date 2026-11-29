// Alertas de manejo (RF06 / CA08).
// "Atrasado": a data da próxima aplicação já passou. "Próximo": vence em até 7 dias (inclui hoje).
// O alerta some quando o mesmo produto é aplicado de novo no animal.
const PRAZO_DIAS = 7;

function situacao(dias) {
  return dias < 0 ? 'atrasado' : 'proximo';
}

function descreverPrazo(dias) {
  if (dias < 0) return `atrasado há ${-dias} dia${dias === -1 ? '' : 's'}`;
  if (dias === 0) return 'vence hoje';
  return `vence em ${dias} dia${dias === 1 ? '' : 's'}`;
}

// Agrupa as linhas por aplicação: um manejo de lote vira um único alerta com a lista de animais.
function agrupar(linhas) {
  const grupos = new Map();
  for (const l of linhas) {
    const chave = l.manejo_coletivo_id ? `c${l.manejo_coletivo_id}` : `m${l.id}`;
    if (!grupos.has(chave)) {
      grupos.set(chave, {
        chave, situacao: situacao(l.dias), dias: l.dias, prazo: descreverPrazo(l.dias),
        tipo: l.tipo, produto: l.produto, proxima: l.proxima_aplicacao,
        lote: l.lote_aplicacao, loteId: l.lote_aplicacao_id, animais: [],
      });
    }
    grupos.get(chave).animais.push({ id: l.animal_id, numero: l.numero, nome: l.nome });
  }
  const lista = [...grupos.values()];
  for (const g of lista) {
    const p = new URLSearchParams({ tipo: g.tipo, produto: g.produto });
    if (g.loteId) { p.set('modo', 'lote'); p.set('lote', g.loteId); } else { p.set('modo', 'animal'); p.set('animal', g.animais[0].id); }
    g.link = `/manejos/novo?${p}`;
  }
  return {
    lista,
    atrasados: lista.filter((g) => g.situacao === 'atrasado').length,
    proximos: lista.filter((g) => g.situacao === 'proximo').length,
  };
}

module.exports = { PRAZO_DIAS, situacao, descreverPrazo, agrupar };
