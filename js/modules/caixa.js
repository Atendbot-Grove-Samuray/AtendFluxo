window.SamuraCaixa = (() => {
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

  function garantirPassagem(state) {
    if (!state.passagemAtual || !Array.isArray(state.passagemAtual.itens)) {
      state.passagemAtual = { ativa: false, recebido: 0, gasto: 0, itens: [] };
    }
    return state.passagemAtual;
  }

  function calcularResumo(state) {
    let entradas = 0;
    let saidas = 0;
    const metodos = { PIX: 0, DINHEIRO: 0, CARTAO: 0, FIADO: 0 };

    for (const m of (state.movimentacoes || [])) {
      const v = r2(m.valor);
      if (m.tipo === "VENDA" || m.tipo === "SUPRIMENTO" || m.tipo === "COMISSAO") {
        entradas = r2(entradas + v);
        if (metodos[m.metodo] !== undefined) metodos[m.metodo] = r2(metodos[m.metodo] + v);
      } else if (m.tipo === "SANGRIA" || m.tipo === "DESPESA" || m.tipo === "COMPRA") {
        saidas = r2(saidas + v);
      }
    }

    let valorEmEstoque = 0;
    if (window.SamuraEstoque) {
      for (const p of window.SamuraEstoque.listar(state)) {
        valorEmEstoque = r2(valorEmEstoque + ((Number(p.qtdUnidades) || 0) * (Number(p.precoUnit) || 0)));
      }
    }

    const psg = garantirPassagem(state);
    const passagemRecebida = r2(psg.recebido);
    const passagemDevolvida = r2(psg.gasto);
    const passagemAberto = r2(passagemRecebida - passagemDevolvida);

    const fechadas = (state.passagens || []).filter(p => p.tipo === "PASSAGEM_FECHADA");
    const totalFechadas = fechadas.length;
    const totalMovimentadoPassagem = r2(fechadas.reduce((acc, p) => acc + (Number(p.valor) || 0), 0));

    const saldo = r2((state.valorInicial || 0) + entradas - saidas);
    const lucroLiquido = r2(entradas - saidas);
    const patrimonioTotal = r2(saldo + valorEmEstoque);

    return {
      saldo,
      valorEmEstoque,
      patrimonioTotal,
      entradas,
      saidas,
      lucroLiquido,
      metodos,
      passagemRecebida,
      passagemDevolvida,
      passagemAberto,
      totalFechadas,
      totalMovimentadoPassagem
    };
  }

  function abrir(state, valorInicial = 0) {
    state.caixaAberto = true;
    state.caixaAbertoEm = new Date().toISOString();
    state.valorInicial = r2(valorInicial);
    return state;
  }

  // Fecha o expediente, gera o Balanço Diário completo e arquiva no histórico de caixas
  function fecharComBalanco(state) {
    const r = calcularResumo(state);
    const agora = new Date();
    const abertoEm = state.caixaAbertoEm
      ? new Date(state.caixaAbertoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
      : "--:--";

    const balanco = {
      id: "cx_" + Date.now().toString(36),
      data: agora.toLocaleDateString("pt-BR"),
      abertoEm,
      fechadoEm: agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
      valorInicial: r2(state.valorInicial || 0),
      saldo: r.saldo,
      entradas: r.entradas,
      saidas: r.saidas,
      lucroLiquido: r.lucroLiquido,
      valorEmEstoque: r.valorEmEstoque,
      passagemAberto: r.passagemAberto,
      totalFechadas: r.totalFechadas,
      totalMovimentadoPassagem: r.totalMovimentadoPassagem,
      metodos: { ...r.metodos },
      qtdMovimentacoes: (state.movimentacoes || []).length,
      movimentacoes: (state.movimentacoes || []).slice(0, 40)
    };

    if (!Array.isArray(state.historicoCaixas)) state.historicoCaixas = [];
    state.historicoCaixas.unshift(balanco);
    if (state.historicoCaixas.length > 60) state.historicoCaixas = state.historicoCaixas.slice(0, 60);

    // Encerra o turno limpo para o próximo caixa (preservando todo o cadastro e saldo do estoque)
    state.caixaAberto = false;
    state.caixaAbertoEm = null;
    state.valorInicial = 0;
    state.movimentacoes = [];
    state.passagens = [];
    state.passagemAtual = { ativa: false, recebido: 0, gasto: 0, itens: [] };
    state.pending = null;

    return balanco;
  }

  function fechar(state) {
    return fecharComBalanco(state);
  }

  function registrar(state, { tipo, valor, metodo = "DINHEIRO", descricao = "" }) {
    const cleanDesc = String(descricao || tipo).trim().slice(0, 80);
    state.movimentacoes.unshift({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      tipo,
      valor: r2(valor),
      metodo,
      descricao: cleanDesc,
      hora: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
    });
    return state;
  }

  function entrarPassagem(state, valor) {
    const v = r2(valor);
    if (v <= 0) return null;
    const psg = garantirPassagem(state);
    psg.ativa = true;
    psg.recebido = r2(psg.recebido + v);
    return psg;
  }

  function adicionarItemPassagem(state, { key, nome, qtd = 1, unidade = "un", precoUnit = 0, subtotal = null }) {
    const psg = garantirPassagem(state);
    const q = Math.max(1, Number(qtd) || 1);
    const pUnit = r2(precoUnit);
    const sub = subtotal !== null ? r2(subtotal) : r2(q * pUnit);
    if (sub <= 0) return null;

    psg.ativa = true;
    const existente = psg.itens.find(i => i.key === key && i.unidade === unidade);
    if (existente) {
      existente.qtd += q;
      existente.subtotal = r2(existente.subtotal + sub);
    } else {
      psg.itens.push({ key, nome, qtd: q, unidade, precoUnit: pUnit, subtotal: sub });
    }
    psg.gasto = r2(psg.itens.reduce((acc, i) => acc + i.subtotal, 0));
    return psg;
  }

  function removerItemPassagem(state, key) {
    const psg = garantirPassagem(state);
    const idx = psg.itens.findIndex(i => i.key === key);
    if (idx === -1) return psg;
    const item = psg.itens[idx];
    if (item.qtd > 1) {
      const unitVal = r2(item.subtotal / item.qtd);
      item.qtd -= 1;
      item.subtotal = r2(item.subtotal - unitVal);
    } else {
      psg.itens.splice(idx, 1);
    }
    psg.gasto = r2(psg.itens.reduce((acc, i) => acc + i.subtotal, 0));
    return psg;
  }

  function fecharPassagem(state, creditarEstoqueProprio = false) {
    const psg = garantirPassagem(state);
    if (psg.recebido <= 0 && psg.itens.length === 0) return null;

    const recebido = r2(psg.recebido);
    const gasto = r2(psg.gasto);
    const troco = r2(Math.max(0, recebido - gasto));
    const diferenca = r2(Math.max(0, gasto - recebido));
    const itensEntregues = psg.itens.map(i => ({ ...i }));

    if (creditarEstoqueProprio) {
      for (const item of itensEntregues) {
        window.SamuraEstoque.movimentar(state, item.nome, item.qtd, item.unidade);
      }
    }

    const resumoItens = itensEntregues.length
      ? itensEntregues.map(i => `${i.qtd} ${i.nome}`).join(", ")
      : "Devolução sem compras";

    const desc = `Fluxo entregue: ${resumoItens}` + (troco > 0 ? ` · Troco ${troco.toFixed(2)}` : "");
    const hora = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    const registro = {
      id: "psg_" + Date.now().toString(36),
      tipo: "PASSAGEM_FECHADA",
      valor: gasto,
      recebido,
      troco,
      diferenca,
      metodo: "PASSAGEM",
      descricao: desc.slice(0, 85),
      hora
    };

    if (!Array.isArray(state.passagens)) state.passagens = [];
    state.passagens.unshift(registro);
    state.movimentacoes.unshift(registro);

    state.passagemAtual = { ativa: false, recebido: 0, gasto: 0, itens: [] };
    return { registro, itensEntregues, recebido, gasto, troco, diferenca };
  }

  function cancelarPassagem(state) {
    state.passagemAtual = { ativa: false, recebido: 0, gasto: 0, itens: [] };
    return state;
  }

  return {
    calcularResumo,
    abrir,
    fechar,
    fecharComBalanco,
    registrar,
    entrarPassagem,
    adicionarItemPassagem,
    removerItemPassagem,
    fecharPassagem,
    cancelarPassagem
  };
})();
