// Limite de tentativas de login (RNF06). Dentro de uma janela de 15 minutos, bloqueia:
// - um e-mail após 5 senhas erradas a partir do mesmo endereço (protege cada conta);
// - um endereço após 20 senhas erradas, somando todos os e-mails (impede testar a mesma
//   senha em muitas contas diferentes).
// Guardado em memória: suficiente para um único servidor, como no MVP. A tabela tem tamanho
// máximo, para que muitas tentativas com e-mails diferentes não esgotem a memória do servidor.
const MAX_FALHAS = 5;
const MAX_FALHAS_IP = 20;
const JANELA_MS = 15 * 60 * 1000;
const MAX_ENTRADAS = 10000;
const tentativas = new Map();

const chaveEmail = (ip, email) => `${ip}|${String(email).trim().toLowerCase()}`;
const chaveIp = (ip) => `ip|${ip}`;

function ativa(chave, agora) {
  const t = tentativas.get(chave);
  if (!t) return null;
  if (agora - t.inicio > JANELA_MS) { tentativas.delete(chave); return null; }
  return t;
}

function bloqueado(ip, email, agora = Date.now()) {
  const porEmail = ativa(chaveEmail(ip, email), agora);
  const porIp = ativa(chaveIp(ip), agora);
  return Boolean((porEmail && porEmail.falhas >= MAX_FALHAS) || (porIp && porIp.falhas >= MAX_FALHAS_IP));
}

function contar(chave, agora) {
  const t = ativa(chave, agora);
  if (t) t.falhas += 1;
  else tentativas.set(chave, { falhas: 1, inicio: agora });
}

// Remove as entradas vencidas; se ainda passar do limite, descarta as mais antigas.
function podar(agora) {
  if (tentativas.size <= MAX_ENTRADAS) return;
  for (const [chave, t] of tentativas) if (agora - t.inicio > JANELA_MS) tentativas.delete(chave);
  for (const chave of tentativas.keys()) {
    if (tentativas.size <= MAX_ENTRADAS) break;
    tentativas.delete(chave);
  }
}

function registrarFalha(ip, email, agora = Date.now()) {
  contar(chaveEmail(ip, email), agora);
  contar(chaveIp(ip), agora);
  podar(agora);
}

// Login correto: libera o e-mail. A contagem do endereço continua até a janela vencer
// (senão quem tem uma conta válida poderia zerá-la entre tentativas em outras contas).
function limpar(ip, email) { tentativas.delete(chaveEmail(ip, email)); }

const tamanho = () => tentativas.size;

module.exports = {
  bloqueado, registrarFalha, limpar, tamanho, MAX_FALHAS, MAX_FALHAS_IP, MAX_ENTRADAS, JANELA_MS,
};
