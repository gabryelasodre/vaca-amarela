// Cria a propriedade e o primeiro usuário no banco de produção (preparação da entrega – card #20).
// O sistema não tem cadastro público: o acesso é criado por este script, no servidor.
// Uso:
//   node scripts/criar-usuario.js --propriedade "Fazenda Barreiro" --municipio "Niquelândia/GO" \
//        --nome "Administrador" --email admin@exemplo.com
// A senha é pedida duas vezes no terminal, sem aparecer na tela (mínimo de 8 caracteres),
// e guardada somente como hash bcrypt.
require('dotenv').config();
const bcrypt = require('bcryptjs');
const sql = require('../src/config/db');

function argumento(nome) {
  const i = process.argv.indexOf(`--${nome}`);
  return i > 0 ? String(process.argv[i + 1] || '').trim() : '';
}

// Lê uma linha do terminal sem mostrar o que é digitado (a senha não fica visível na tela).
function lerOculto(pergunta) {
  return new Promise((ok, falha) => {
    const { stdin, stdout } = process;
    let valor = '';
    function encerrar() {
      stdin.removeListener('data', aoDigitar);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
    }
    function aoDigitar(teclas) {
      for (const c of teclas) {
        if (c === '\r' || c === '\n') { encerrar(); ok(valor); return; }
        if (c === '\u0003') { encerrar(); falha(new Error('Cancelado.')); return; }   // Ctrl+C
        if (c === '\u007f' || c === '\b') valor = valor.slice(0, -1);              // apagar
        else if (c >= ' ') valor += c;
      }
    }
    stdout.write(pergunta);
    stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    stdin.resume();
    stdin.on('data', aoDigitar);
  });
}

async function perguntarSenha() {
  if (process.env.SENHA_INICIAL) return process.env.SENHA_INICIAL;
  if (!process.stdin.isTTY) throw new Error('Execute o script em um terminal para digitar a senha.');
  const senha = await lerOculto('Senha do novo usuário: ');
  if (senha !== await lerOculto('Repita a senha: ')) throw new Error('As senhas digitadas não conferem.');
  return senha;
}

(async () => {
  try {
    const propriedade = argumento('propriedade'); const municipio = argumento('municipio');
    const nome = argumento('nome'); const email = argumento('email').toLowerCase();
    if (!propriedade || !nome || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      throw new Error('Informe --propriedade, --nome e um --email válido.');
    }
    const senha = await perguntarSenha();
    if (senha.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
    const hash = await bcrypt.hash(senha, 10);
    await sql.begin(async (tx) => {
      let [p] = await tx`SELECT id FROM propriedade WHERE nome = ${propriedade}`;
      if (!p) [p] = await tx`INSERT INTO propriedade (nome, municipio) VALUES (${propriedade}, ${municipio || null}) RETURNING id`;
      await tx`INSERT INTO usuario (propriedade_id, nome, email, senha_hash) VALUES (${p.id}, ${nome}, ${email}, ${hash})`;
      const [{ n }] = await tx`SELECT COUNT(*)::int AS n FROM lote WHERE propriedade_id = ${p.id}`;
      if (n === 0) await tx`INSERT INTO lote (propriedade_id, nome) VALUES (${p.id}, 'Geral')`;
    });
    console.log(`✔ Usuário ${email} criado na propriedade "${propriedade}".`);
  } catch (erro) {
    console.error('Falha:', erro.message);
    process.exitCode = 1;
  } finally {
    await sql.end();
  }
})();
