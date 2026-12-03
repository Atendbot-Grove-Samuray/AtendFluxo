window.SamuraTools = (() => {
  const fmt = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  function calcularValorCatalogo(state, itens) {
    let soma = 0;
    for (const i of (itens || [])) {
      const prod = window.SamuraEstoque.buscar(state, i.nome);
      if (prod && prod.precoUnit > 0) {
        const mult = window.SamuraEstoque.ehEmbalagem(i.unidade, prod) ? prod.fatorCaixa : 1;
        soma += (Number(i.qtd) * mult * prod.precoUnit);
      }
    }
    return Math.round(soma * 100) / 100;
  }

  function simularPoderCompra(state, orcamento, compacto = false) {
    const produtos = window.SamuraEstoque.listar(state).filter(p => p.precoUnit > 0);
    if (!produtos.length) {
      return compacto ? "" : "Cadastre o preço dos produtos na aba Estoque para eu calcular o que cabe nesse valor.";
    }
    if (orcamento <= 0) {
      return compacto ? "" : "A passagem está zerada no momento. Informe um valor para simular a compra.";
    }

    const cabem = [];
    const naoCabem = [];
    for (const p of produtos) {
      const qtd = Math.floor(orcamento / p.precoUnit);
      if (qtd > 0) {
        const gasto = Math.round(qtd * p.precoUnit * 100) / 100;
        const sobra = Math.round((orcamento - gasto) * 100) / 100;
        cabem.push({ nome: p.nome, preco: p.precoUnit, qtd, gasto, sobra });
      } else {
        const falta = Math.round((p.precoUnit - orcamento) * 100) / 100;
        naoCabem.push({ nome: p.nome, preco: p.precoUnit, falta });
      }
    }

    if (compacto) {
      if (!cabem.length) return "";
      const top = cabem.slice(0, 3).map(c => `${c.qtd} ${c.nome}${c.sobra > 0 ? ` (sobra ${fmt(c.sobra)})` : ""}`).join(", ");
      return `Com ${fmt(orcamento)} dá para pegar: ${top}.`;
    }

    let msg = `Com ${fmt(orcamento)} você consegue comprar:`;
    if (cabem.length) {
      msg += "\n" + cabem.map(c => `- Até ${c.qtd} ${c.nome} por ${fmt(c.gasto)}${c.sobra > 0 ? ` (sobra ${fmt(c.sobra)})` : " (exato)"}`).join("\n");
    } else {
      msg += "\nNenhum produto cadastrado cabe nesse valor.";
    }
    if (naoCabem.length) {
      msg += "\n\nAinda falta para:\n" + naoCabem.map(n => `- ${n.nome} (${fmt(n.preco)}, falta ${fmt(n.falta)})`).join("\n");
    }
    return msg;
  }

  function executar(acao, params = {}, state) {
    const p = params || {};
    const metodo = (p.metodo || "DINHEIRO").toUpperCase();

    switch (acao) {
      case "navegar": {
        const aba = ["operar", "passagem", "estoque", "caixa"].includes(p.aba) ? p.aba : "operar";
        const nomes = { operar: "Conversa", passagem: "Passagem", estoque: "Estoque", caixa: "Caixa" };
        return { msg: `Abrindo ${nomes[aba]}.`, uiAction: { navegar: aba } };
      }

      case "trocar_tema": {
        const tema = ["ciano", "natal", "virada"].includes(p.tema) ? p.tema : "ciano";
        const nomes = { ciano: "Ciano", natal: "Natal", virada: "Virada" };
        return { msg: `Visual alterado para ${nomes[tema]}.`, uiAction: { tema } };
      }

      case "ganho_operacao": {
        const valor = Number(p.valor) || 0;
        if (valor <= 0) return { msg: "Qual valor você ganhou nessa operação?" };
        window.SamuraCaixa.registrar(state, {
          tipo: "COMISSAO",
          valor,
          metodo,
          descricao: p.descricao || "Ganho da operação"
        });
        const r = window.SamuraCaixa.calcularResumo(state);
        return {
          msg: `Ganho de ${fmt(valor)} registrado no seu caixa.\nSaldo em dinheiro: ${fmt(r.saldo)}`
        };
      }

      case "passagem_entrada": {
        const valor = Number(p.valor) || 0;
        if (valor <= 0) return { msg: "Qual valor entrou na passagem?" };
        window.SamuraCaixa.entrarPassagem(state, valor);
        const r = window.SamuraCaixa.calcularResumo(state);
        const dica = simularPoderCompra(state, r.passagemAberto, true);
        return {
          msg: `Anotado: ${fmt(valor)} na passagem. Disponível agora: ${fmt(r.passagemAberto)}.${dica ? "\n" + dica : ""}`
        };
      }

      case "passagem_converter": {
        const itens = Array.isArray(p.itens) ? p.itens : [];
        const valorInf = Number(p.valor) || 0;
        const rAntes = window.SamuraCaixa.calcularResumo(state);

        if (!itens.length && valorInf <= 0) {
          state.pending = { tipo: "AGUARDANDO_COMPRA_PASSAGEM" };
          return { msg: `Você tem ${fmt(rAntes.passagemAberto)} na passagem. Quais produtos foram comprados?` };
        }

        const linhas = [];
        for (const i of itens) {
          const prod = window.SamuraEstoque.buscar(state, i.nome);
          const mult = (prod && window.SamuraEstoque.ehEmbalagem(i.unidade, prod)) ? prod.fatorCaixa : 1;
          const qtdUn = (Number(i.qtd) || 1) * mult;
          const precoUnit = prod && prod.precoUnit > 0
            ? prod.precoUnit
            : (valorInf > 0 && itens.length === 1 ? Math.round((valorInf / qtdUn) * 100) / 100 : 0);

          if (precoUnit <= 0) {
            state.pending = { tipo: "AGUARDANDO_VALOR_PASSAGEM", itens, metodo };
            return { msg: `Qual foi o valor total de ${i.qtd} ${i.nome}?` };
          }
          const sub = (valorInf > 0 && itens.length === 1) ? valorInf : Math.round(qtdUn * precoUnit * 100) / 100;
          window.SamuraCaixa.adicionarItemPassagem(state, {
            key: prod ? prod.key : window.SamuraEstoque.gerarChave(i.nome),
            nome: prod ? prod.nome : i.nome,
            qtd: qtdUn,
            unidade: prod ? prod.unidade : (i.unidade || "un"),
            precoUnit,
            subtotal: sub
          });
          linhas.push(`${qtdUn} ${prod ? prod.nome : i.nome} (${fmt(sub)})`);
        }

        const rDepois = window.SamuraCaixa.calcularResumo(state);
        let msg = `Separado no fluxo de entrega: ${linhas.join(", ")}.`;
        if (rDepois.passagemAberto > 0) {
          msg += `\nResta ${fmt(rDepois.passagemAberto)} na passagem.`;
        } else if (rDepois.passagemAberto === 0) {
          msg += `\nValor da passagem completado. Quando entregar ao dono, é só fechar a operação.`;
        } else {
          msg += `\nPassou ${fmt(Math.abs(rDepois.passagemAberto))} do valor recebido.`;
        }
        return { msg };
      }

      case "passagem_fechar": {
        const res = window.SamuraCaixa.fecharPassagem(state, false);
        if (!res) return { msg: "Não há passagem em aberto agora." };
        const itens = res.itensEntregues.length
          ? res.itensEntregues.map(i => `${i.qtd} ${i.nome}`).join(", ")
          : "sem produtos";
        let msg = `Fluxo entregue e operação fechada (${itens}).\nRecebido: ${fmt(res.recebido)} | Convertido: ${fmt(res.gasto)}`;
        if (res.troco > 0) msg += `\nTroco devolvido: ${fmt(res.troco)}`;
        if (res.diferenca > 0) msg += `\nDiferença a receber: ${fmt(res.diferenca)}`;
        return { msg };
      }

      case "passagem_resumo": {
        const r = window.SamuraCaixa.calcularResumo(state);
        if (r.passagemRecebida === 0 && r.passagemDevolvida === 0) {
          return { msg: "Nenhuma passagem aberta no momento." };
        }
        const itens = state.passagemAtual?.itens || [];
        const lote = itens.length ? "\nNo lote: " + itens.map(i => `${i.qtd} ${i.nome}`).join(", ") : "";
        return {
          msg: `Passagem atual:\nRecebido: ${fmt(r.passagemRecebida)}\nConvertido: ${fmt(r.passagemDevolvida)}\nResta: ${fmt(r.passagemAberto)}${lote}`
        };
      }

      case "passagem_zerar": {
        window.SamuraCaixa.cancelarPassagem(state);
        return { msg: "Passagem zerada." };
      }

      case "simular_compra": {
        const r = window.SamuraCaixa.calcularResumo(state);
        const orc = (Number(p.orcamento) || 0) > 0 ? Number(p.orcamento) : r.passagemAberto;
        return { msg: simularPoderCompra(state, orc, false) };
      }

      case "venda": {
        const itens = Array.isArray(p.itens) ? p.itens : [];
        let valorFinal = Number(p.valor) || 0;

        if (valorFinal > 0 && p.ehUnitario && itens.length) {
          const totalUn = itens.reduce((acc, i) => {
            const prod = window.SamuraEstoque.buscar(state, i.nome);
            const mult = (prod && window.SamuraEstoque.ehEmbalagem(i.unidade, prod)) ? prod.fatorCaixa : 1;
            return acc + ((Number(i.qtd) || 0) * mult);
          }, 0);
          valorFinal = Math.round(valorFinal * totalUn * 100) / 100;
        }

        if (valorFinal <= 0 && itens.length) {
          const somaCat = calcularValorCatalogo(state, itens);
          if (somaCat > 0) valorFinal = somaCat;
        }

        const desc = itens.length
          ? itens.map(i => `${i.qtd}${i.unidade ? " " + i.unidade : ""} ${i.nome}`).join(", ")
          : (p.descricao || "Venda");

        if (valorFinal <= 0) {
          state.pending = { tipo: "AGUARDANDO_VALOR_VENDA", itens, desc, metodo };
          return { msg: `Qual foi o valor da venda de ${desc}?` };
        }

        const baixas = [];
        for (const i of itens) {
          const res = window.SamuraEstoque.movimentar(state, i.nome, -(Number(i.qtd) || 0), i.unidade || "");
          if (res) baixas.push(`${res.prod.nome}: restam ${window.SamuraEstoque.formatarSaldo(res.prod)}`);
        }

        window.SamuraCaixa.registrar(state, { tipo: "VENDA", valor: valorFinal, metodo, descricao: desc });
        const r = window.SamuraCaixa.calcularResumo(state);
        let msg = `Venda registrada: ${fmt(valorFinal)} (${metodo.toLowerCase()}) — ${desc}.`;
        if (baixas.length) msg += `\n${baixas.join("\n")}`;
        msg += `\nSaldo: ${fmt(r.saldo)} | Em estoque: ${fmt(r.valorEmEstoque)}`;
        return { msg };
      }

      // Entrada de estoque próprio SEM descontar do dinheiro em caixa (ex: estoque que já tinha ou conferência)
      case "entrada_estoque": {
        const itens = Array.isArray(p.itens) ? p.itens : [];
        if (!itens.length) {
          state.pending = { tipo: "AGUARDANDO_ENTRADA_ESTOQUE" };
          return { msg: "Quais produtos entraram no seu estoque?" };
        }
        const valorInf = Number(p.valor) || 0;
        const valorFinal = valorInf > 0 ? valorInf : calcularValorCatalogo(state, itens);
        const linhas = [];
        for (const i of itens) {
          const res = window.SamuraEstoque.movimentar(state, i.nome, Number(i.qtd) || 0, i.unidade || "");
          if (res) linhas.push(`${res.prod.nome}: ${window.SamuraEstoque.formatarSaldo(res.prod)}`);
        }
        const desc = `Entrada estoque: ${itens.map(i => `${i.qtd} ${i.nome}`).join(", ")}`;
        window.SamuraCaixa.registrar(state, {
          tipo: "ENTRADA_ESTOQUE",
          valor: valorFinal,
          metodo: "ESTOQUE",
          descricao: desc
        });
        const r = window.SamuraCaixa.calcularResumo(state);
        return {
          msg: `Entrada no estoque registrada (${fmt(valorFinal)}):\n${linhas.join("\n")}\nTotal em estoque no caixa: ${fmt(r.valorEmEstoque)}`
        };
      }

      // Compra para estoque próprio (usa valor falado OU puxa automático do catálogo, abate do Saldo e soma no Valor em Estoque)
      case "compra": {
        const itens = Array.isArray(p.itens) ? p.itens : [];
        if (!itens.length) {
          state.pending = { tipo: "AGUARDANDO_COMPRA" };
          return { msg: "Quais produtos você comprou para o seu estoque?" };
        }
        const valorInf = Number(p.valor) || 0;
        const valorFinal = valorInf > 0 ? valorInf : calcularValorCatalogo(state, itens);
        const linhas = [];
        for (const i of itens) {
          const res = window.SamuraEstoque.movimentar(state, i.nome, Number(i.qtd) || 0, i.unidade || "");
          if (res) linhas.push(`${res.prod.nome}: ${window.SamuraEstoque.formatarSaldo(res.prod)}`);
        }
        const desc = `Compra estoque: ${itens.map(i => `${i.qtd} ${i.nome}`).join(", ")}`;
        if (valorFinal > 0) {
          window.SamuraCaixa.registrar(state, { tipo: "COMPRA", valor: valorFinal, metodo, descricao: desc });
        } else {
          window.SamuraCaixa.registrar(state, { tipo: "ENTRADA_ESTOQUE", valor: 0, metodo: "ESTOQUE", descricao: desc });
        }
        const r = window.SamuraCaixa.calcularResumo(state);
        return {
          msg: `Compra para seu estoque registrada (${fmt(valorFinal)}):\n${linhas.join("\n")}\nSaldo em dinheiro: ${fmt(r.saldo)} | Valor em estoque: ${fmt(r.valorEmEstoque)}`
        };
      }

      case "sangria": {
        const valor = Number(p.valor) || 0;
        if (valor <= 0) return { msg: "Qual foi o valor da saída?" };
        window.SamuraCaixa.registrar(state, { tipo: "SANGRIA", valor, metodo, descricao: p.descricao || "Saída" });
        const r = window.SamuraCaixa.calcularResumo(state);
        return { msg: `Saída de ${fmt(valor)} registrada. Saldo agora: ${fmt(r.saldo)}.` };
      }

      case "caixa_abrir": {
        const valor = Number(p.valor) || 0;
        window.SamuraCaixa.abrir(state, valor);
        return { msg: valor > 0 ? `Caixa aberto com ${fmt(valor)}. Bom trabalho!` : "Caixa aberto. Bom trabalho!" };
      }

      case "caixa_fechar": {
        const balanco = window.SamuraCaixa.fecharComBalanco(state);
        const r = window.SamuraCaixa.calcularResumo(state);
        return { msg: `Caixa fechado.\nSaldo em dinheiro: ${fmt(r.saldo)}\nValor em estoque: ${fmt(r.valorEmEstoque)}\nGiro de passagem entregue: ${fmt(r.totalMovimentadoPassagem)}` };
      }

      case "caixa_resumo": {
        const r = window.SamuraCaixa.calcularResumo(state);
        const psg = r.passagemAberto > 0 ? `\nPassagem aberta: ${fmt(r.passagemAberto)}` : "";
        return {
          msg: `Saldo em dinheiro: ${fmt(r.saldo)}\nValor em estoque: ${fmt(r.valorEmEstoque)}\nVendas e ganhos: ${fmt(r.entradas)} | Saídas: ${fmt(r.saidas)}${psg}\nGiro entregue: ${fmt(r.totalMovimentadoPassagem)}`
        };
      }

      case "caixa_zerar": {
        const produtosSalvos = p.tudo ? {} : (state.estoque || {});
        const novo = window.SamuraVault.reset();
        novo.estoque = produtosSalvos;
        window.SamuraVault.save(novo);
        return { msg: p.tudo ? "Tudo zerado." : "Caixa zerado. Seus produtos continuam salvos.", newState: novo };
      }

      case "meta_definir": {
        const valor = Number(p.valor) || 0;
        if (valor <= 0) return { msg: "Qual valor você quer definir como meta do dia?" };
        state.metaDiaria = valor;
        return { msg: `Meta do dia definida em ${fmt(valor)}.` };
      }

      case "estoque_ver": {
        const lista = window.SamuraEstoque.listar(state);
        if (!lista.length) return { msg: "Nenhum produto cadastrado ainda." };
        const r = window.SamuraCaixa.calcularResumo(state);
        return {
          msg: lista.map(i => `${i.nome}: ${window.SamuraEstoque.formatarSaldo(i)}${i.precoUnit > 0 ? ` (${fmt(i.precoUnit)})` : ""}`).join("\n") + `\n\nTotal em estoque: ${fmt(r.valorEmEstoque)}`
        };
      }

      case "estoque_alertas": {
        const baixos = window.SamuraEstoque.alertasBaixo(state);
        return {
          msg: baixos.length
            ? "Itens acabando:\n" + baixos.map(i => `${i.nome}: ${window.SamuraEstoque.formatarSaldo(i)}`).join("\n")
            : "Estoque em dia, nada perto de acabar."
        };
      }

      case "estoque_cadastrar": {
        if (!p.nome) return { msg: "Qual o nome do produto?" };
        const item = window.SamuraEstoque.cadastrar(state, {
          nome: p.nome,
          unidade: p.unidade || "un",
          embalagem: p.embalagem || "caixa",
          fatorCaixa: Number(p.fatorCaixa) || 1,
          precoUnit: Number(p.precoUnit) || 0,
          qtd: Number(p.qtd) || 0,
          tipoQtd: p.tipoQtd || "unidade",
          minimo: Number(p.minimo) || 5,
          somar: false
        });
        return { msg: `Produto salvo: ${item.nome} por ${fmt(item.precoUnit)}.` };
      }

      case "estoque_zerar": {
        if (p.apagar) {
          window.SamuraEstoque.apagarTudo(state);
          return { msg: "Todos os produtos foram apagados." };
        }
        window.SamuraEstoque.zerarQuantidades(state);
        return { msg: "Quantidades zeradas. Os produtos e preços continuam cadastrados." };
      }

      case "historico_zerar": {
        state.movimentacoes = [];
        state.passagens = [];
        state.chat = [];
        state.pending = null;
        return { msg: "Histórico limpo. Seus produtos continuam salvos." };
      }

      default:
        return { msg: null };
    }
  }

  return { executar, simularPoderCompra, calcularValorCatalogo };
})();
