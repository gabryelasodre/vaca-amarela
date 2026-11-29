-- Dados FICTÍCIOS para desenvolvimento e testes. Não representam o rebanho real.
TRUNCATE sessao, saida, evento_reprodutivo, manejo, manejo_coletivo, pesagem,
         movimentacao_lote, animal, lote, usuario, propriedade RESTART IDENTITY CASCADE;

INSERT INTO propriedade (nome, municipio) VALUES
  ('Propriedade de Teste', 'Niquelândia/GO'),
  ('Outra Propriedade (teste de isolamento)', 'Goiânia/GO');

-- Usuários fictícios. Senha de ambos: vaca123 (apenas desenvolvimento; hash bcrypt, custo 10)
INSERT INTO usuario (propriedade_id, nome, email, senha_hash) VALUES
  (1, 'Usuário de Teste', 'teste@vacaamarela.dev', '$2a$10$amu3doBIlvr3/IArgf1vh.spVSf8HxjW1en5Ag8EPCybm0Ke6y3JS'),
  (2, 'Usuário da Outra Propriedade', 'outra@vacaamarela.dev', '$2a$10$amu3doBIlvr3/IArgf1vh.spVSf8HxjW1en5Ag8EPCybm0Ke6y3JS');

INSERT INTO lote (propriedade_id, nome, descricao) VALUES
  (1, 'Matrizes', 'Vacas em produção – pasto da represa'),
  (1, 'Bezerros', 'Bezerros e bezerras ao pé'),
  (1, 'Recria', 'Novilhas e garrotes'),
  (2, 'Geral', 'Lote da outra propriedade');

INSERT INTO animal (propriedade_id, numero, brinco, nome, sinais, sexo, raca,
                    data_nascimento, nascimento_estimado, categoria, lote_id) VALUES
  (1, '01', NULL, 'Estrela', 'Malhada, mancha branca na testa', 'F', 'Girolando', '2019-08-10', true, 'matriz', 1),
  (1, '02', NULL, 'Pintada', 'Vermelha, chifre curto', 'F', 'Nelore x Gir', '2020-02-01', true, 'matriz', 1),
  (1, '03', NULL, NULL, 'Branca, orelha cortada', 'F', 'Nelore', '2023-09-15', false, 'novilha', 3),
  (1, '04', NULL, 'Tufão', 'Preto, cupim alto', 'M', 'Nelore', '2018-05-20', true, 'touro', 1);

INSERT INTO animal (propriedade_id, numero, nome, sinais, sexo, raca,
                    data_nascimento, categoria, lote_id, mae_id) VALUES
  (1, '05', NULL, 'Malhado, filho da Estrela', 'M', 'Girolando', '2026-06-02', 'bezerro', 2, 1);

INSERT INTO animal (propriedade_id, numero, nome, sexo, categoria, lote_id) VALUES
  (2, '01', 'Animal de outra propriedade', 'F', 'matriz', 4);

INSERT INTO movimentacao_lote (animal_id, lote_origem_id, lote_destino_id, data)
SELECT id, NULL, lote_id, criado_em::date FROM animal;

-- Sprint 03 – pesagens e manejos fictícios, com datas relativas ao dia em que o script é executado
-- (assim o painel sempre mostra um alerta "Próximo" e um "Atrasado" para demonstração).
INSERT INTO pesagem (animal_id, data, peso_kg, id_requisicao) VALUES
  (1, CURRENT_DATE - 90, 420.0, gen_random_uuid()),
  (1, CURRENT_DATE - 60, 441.5, gen_random_uuid()),
  (1, CURRENT_DATE - 30, 458.0, gen_random_uuid()),
  (3, CURRENT_DATE - 60, 250.0, gen_random_uuid()),
  (3, CURRENT_DATE - 30, 276.5, gen_random_uuid()),
  (5, CURRENT_DATE - 60, 62.0, gen_random_uuid()),
  (5, CURRENT_DATE - 30, 86.0, gen_random_uuid());

INSERT INTO manejo_coletivo (lote_id, tipo, produto, data_aplicacao, proxima_aplicacao, id_requisicao) VALUES
  (1, 'vacina', 'Vacina contra clostridioses', CURRENT_DATE - 175, CURRENT_DATE + 5, gen_random_uuid()),
  (2, 'vermifugo', 'Vermífugo oral', CURRENT_DATE - 10, CURRENT_DATE + 80, gen_random_uuid());

INSERT INTO manejo (animal_id, manejo_coletivo_id, tipo, produto, data_aplicacao, proxima_aplicacao)
SELECT a.id, mc.id, mc.tipo, mc.produto, mc.data_aplicacao, mc.proxima_aplicacao
  FROM manejo_coletivo mc JOIN animal a ON a.lote_id = mc.lote_id AND a.situacao = 'ativo';

INSERT INTO manejo (animal_id, tipo, produto, data_aplicacao, proxima_aplicacao, observacoes, id_requisicao) VALUES
  (3, 'vermifugo', 'Ivermectina 1%', CURRENT_DATE - 95, CURRENT_DATE - 5, 'Aplicação individual (dado fictício)', gen_random_uuid());
