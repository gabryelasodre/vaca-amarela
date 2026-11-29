// Resposta de sucesso dos formulários: redireciona (navegação normal) ou devolve JSON
// quando o envio foi feito pelo script de envio seguro (public/js/envio-seguro.js).
function sucesso(req, res, destino) {
  if (req.get('X-Envio-Seguro') === '1') return res.json({ ok: true, destino });
  return res.redirect(destino);
}

module.exports = { sucesso };
