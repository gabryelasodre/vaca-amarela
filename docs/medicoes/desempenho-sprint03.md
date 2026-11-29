# Medição de desempenho – Sprint 03 (card #14 – RNF04 / CA13)

- **Data:** 29/11/2026
- **Ambiente:** aplicação e PostgreSQL 16 rodando localmente (a publicação em nuvem – card #9 – ainda não foi feita)
- **Navegador:** Chromium 158 (Playwright), tela de celular 390 × 844
- **Perfil de rede:** 4G simulado – latência 150 ms, download 1,6 Mbit/s, upload 750 kbit/s; processador 4x mais lento; cache desativado
- **Método:** 5 carregamentos de cada página com usuário autenticado; tempo até o evento `load`; critério: mediana ≤ 3 s
- **Script:** `test/e2e/desempenho.e2e.js`

```
Perfil: 4G simulado (150 ms, 1,6 Mbit/s ↓, 750 kbit/s ↑, CPU 4x), cache desativado, 5 medições por página
Página                     Medições (s)                         Mediana  KB transf.  Resultado
Início (painel)            1,49  1,50  1,50  1,49  1,50         1,50 s      242 KB    aprovado
Animais (lista)            1,52  1,53  1,52  1,50  1,53         1,52 s      243 KB    aprovado
Ficha do animal            1,52  1,50  1,52  1,50  1,52         1,52 s      241 KB    aprovado
Registrar pesagem          1,56  1,55  1,56  1,54  1,57         1,56 s      246 KB    aprovado
Registrar manejo (lote)    1,58  1,57  1,57  1,58  1,57         1,57 s      250 KB    aprovado

5 de 5 páginas com mediana ≤ 3 s
```

**Observação:** cerca de 230 KB de cada carregamento são do CSS do Bootstrap sem compressão.
Na publicação, a compressão gzip do Nginx deve reduzir esse volume; a medição deverá ser repetida
no servidor publicado (Sprint 04).
