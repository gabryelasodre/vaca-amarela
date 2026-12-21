const bcrypt = require('bcryptjs');
const usuarios = require('../models/usuarioModel');
const limite = require('../servicos/limiteLogin');

// Quando o e-mail não existe, a senha é comparada com este hash mesmo assim: a resposta leva
// o mesmo tempo nos dois casos e não revela quais e-mails estão cadastrados.
const HASH_FICTICIO = bcrypt.hashSync('nenhum-usuario-tem-esta-senha', 10);

function formulario(req, res) {
  if (req.session.usuario) return res.redirect('/');
  res.render('paginas/login', { titulo: 'Entrar', ativo: '', email: '', erro: null });
}

async function entrar(req, res, next) {
  try {
    const email = String(req.body.email || '').trim();
    const senha = String(req.body.senha || '');
    if (limite.bloqueado(req.ip, email)) {
      return res.status(429).render('paginas/login', {
        titulo: 'Entrar', ativo: '', email,
        erro: 'Muitas tentativas com senha incorreta. Aguarde 15 minutos e tente novamente.',
      });
    }
    const usuario = email && senha ? await usuarios.buscarPorEmail(email) : null;
    const confere = await bcrypt.compare(senha, usuario ? usuario.senha_hash : HASH_FICTICIO);
    const ok = Boolean(usuario) && confere;
    if (!ok) {
      limite.registrarFalha(req.ip, email);
      return res.status(401).render('paginas/login', {
        titulo: 'Entrar', ativo: '', email, erro: 'E-mail ou senha incorretos.',
      });
    }
    limite.limpar(req.ip, email);
    const destino = req.session.voltarPara || '/';
    // nova sessão a cada login (evita fixação de sessão)
    req.session.regenerate((erro) => {
      if (erro) return next(erro);
      req.session.usuario = {
        id: usuario.id, nome: usuario.nome, propriedadeId: usuario.propriedade_id, propriedade: usuario.propriedade,
      };
      req.session.save(() => res.redirect(destino));
    });
  } catch (erro) {
    next(erro);
  }
}

function sair(req, res, next) {
  req.session.destroy((erro) => {
    if (erro) return next(erro);
    res.clearCookie('vaca.sid');
    res.redirect('/login');
  });
}

module.exports = { formulario, entrar, sair };
