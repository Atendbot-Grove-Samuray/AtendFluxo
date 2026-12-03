window.SamuraEngine = (() => {
  const fmt = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const STOP_PROD = /^(passagem|passagens|repasse|repasses|reais|real|dinheiro|pix|cartao|fiado|caixa|estoque|saldo|lucro|meta|hoje|ontem|valor|total|lote|dono|operacao|estrada|mais|menos|meus|meu|mao|maos|ganho)$/;

  function dist(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    const m = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 0; j <= b.length; j++) m[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        m[i][j] = a[i - 1] === b[j - 1]
          ? m[i - 1][j - 1]
          : 1 + Math.min(m[i - 1][j], m[i][j - 1], m[i - 1][j - 1]);
      }
    }
    return m[a.length][b.length];
  }

  const VOCAB = [
    "passagem", "repasse", "estoque", "entrada", "caixa", "vendi", "venda", "comprei", "compra",
    "ganhei", "entregar", "entreguei", "fechar", "fechei", "encerrar", "abrir", "abri",
    "zerar", "limpar", "apagar", "resumo", "saldo", "lucro", "natal", "virada", "ciano",
    "cadastrar", "sangria", "despesa", "historico", "ajuda", "comprar", "reais", "sobrou", "fluxo"
  ];

  const SINONIMOS = {
    psg: "passagem", pasagem: "passagem", passgem: "passagem", pssagem: "passagem", pssag3m: "passagem",
    estrada: "passagem", giro: "passagem",
    pingou: "recebi", caiu: "recebi", mandou: "recebi", mandaram: "recebi", bota: "recebi",
    coloca: "recebi", joga: "recebi", entrou: "recebi", chegou: "recebi",
    despachei: "entreguei", devolvi: "entreguei",
    quitar: "fechar", quitei: "fechar", finalizar: "fechar", finalizei: "fechar",
    encerrar: "fechar", encerrei: "fechar", concluir: "fechar", conclui: "fechar",
    saiu: "vendi", levou: "vendi", faturou: "vendi", vendeu: "vendi",
    peguei: "comprei", abasteci: "comprei", repus: "comprei",
    vc: "voce", vcs: "voces", pq: "porque", nn: "nao", n: "nao", ta: "esta", to: "estou",
    blz: "beleza", vlw: "valeu", obg: "obrigado", tmj: "valeu", oje: "hoje",
    conto: "reais", pila: "reais", mango: "reais", cxs: "caixas", cx: "caixa",
    arrafas: "garrafas", garafas: "garrafas", ciarro: "cigarros", cigaros: "cigarros"
  };

  function normalizar(txt) {
    const base = String(txt || "")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^\w\s.,$:+/-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    return base.split(" ").map(tok => {
      if (/^\d/.test(tok)) return tok;
      if (SINONIMOS[tok]) return SINONIMOS[tok];
      if (tok.length >= 5) {
        for (const alvo of VOCAB) {
          if (Math.abs(tok.length - alvo.length) <= 1 && dist(tok, alvo) === 1) return alvo;
        }
      }
      return tok;
    }).join(" ");
  }

  // Remove trechos como "dos meus 10" para não confundir com quantidade ou preço do item
  function limparOrigemPropria(txt) {
    return txt.replace(/\b(?:dos?|com\s+os?|da\s+minha)\s+meus?\s+(?:r\$\s*)?\d+(?:[.,]\d{1,2})?(?:\s*reais?)?\b/gi, " ").replace(/\s+/g, " ").trim();
  }

  function extrairDinheiro(txt, aceitarSolto = false) {
    const porUn = txt.match(/(?:a|por)\s+(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:reais)?\s*cada\b/i);
    if (porUn) return { valor: parseFloat(porUn[1].replace(",", ".")) || 0, ehUnitario: true };

    const padroes = [
      /r\$\s*(\d+(?:[.,]\d{1,2})?)/i,
      /(?:ganhei|por|deu|total|valor|custou|pago|paguei|recebi|cerca\s+de|mais|com|vendid[ao]s?\s+por|passagem\s+de|repasse\s+de|comissao\s+de)\s+(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/i,
      /(\d+(?:[.,]\d{1,2})?)\s*(?:reais|real)\b/i,
      /(\d+(?:[.,]\d{1,2})?)\s*(?:de|na|da|em|para|pro|pra)?\s*(?:passagem|repasse)\b/i
    ];
    for (const rx of padroes) {
      const m = txt.match(rx);
      if (m) return { valor: parseFloat(m[1].replace(",", ".")) || 0, ehUnitario: false };
    }
    if (aceitarSolto) {
      const m = txt.match(/\b(\d+(?:[.,]\d{1,2})?)\b/);
      if (m) return { valor: parseFloat(m[1].replace(",", ".")) || 0, ehUnitario: false };
    }
    return { valor: 0, ehUnitario: false };
  }

  function extrairMetodo(txt) {
    if (/\bpix\b/.test(txt)) return "PIX";
    if (/\bcartao\b|\bdebito\b|\bcredito\b/.test(txt)) return "CARTAO";
    if (/\bfiado\b|\bdevendo\b/.test(txt)) return "FIADO";
    return "DINHEIRO";
  }

  function extrairItens(txt) {
    const semCabecalho = limparOrigemPropria(txt)
      .replace(/^(a\s+)?(passagem|repasse)\s+(pagou|comprou|converteu|virou|pegou|levou|gastou)\s*:?\s*/i, "")
      .replace(/^(hoje\s+)?(comprei|vendi|passei|repassei|entreguei|converti(\s+em)?|paguei|entrada(\s+de\s+estoque)?|fiz\s+compras?\s+(de|da|na)?\s*passagem)\s*:?\s*/i, "");

    const partes = semCabecalho.split(/,|\be\b|\+|;/);
    const itens = [];
    const rx = /\b(\d+)\s*(caixas?|fardos?|pacotes?|pcts?|engradados?|garrafas?|carteiras?|unidades?|un|latas?|doses?|litros?)?\s*(?:de\s+)?([a-z][a-z0-9\s]{1,32})/i;

    for (const p of partes) {
      const limpo = p
        .replace(/\b(foi|foram|vendid[ao]s?|vend[io]|venda|comprei|recebi|vendi|passei|repassei|entreguei|pagou|paguei|comprou|converti|converteu|virou|permaneceu|ficou|mais|na|da|de|no\s+meu|meu|minha|com\s+a|em\s+estoque|entrada|passagem|repasse|para\s+o|pro|pra|hoje|lote)\b/gi, " ")
        .replace(/(?:por|deu|r\$|total|valor|custo)\s*\d+[.,]?\d*.*$/i, "")
        .replace(/\d+[.,]?\d*\s*(?:reais|real)\b.*$/i, "")
        .replace(/(?:no|na)\s+(?:pix|dinheiro|cartao|fiado).*$/i, "")
        .replace(/\s+/g, " ")
        .trim();

      const m = limpo.match(rx);
      if (m) {
        const qtd = parseInt(m[1], 10);
        const unidade = (m[2] || "").toLowerCase();
        const nome = m[3].replace(/\b(no|na|para|pro|pra|em|estoque|passagem|dono|meu)\b/g, "").replace(/\s+/g, " ").trim();
        if (qtd > 0 && nome.length >= 2 && !STOP_PROD.test(nome)) {
          itens.push({ qtd, unidade, nome });
        }
      }
    }
    return itens;
  }

  function saudacaoPorHora() {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return "Bom dia";
    if (h >= 12 && h < 18) return "Boa tarde";
    return "Boa noite";
  }

  function interpretarLocal(txt, textoOriginal, state) {
    const metodo = extrairMetodo(txt);
    const r = window.SamuraCaixa.calcularResumo(state);
    const passagemAtiva = Boolean(state.passagemAtual?.ativa && (state.passagemAtual.recebido > 0 || state.passagemAtual.itens.length > 0));
    const nomeUser = window.SamuraIdentity.sessaoAtual()?.nome || "";
    const forcarProprio = /(dos?\s+meus?|com\s+os?\s+meus?|meu\s+estoque|no\s+meu\s+estoque|permaneceu\s+no\s+meu|pra\s+mim|para\s+mim)/.test(txt);

    // 1. Identidade e Autoria
    if (/(como\s+(e\s+|esta\s+)?(o\s+)?seu\s+nome|qual\s+(e\s+)?(o\s+)?seu\s+nome|como\s+voce\s+se\s+chama|seu\s+nome\??$|quem\s+e\s+voce)/.test(txt)) {
      return { acao: "conversar", fala: "Eu sou o SamuraBot, o assistente do AtendFluxo. Estou aqui para acompanhar seu caixa, seu estoque e sua passagem." };
    }
    if (/(quem\s+(criou|fez|desenvolveu)|criador|dono\s+do\s+app|sobre\s+o\s+atendfluxo)/.test(txt)) {
      return { acao: "conversar", fala: "O AtendFluxo foi idealizado e criado por Edilson O. A. Rangel — S Samuray, pensado para organizar caixa, estoque e passagem na prática." };
    }

    // 2. Aparência
    if (/(tema|visual|cor|aparencia|festa).*(natal|virada|ano novo|ciano|azul)|^(natal|virada|ciano)$/.test(txt)) {
      if (/natal/.test(txt)) return { acao: "trocar_tema", params: { tema: "natal" } };
      if (/virada|ano novo/.test(txt)) return { acao: "trocar_tema", params: { tema: "virada" } };
      return { acao: "trocar_tema", params: { tema: "ciano" } };
    }

    // 3. Navegação
    const mNav = txt.match(/(abrir|ir\s+para|vai\s+pro|vai\s+para|mostrar|tela|aba)\s+(a\s+)?(aba\s+|tela\s+)?(conversa|operar|chat|passagem|estoque|caixa)/);
    if (mNav && !/abrir\s+caixa\s+com/.test(txt) && !/^abrir\s+caixa$/.test(txt)) {
      const aba = (mNav[4] === "chat" || mNav[4] === "conversa") ? "operar" : mNav[4];
      return { acao: "navegar", params: { aba } };
    }

    // 4. Zerar / Limpar
    if (/(apagar|excluir|deletar)\s+(todo\s+o\s+|o\s+)?estoque/.test(txt)) return { acao: "estoque_zerar", params: { apagar: true } };
    if (/(zerar|limpar|resetar)\s+(o\s+)?estoque/.test(txt)) return { acao: "estoque_zerar", params: { apagar: false } };
    if (/(zerar|limpar|resetar|cancelar)\s+(a\s+|as\s+)?passag(em|ens)/.test(txt)) return { acao: "passagem_zerar" };
    if (/(zerar|limpar|resetar)\s+(as\s+|o\s+)?(atividades|movimentacoes|historico|chat|conversa)/.test(txt)) return { acao: "historico_zerar" };
    if (/(zerar|limpar|resetar)\s+(o\s+)?(caixa|tudo)/.test(txt)) return { acao: "caixa_zerar", params: { tudo: /tudo/.test(txt) } };

    // 5. Fechar passagem / Entregar
    if (
      /(fechar|entreguei|entregar).*(passagem|operacao|dono|lote|fluxo)/.test(txt) ||
      (passagemAtiva && /^(fechar|entregar|entreguei|pronto|fechou)$/.test(txt))
    ) {
      return { acao: "passagem_fechar" };
    }

    // 6. Ganho pela operação / comissão (ex: "ganhei 10 reais pela operação")
    if (/(ganhei|comissao|taxa\s+da\s+operacao|meu\s+ganho|lucro\s+da\s+operacao|pela\s+operacao)/.test(txt) && !/comprei/.test(txt)) {
      const { valor } = extrairDinheiro(txt, true);
      if (valor > 0) return { acao: "ganho_operacao", params: { valor, metodo, descricao: "Ganho da operação" } };
    }

    // 7. Passou na minha mão X reais (fluxo de passagem)
    if (/(passou.*(mao|maos)|na\s+minha\s+mao)/.test(txt)) {
      const { valor } = extrairDinheiro(txt, true);
      if (valor > 0) return { acao: "passagem_entrada", params: { valor, metodo } };
    }

    // 8. Continuação na passagem ativa
    if (passagemAtiva && /^(mais|recebi\s+mais)\s+(r\$\s*)?\d/.test(txt)) {
      const { valor } = extrairDinheiro(txt, true);
      if (valor > 0) return { acao: "passagem_entrada", params: { valor, metodo } };
    }
    if (/(quanto\s+(sobrou|resta|falta)|e\s+quanto\s+sobrou|saldo\s+restante)/.test(txt)) {
      return passagemAtiva ? { acao: "passagem_resumo" } : { acao: "caixa_resumo" };
    }

    // 9. Poder de compra
    if (/(o\s+que\s+(da\s+para\s+|consigo\s+|posso\s+|pegar|comprar)|quanto\s+da\s+para\s+comprar|simular|calcular\s+compra)/.test(txt)) {
      return { acao: "simular_compra", params: { orcamento: extrairDinheiro(txt, true).valor } };
    }

    // 10. Cadastro rápido
    if (/^(cadastrar|novo\s+produto|adicionar\s+produto|salvar\s+produto)\s+/.test(txt)) {
      const resto = txt.replace(/^(cadastrar|novo\s+produto|adicionar\s+produto|salvar\s+produto)\s+/, "");
      const { valor } = extrairDinheiro(resto, false);
      const mFator = resto.match(/(?:caixa|fardo|pct)\s*(?:com|de)?\s*(\d+)/);
      const nome = resto.replace(/(?:preco|por|r\$|caixa|fardo|pct).*$/i, "").replace(/\d+[.,]?\d*/g, "").trim();
      return { acao: "estoque_cadastrar", params: { nome, precoUnit: valor, fatorCaixa: mFator ? parseInt(mFator[1], 10) : 1 } };
    }

    // 11. Passagem / Fluxo
    if (/\b(passagem|repasse|fluxo)\b/.test(txt)) {
      if (/(ver|saldo|quanto|resumo|como\s+esta)/.test(txt)) return { acao: "passagem_resumo" };
      const itens = extrairItens(txt);
      if (itens.length > 0 || /(pagou|comprei|compra|convert|virou|gastou)/.test(txt)) {
        return { acao: "passagem_converter", params: { itens, valor: extrairDinheiro(limparOrigemPropria(txt), false).valor, metodo, descricao: textoOriginal } };
      }
      const { valor } = extrairDinheiro(txt, true);
      if (valor > 0) return { acao: "passagem_entrada", params: { valor, metodo } };
      return { acao: "passagem_resumo" };
    }

    // 12. Caixa e meta
    if (/abrir\s+caixa/.test(txt)) return { acao: "caixa_abrir", params: { valor: extrairDinheiro(txt, true).valor } };
    if (/fechar\s+(o\s+)?(caixa|dia)/.test(txt)) return { acao: "caixa_fechar" };
    if (/meta/.test(txt) && extrairDinheiro(txt, true).valor > 0) return { acao: "meta_definir", params: { valor: extrairDinheiro(txt, true).valor } };

    // 13. Entrada explícita de estoque (ex: "entrada de estoque 2 itaipavas" ou "entrada de estoque")
    if (/^entrada(\s+de\s+estoque|\s+no\s+estoque)?\b/.test(txt)) {
      const itens = extrairItens(txt);
      return { acao: "entrada_estoque", params: { itens, valor: extrairDinheiro(limparOrigemPropria(txt), false).valor } };
    }

    // 14. Venda / Compra / Sangria
    if (/(vendi|vendid[ao]s?|venda)/.test(txt)) {
      const itens = extrairItens(txt);
      const { valor, ehUnitario } = extrairDinheiro(limparOrigemPropria(txt), itens.length === 0);
      return { acao: "venda", params: { itens, valor, ehUnitario, metodo, descricao: textoOriginal } };
    }
    if (/(comprei|compra|repor)/.test(txt)) {
      const itens = extrairItens(txt);
      const valor = extrairDinheiro(limparOrigemPropria(txt), false).valor;
      // Se há passagem ativa e o usuário NÃO disse "dos meus" / "meu estoque", converte na passagem
      if (passagemAtiva && !forcarProprio && itens.length > 0) {
        return { acao: "passagem_converter", params: { itens, valor, metodo, descricao: textoOriginal } };
      }
      return { acao: "compra", params: { itens, valor, metodo } };
    }
    if (/(sangria|gastei|paguei|tirei|despesa|custo)/.test(txt)) {
      return { acao: "sangria", params: { valor: extrairDinheiro(txt, true).valor, metodo, descricao: textoOriginal } };
    }

    // 15. Consultas
    if (/(estoque\s+baixo|alertas?|acabando|falta\s+o\s+que|repor\s+o\s+que)/.test(txt)) return { acao: "estoque_alertas" };
    if (/(ver\s+caixa|saldo|quanto\s+(fiz|vendi|entrou|tenho)|como\s+esta\s+o\s+dia|resumo|lucro|movimento)/.test(txt)) return { acao: "caixa_resumo" };
    if (/estoque|o\s+que\s+tem|prateleira/.test(txt)) return { acao: "estoque_ver" };

    // 16. Itens soltos (SALVA NA MEMÓRIA ATIVA PARA NÃO ESQUECER NA RESPOSTA!)
    const itensSoltos = extrairItens(txt);
    if (itensSoltos.length > 0) {
      const valor = extrairDinheiro(limparOrigemPropria(txt), false).valor;
      if (passagemAtiva && !forcarProprio) {
        return { acao: "passagem_converter", params: { itens: itensSoltos, valor, metodo } };
      }
      state.pending = {
        tipo: "CONFIRMAR_INTENCAO_ITENS",
        itens: itensSoltos,
        valor,
        metodo,
        textoOriginal
      };
      const desc = itensSoltos.map(i => `${i.qtd} ${i.unidade || ""} ${i.nome}`.replace(/\s+/g, " ").trim()).join(", ");
      return { acao: "conversar", fala: `Anotei ${desc}. Isso é venda, entrada no seu estoque, compra ou passagem?` };
    }

    // 17. Conversa natural
    if (/^(bom dia|boa tarde|boa noite)/.test(txt)) {
      const psg = r.passagemAberto > 0 ? ` Você tem ${fmt(r.passagemAberto)} em passagem aberta.` : "";
      return { acao: "conversar", fala: `${saudacaoPorHora()}${nomeUser ? ", " + nomeUser : ""}! Tudo certo por aqui.${psg} Como posso ajudar hoje?` };
    }
    if (/^(oi|ola|e ai|salve|fala|opa|eae)\b/.test(txt)) {
      return { acao: "conversar", fala: `Olá${nomeUser ? ", " + nomeUser : ""}! Pode mandar suas vendas, ganhos, entradas de estoque ou passagens.` };
    }
    if (/(tudo bem|como voce esta|beleza\?|suave|firmeza)/.test(txt)) {
      return { acao: "conversar", fala: "Tudo ótimo por aqui! E por aí, como está o movimento hoje?" };
    }
    if (/(obrigado|valeu|show|top|perfeito|massa|brabo)/.test(txt)) {
      return { acao: "conversar", fala: "Por nada! Qualquer coisa, estou por aqui." };
    }
    if (/(tchau|ate mais|ate amanha|fui|falou|vou dormir|descansar)/.test(txt)) {
      return { acao: "conversar", fala: "Bom descanso! Seus dados ficam salvos para quando voltar." };
    }
    if (/(ajuda|como funciona|como usar|o que voce faz)/.test(txt)) {
      return {
        acao: "conversar",
        fala: "Você pode me dizer o que aconteceu no seu dia:\n- Ganhos: 'ganhei 10 pela operação'\n- Passagem (fluxo): '100 de passagem' e depois os itens\n- Seu estoque: 'dos meus 10, comprei 2 windsor' ou '2 itaipavas' e depois 'entrada'\n- Vendas: 'vendi 1 pitu por 15'"
      };
    }

    return {
      acao: "conversar",
      fala: "Não peguei qual operação você quer lançar. Pode me dizer se é venda, compra, entrada de estoque, ganho ou passagem?"
    };
  }

  async function processar(textoOriginal) {
    let state = window.SamuraVault.load();
    const txt = normalizar(textoOriginal);
    let resposta = "";
    let uiAction = null;

    // 0. MEMÓRIA ATIVA: resolve continuações ANTES de qualquer outra regra
    if (state.pending) {
      if (/^(cancelar|deixa|esquece|nao)$/.test(txt)) {
        state.pending = null;
        return finalizar(state, textoOriginal, "Certo, cancelado.");
      }
      const metodo = extrairMetodo(txt);

      if (state.pending.tipo === "CONFIRMAR_INTENCAO_ITENS") {
        const { itens, valor, metodo: metSalvo, textoOriginal: orig } = state.pending;
        const met = metodo !== "DINHEIRO" ? metodo : metSalvo;
        const valExtra = extrairDinheiro(limparOrigemPropria(txt), false).valor;
        const valFinal = valExtra > 0 ? valExtra : valor;

        if (/(entrada|estoque|meu\s+estoque|prateleira)/.test(txt) && !/venda|vendi|passagem|fluxo|compr/.test(txt)) {
          state.pending = null;
          const res = window.SamuraTools.executar("entrada_estoque", { itens, valor: valFinal }, state);
          return finalizar(state, textoOriginal, res.msg, res.uiAction);
        }
        if (/(compr|meu\s+dinheiro|paguei|dos\s+meus)/.test(txt)) {
          state.pending = null;
          const res = window.SamuraTools.executar("compra", { itens, valor: valFinal, metodo: met }, state);
          return finalizar(state, textoOriginal, res.msg, res.uiAction);
        }
        if (/(venda|vendi|vender)/.test(txt)) {
          state.pending = null;
          const res = window.SamuraTools.executar("venda", { itens, valor: valFinal, metodo: met, descricao: orig }, state);
          return finalizar(state, textoOriginal, res.msg, res.uiAction);
        }
        if (/(passagem|fluxo|repasse|dono)/.test(txt)) {
          state.pending = null;
          const res = window.SamuraTools.executar("passagem_converter", { itens, valor: valFinal, metodo: met, descricao: orig }, state);
          return finalizar(state, textoOriginal, res.msg, res.uiAction);
        }
        // Se o usuário mudou de assunto, limpa o pending e processa a nova mensagem normalmente
        state.pending = null;
      } else if (state.pending.tipo === "AGUARDANDO_ENTRADA_ESTOQUE") {
        state.pending = null;
        const res = window.SamuraTools.executar("entrada_estoque", {
          itens: extrairItens(txt),
          valor: extrairDinheiro(limparOrigemPropria(txt), false).valor
        }, state);
        return finalizar(state, textoOriginal, res.msg, res.uiAction);
      } else if (state.pending.tipo === "AGUARDANDO_COMPRA_PASSAGEM") {
        state.pending = null;
        const res = window.SamuraTools.executar("passagem_converter", {
          itens: extrairItens(txt),
          valor: extrairDinheiro(limparOrigemPropria(txt), false).valor,
          metodo,
          descricao: textoOriginal
        }, state);
        return finalizar(state, textoOriginal, res.msg, res.uiAction);
      } else if (state.pending.tipo === "AGUARDANDO_VALOR_PASSAGEM") {
        const { valor } = extrairDinheiro(txt, true);
        if (valor > 0) {
          const { itens } = state.pending;
          state.pending = null;
          const res = window.SamuraTools.executar("passagem_converter", { itens, valor, metodo }, state);
          return finalizar(state, textoOriginal, res.msg, res.uiAction);
        }
      } else if (state.pending.tipo === "AGUARDANDO_VALOR_VENDA") {
        const { valor, ehUnitario } = extrairDinheiro(txt, true);
        if (valor > 0) {
          const { itens } = state.pending;
          const met = metodo !== "DINHEIRO" ? metodo : state.pending.metodo;
          state.pending = null;
          const res = window.SamuraTools.executar("venda", { itens, valor, ehUnitario, metodo: met }, state);
          return finalizar(state, textoOriginal, res.msg, res.uiAction);
        }
      } else if (state.pending.tipo === "AGUARDANDO_COMPRA") {
        state.pending = null;
        const res = window.SamuraTools.executar("compra", {
          itens: extrairItens(txt),
          valor: extrairDinheiro(limparOrigemPropria(txt), false).valor,
          metodo
        }, state);
        return finalizar(state, textoOriginal, res.msg, res.uiAction);
      }
    }

    let decisao = null;
    if (window.SamuraLLM && window.SamuraLLM.getConfig().enabled) {
      const llmRes = await window.SamuraLLM.consultar(textoOriginal, state);
      if (llmRes.ok) decisao = llmRes;
    }
    if (!decisao) {
      decisao = interpretarLocal(txt, textoOriginal, state);
    }

    if (decisao.acao && decisao.acao !== "conversar") {
      const exec = window.SamuraTools.executar(decisao.acao, decisao.params || {}, state);
      if (exec.newState) state = exec.newState;
      uiAction = exec.uiAction || null;
      resposta = exec.msg || decisao.fala || "Feito.";
    } else {
      resposta = decisao.fala || "Estou por aqui.";
    }

    return finalizar(state, textoOriginal, resposta, uiAction);
  }

  function finalizar(state, textoOriginal, resposta, uiAction = null) {
    const hora = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    state.chat.push({ role: "user", text: textoOriginal, hora });
    state.chat.push({ role: "bot", text: resposta, hora });
    if (state.chat.length > 60) state.chat = state.chat.slice(-60);
    window.SamuraVault.save(state);
    return { resposta, state, uiAction };
  }

  return { processar };
})();
