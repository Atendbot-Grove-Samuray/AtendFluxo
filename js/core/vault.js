window.SamuraVault = (() => {
  function defaultState() {
    return {
      caixaAberto: false,
      caixaAbertoEm: null,
      valorInicial: 0,
      metaDiaria: 0,
      movimentacoes: [],
      passagens: [],
      passagemAtual: { ativa: false, recebido: 0, gasto: 0, itens: [] },
      historicoCaixas: [],
      estoque: {},
      chat: [],
      pending: null
    };
  }

  function normalizarEstado(parsed) {
    const base = defaultState();
    const src = (parsed && typeof parsed === "object") ? parsed : {};
    const st = { ...base, ...src };
    if (!st.passagemAtual || !Array.isArray(st.passagemAtual.itens)) {
      st.passagemAtual = { ativa: false, recebido: 0, gasto: 0, itens: [] };
    }
    if (!Array.isArray(st.historicoCaixas)) st.historicoCaixas = [];
    if (!Array.isArray(st.movimentacoes)) st.movimentacoes = [];
    if (!Array.isArray(st.passagens)) st.passagens = [];
    if (!Array.isArray(st.chat)) st.chat = [];
    if (!st.estoque || typeof st.estoque !== "object") st.estoque = {};
    return st;
  }

  function load() {
    const key = window.SamuraIdentity.chaveCofre();
    try {
      const raw = localStorage.getItem(key);
      return normalizarEstado(raw ? JSON.parse(raw) : {});
    } catch {
      return defaultState();
    }
  }

  function hidratarRemoto(usuarioId, estadoRemoto) {
    if (!usuarioId || !estadoRemoto) return;
    const key = `af_cofre_v2_${usuarioId}`;
    const normalizado = normalizarEstado(estadoRemoto);
    localStorage.setItem(key, JSON.stringify(normalizado));
  }

  function save(state) {
    const key = window.SamuraIdentity.chaveCofre();
    const limpo = normalizarEstado(state);
    localStorage.setItem(key, JSON.stringify(limpo));

    const sessao = window.SamuraIdentity.sessaoAtual();
    if (sessao && window.SamuraDB && window.SamuraDB.temNuvem()) {
      window.SamuraDB.salvarEstadoNuvem(sessao.id, limpo).catch(() => {});
    }
    return limpo;
  }

  function reset() {
    return save(defaultState());
  }

  return { load, save, reset, hidratarRemoto };
})();
