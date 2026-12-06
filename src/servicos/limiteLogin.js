// Limite de tentativas de login (RNF06): após 5 senhas erradas para o mesmo e-mail,
// a partir do mesmo endereço, novas tentativas ficam bloqueadas por 15 minutos.
// Guardado em memória: suficiente para um único servidor, como no MVP.
const MAX_FALHAS = 5;
const JANELA_MS = 15 * 60 * 1000;
const tentativas = new Map();

const chave = (ip, email) => `${ip}|${String(email).trim().toLowerCase()}`;

function bloqueado(ip, email, agora = Date.now()) {
  const t = tentativas.get(chave(ip, email));
  if (!t) return false;
  if (agora - t.inicio > JANELA_MS) { tentativas.delete(chave(ip, email)); return false; }
  return t.falhas >= MAX_FALHAS;
}

function registrarFalha(ip, email, agora = Date.now()) {
  const k = chave(ip, email);
  const t = tentativas.get(k);
  if (!t || agora - t.inicio > JANELA_MS) tentativas.set(k, { falhas: 1, inicio: agora });
  else t.falhas += 1;
}

function limpar(ip, email) { tentativas.delete(chave(ip, email)); }

module.exports = { bloqueado, registrarFalha, limpar, MAX_FALHAS };
