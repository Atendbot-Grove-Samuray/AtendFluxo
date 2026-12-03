// Estoque Universal Multi-Negócio (Conversão Embalagem -> Unidade Base + Zerar)
window.SamuraEstoque = (() => {
  const EMBALAGENS = /^(caixas?|cxs?|fardos?|pacotes?|pcts?|engradados?|combos?|packs?|duzias?)$/i;

  function limparTexto(str) {
    return String(str || "")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function singularizar(palavra) {
    const p = limparTexto(palavra);
    if (p.length <= 3) return p;
    if (p.endsWith("oes")) return p.slice(0, -3) + "ao";
    if (p.endsWith("aes")) return p.slice(0, -3) + "ao";
    if (p.endsWith("is") && !p.endsWith("ais")) return p.slice(0, -2) + "l";
    if (p.endsWith("s") && !p.endsWith("ss")) return p.slice(0, -1);
    return p;
  }

  function gerarChave(nome) {
    return limparTexto(nome).split(" ").map(singularizar).join(" ").trim();
  }

  function ehEmbalagem(termoUnidade, produto = null) {
    if (!termoUnidade) return false;
    const u = limparTexto(termoUnidade);
    if (EMBALAGENS.test(u)) return true;
    if (produto && produto.embalagem && singularizar(u) === singularizar(produto.embalagem)) return true;
    return false;
  }

  function normalizarItem(key, raw) {
    const k = gerarChave(raw.key || raw.nome || key);
    return {
      key: k,
      nome: raw.nome || k,
      unidade: raw.unidade || "un",
      embalagem: raw.embalagem || "caixa",
      fatorCaixa: Math.max(1, parseInt(raw.fatorCaixa || 1, 10)),
      precoUnit: Number(raw.precoUnit || 0),
      qtdUnidades: Math.max(0, Number(raw.qtdUnidades !== undefined ? raw.qtdUnidades : (raw.qtd || 0))),
      minimo: Math.max(0, parseInt(raw.minimo !== undefined ? raw.minimo : 5, 10))
    };
  }

  function migrarSePreciso(state) {
    const novo = {};
    for (const [k, v] of Object.entries(state.estoque || {})) {
      const item = normalizarItem(k, v);
      if (item.key) novo[item.key] = item;
    }
    state.estoque = novo;
    return state;
  }

  function buscar(state, termo) {
    migrarSePreciso(state);
    const chave = gerarChave(termo);
    if (!chave) return null;
    if (state.estoque[chave]) return state.estoque[chave];
    const todos = Object.values(state.estoque);
    return todos.find(p => p.key.includes(chave) || chave.includes(p.key)) || null;
  }

  function cadastrar(state, { nome, unidade = "un", embalagem = "caixa", fatorCaixa = 1, precoUnit = 0, qtd = 0, tipoQtd = "embalagem", minimo = 5, somar = false }) {
    migrarSePreciso(state);
    const key = gerarChave(nome);
    if (!key) return null;

    const fator = Math.max(1, parseInt(fatorCaixa || 1, 10));
    const unidadesEntrada = (tipoQtd === "embalagem" ? Number(qtd || 0) * fator : Number(qtd || 0));
    const existente = state.estoque[key];

    if (existente) {
      existente.nome = nome.trim();
      existente.unidade = (unidade || "un").trim();
      existente.embalagem = (embalagem || "caixa").trim();
      existente.fatorCaixa = fator;
      existente.precoUnit = Number(precoUnit || 0);
      existente.minimo = Math.max(0, parseInt(minimo || 0, 10));
      existente.qtdUnidades = somar
        ? Math.max(0, existente.qtdUnidades + unidadesEntrada)
        : Math.max(0, unidadesEntrada);
      return existente;
    }

    const item = {
      key,
      nome: nome.trim(),
      unidade: (unidade || "un").trim(),
      embalagem: (embalagem || "caixa").trim(),
      fatorCaixa: fator,
      precoUnit: Number(precoUnit || 0),
      qtdUnidades: Math.max(0, unidadesEntrada),
      minimo: Math.max(0, parseInt(minimo || 0, 10))
    };
    state.estoque[key] = item;
    return item;
  }

  function movimentar(state, termo, qtd, termoUnidade = "") {
    migrarSePreciso(state);
    let prod = buscar(state, termo);
    const key = prod ? prod.key : gerarChave(termo);
    if (!key) return null;

    if (!prod) {
      prod = {
        key,
        nome: termo.trim(),
        unidade: ehEmbalagem(termoUnidade) ? "un" : (termoUnidade || "un"),
        embalagem: ehEmbalagem(termoUnidade) ? termoUnidade : "caixa",
        fatorCaixa: 1,
        precoUnit: 0,
        qtdUnidades: 0,
        minimo: 5
      };
      state.estoque[key] = prod;
    }

    const usouCaixa = ehEmbalagem(termoUnidade, prod);
    const deltaUnidades = usouCaixa ? (qtd * prod.fatorCaixa) : qtd;
    prod.qtdUnidades = Math.max(0, prod.qtdUnidades + deltaUnidades);

    return { prod, deltaUnidades, usouCaixa };
  }

  function zerarQuantidades(state) {
    migrarSePreciso(state);
    for (const p of Object.values(state.estoque)) {
      p.qtdUnidades = 0;
    }
    return state;
  }

  function apagarTudo(state) {
    state.estoque = {};
    return state;
  }

  function remover(state, key) {
    migrarSePreciso(state);
    delete state.estoque[key];
    return state;
  }

  function listar(state) {
    migrarSePreciso(state);
    return Object.values(state.estoque).sort((a, b) => a.nome.localeCompare(b.nome));
  }

  function alertasBaixo(state) {
    return listar(state).filter(p => p.qtdUnidades <= p.minimo);
  }

  function formatarSaldo(p) {
    if (p.fatorCaixa > 1) {
      const cxs = Math.floor(p.qtdUnidades / p.fatorCaixa);
      const resto = p.qtdUnidades % p.fatorCaixa;
      if (cxs > 0 && resto > 0) return `${p.qtdUnidades} ${p.unidade} (${cxs} ${p.embalagem} + ${resto} ${p.unidade})`;
      if (cxs > 0) return `${p.qtdUnidades} ${p.unidade} (${cxs} ${p.embalagem})`;
    }
    return `${p.qtdUnidades} ${p.unidade}`;
  }

  return { gerarChave, ehEmbalagem, buscar, cadastrar, movimentar, zerarQuantidades, apagarTudo, remover, listar, alertasBaixo, formatarSaldo };
})();
