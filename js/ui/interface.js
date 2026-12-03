(() => {
  const $ = (id) => document.getElementById(id);
  const fmt = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  let nomeAtual = "";
  let etapaAtual = 0;

  function obterEtapas() {
    const saudacao = nomeAtual ? `Olá, ${nomeAtual}! Seja bem-vindo.` : "Olá, seja bem-vindo!";
    return [
      {
        titulo: "Início · Boas-vindas",
        texto: `${saudacao} Eu sou o SamuraBot e vou acompanhar o seu giro aqui no AtendFluxo.`,
        fala: `${saudacao} Seja bem-vindo ao AtendFluxo. Eu sou o SamuraBot e vou acompanhar o seu giro.`,
        expr: "expr-feliz",
        botao: "Continuar"
      },
      {
        titulo: "Meio · Fluxo vivo",
        texto: "Com o caixa aberto, suas vendas, o estoque e o dinheiro de passagem caminham sincronizados — sem conta perdida.",
        fala: "Com o caixa aberto, suas vendas, o estoque e o dinheiro de passagem caminham sincronizados.",
        expr: "expr-focado",
        botao: "Continuar"
      },
      {
        titulo: "Fim · Hora de girar",
        texto: "Tudo pronto. Toque no menu lá em cima para abrir o caixa do dia e liberar a operação completa.",
        fala: "Tudo pronto. Toque no menu lá em cima para abrir o caixa do dia e começar.",
        expr: "expr-apontando",
        botao: "Abrir menu ☰"
      }
    ];
  }

  function aplicarExpressao(expr) {
    const mapa = { "expr-feliz": "feliz", "expr-focado": "focado", "expr-apontando": "apontando", "expr-piscar": "piscar" };
    if (window.SamuraAvatar) window.SamuraAvatar.setExpressao(mapa[expr] || "feliz");
  }

  function renderGuia(comVoz = false) {
    const etapas = obterEtapas();
    const e = etapas[etapaAtual];
    $("guide-title").textContent = e.titulo;
    $("guide-text").textContent = e.texto;
    $("guide-dots").innerHTML = etapas.map((_, idx) => `<span class="g-dot ${idx === etapaAtual ? "active" : ""}"></span>`).join("");

    const btnPrev = $("btn-guide-prev");
    const btnNext = $("btn-guide-next");
    btnPrev.classList.toggle("hidden", etapaAtual === 0);
    btnNext.textContent = e.botao;

    aplicarExpressao(e.expr);

    // No fim do fluxo, destaca o ☰ do topo acompanhando o olhar do avatar
    const ehFim = etapaAtual === etapas.length - 1;
    $("btn-menu").classList.toggle("pulse-guide", ehFim);

    if (comVoz && window.SamuraVoz) {
      window.SamuraVoz.falar(e.fala);
    }
  }

  function mostrarBalanco(b) {
    if (!b) return;
    $("balanco-title").textContent = `Balanço · ${b.data}`;
    const movsHtml = (b.movimentacoes || []).length
      ? `<div class="menu-label" style="margin-top:6px;">Registros do expediente (${b.qtdMovimentacoes})</div>` +
        b.movimentacoes.slice(0, 12).map(m =>
          `<div class="list-item"><div class="item-info"><strong>${esc(m.descricao)}</strong><small>${esc(m.hora)}</small></div><strong>${fmt(m.valor)}</strong></div>`
        ).join("")
      : `<div class="balanco-badge">Nenhuma movimentação registrada neste expediente.</div>`;

    $("balanco-body").innerHTML = `
      <div class="balanco-badge">Abertura: ${esc(b.abertoEm)} · Fechamento: ${esc(b.fechadoEm)}</div>
      <div class="balanco-row"><span>Fundo inicial</span><strong>${fmt(b.valorInicial)}</strong></div>
      <div class="balanco-row"><span>Vendas e ganhos</span><strong class="pos">+${fmt(b.entradas)}</strong></div>
      <div class="balanco-row"><span>Saídas e compras</span><strong class="neg">-${fmt(b.saidas)}</strong></div>
      <div class="balanco-row"><span>Saldo final em caixa</span><strong>${fmt(b.saldo)}</strong></div>
      <div class="balanco-row"><span>Valor em estoque</span><strong class="pos">${fmt(b.valorEmEstoque)}</strong></div>
      <div class="balanco-row"><span>Giro de passagem entregue</span><strong>${b.totalFechadas} (${fmt(b.totalMovimentadoPassagem)})</strong></div>
      <div class="methods-grid" style="margin-top:4px;">
        <div class="method-pill"><span>Pix</span><strong>${fmt(b.metodos?.PIX)}</strong></div>
        <div class="method-pill"><span>Dinheiro</span><strong>${fmt(b.metodos?.DINHEIRO)}</strong></div>
        <div class="method-pill"><span>Cartão</span><strong>${fmt(b.metodos?.CARTAO)}</strong></div>
        <div class="method-pill"><span>Fiado</span><strong>${fmt(b.metodos?.FIADO)}</strong></div>
      </div>
      ${movsHtml}
    `;
    $("balanco-modal").classList.remove("hidden");
  }

  function renderAll(state) {
    const r = window.SamuraCaixa.calcularResumo(state);
    const psg = state.passagemAtual || { recebido: 0, gasto: 0, itens: [] };
    const aberto = Boolean(state.caixaAberto);

    $("view-recepcao").classList.toggle("hidden", aberto);
    $("workspace-ativo").classList.toggle("hidden", !aberto);
    if (aberto) $("btn-menu").classList.remove("pulse-guide");

    const pill = $("status-caixa");
    pill.textContent = aberto ? "Aberto" : "Fechado";
    pill.className = aberto ? "pill pill-open" : "pill pill-closed";

    $("menu-status-txt").textContent = aberto ? "Caixa aberto agora" : "Caixa fechado";
    $("menu-box-abrir").classList.toggle("hidden", aberto);
    $("menu-box-fechar").classList.toggle("hidden", !aberto);

    const hist = state.historicoCaixas || [];
    $("caixas-history-count").textContent = String(hist.length);
    $("caixas-history-list").innerHTML = hist.length
      ? hist.map(h => `
          <button type="button" class="history-item" data-balanco-id="${esc(h.id)}">
            <div>
              <strong>${esc(h.data)}</strong>
              <small>${esc(h.abertoEm)} → ${esc(h.fechadoEm)} · ${h.qtdMovimentacoes} mov.</small>
            </div>
            <span class="history-val">${fmt(h.saldo)}</span>
          </button>`).join("")
      : `<small style="color:var(--text-muted);font-size:0.76rem;">Nenhum caixa fechado ainda. Ao encerrar um expediente, o balanço aparece aqui.</small>`;

    $("psg-box-recebido").textContent = fmt(r.passagemRecebida);
    $("psg-box-gasto").textContent = fmt(r.passagemDevolvida);
    $("psg-box-restante").textContent = fmt(r.passagemAberto);
    $("psg-box-restante").className = r.passagemAberto >= 0 ? "pos" : "neg";

    const produtos = window.SamuraEstoque.listar(state);
    const grid = $("psg-catalog-grid");
    if (produtos.length) {
      grid.innerHTML = produtos.map(p => {
        const cabe = p.precoUnit > 0 ? Math.floor(Math.max(0, r.passagemAberto) / p.precoUnit) : 0;
        const semGrana = p.precoUnit > 0 && r.passagemAberto < p.precoUnit;
        return `<button type="button" class="buy-card ${semGrana ? "cant-afford" : ""}" data-buy-key="${esc(p.key)}"><strong>${esc(p.nome)}</strong><span class="buy-price">${p.precoUnit > 0 ? fmt(p.precoUnit) : "Sem preço"}</span><span class="buy-cap">${p.precoUnit > 0 ? (cabe > 0 ? `Cabe até ${cabe} ${esc(p.unidade)}` : "Saldo insuficiente") : "Definir preço"}</span></button>`;
      }).join("");
    } else {
      grid.innerHTML = `<div class="list-item" style="grid-column:1/-1;"><small>Cadastre seus produtos na aba Estoque para comprar com um toque aqui.</small></div>`;
    }

    $("psg-lote-list").innerHTML = psg.itens.length
      ? psg.itens.map(i => `<div class="list-item"><div class="item-info"><strong>${i.qtd}x ${esc(i.nome)}</strong><small>${fmt(i.precoUnit)}/${esc(i.unidade)} · ${fmt(i.subtotal)}</small></div><button type="button" class="btn-mini danger" data-rm-psg="${esc(i.key)}">-1</button></div>`).join("")
      : `<div class="list-item"><small>Toque nos produtos acima para montar a entrega.</small></div>`;

    $("val-saldo").textContent = fmt(r.saldo);
    $("val-saldo").className = "metric-value " + (r.saldo >= 0 ? "" : "neg");
    $("val-estoque").textContent = fmt(r.valorEmEstoque);
    $("val-entradas").textContent = fmt(r.entradas);
    $("val-saidas").textContent = fmt(r.saidas);
    $("val-psg-disp").textContent = fmt(r.passagemAberto);
    $("val-psg-fechadas").textContent = r.totalFechadas > 0 ? `${r.totalFechadas} (${fmt(r.totalMovimentadoPassagem)})` : "0";

    $("m-pix").textContent = fmt(r.metodos.PIX);
    $("m-dinheiro").textContent = fmt(r.metodos.DINHEIRO);
    $("m-cartao").textContent = fmt(r.metodos.CARTAO);
    $("m-fiado").textContent = fmt(r.metodos.FIADO);

    if (state.metaDiaria > 0) {
      const pct = Math.min(100, Math.round((r.entradas / state.metaDiaria) * 100));
      $("meta-text").textContent = `${fmt(r.entradas)} / ${fmt(state.metaDiaria)} (${pct}%)`;
      $("meta-bar").style.width = pct + "%";
    } else {
      $("meta-text").textContent = `${fmt(r.entradas)} / Sem meta`;
      $("meta-bar").style.width = "0%";
    }

    $("movs-list").innerHTML = (state.movimentacoes || []).length
      ? state.movimentacoes.map(m => {
          const isNeutro = String(m.tipo).startsWith("PASSAGEM") || m.tipo === "ENTRADA_ESTOQUE";
          const isPos = (m.tipo === "VENDA" || m.tipo === "SUPRIMENTO" || m.tipo === "COMISSAO");
          const cls = isNeutro ? "psg-tag" : (isPos ? "pos" : "neg");
          const sinal = isNeutro ? "" : (isPos ? "+" : "-");
          return `<div class="list-item"><div class="item-info"><strong>${esc(m.descricao)}</strong><small>${esc(m.hora)}</small></div><strong class="${cls}">${sinal}${fmt(m.valor)}</strong></div>`;
        }).join("")
      : `<div class="list-item"><small>Nenhuma movimentação ainda.</small></div>`;

    $("st-count").textContent = `${produtos.length} ${produtos.length === 1 ? "item" : "itens"}`;
    $("stock-list").innerHTML = produtos.length
      ? produtos.map(p => {
          const baixo = p.qtdUnidades <= p.minimo;
          return `<div class="list-item ${baixo ? "low-stock" : ""}"><div class="item-info"><strong>${esc(p.nome)}</strong><small>${esc(window.SamuraEstoque.formatarSaldo(p))} · ${fmt(p.precoUnit)}/${esc(p.unidade)}</small></div><div class="item-actions"><button class="btn-mini" data-act="add-un" data-key="${esc(p.key)}">+1</button><button class="btn-mini" data-act="edit" data-key="${esc(p.key)}">Editar</button><button class="btn-mini danger" data-act="del" data-key="${esc(p.key)}">✕</button></div></div>`;
        }).join("")
      : `<div class="list-item"><small>Cadastre seu primeiro produto acima.</small></div>`;

    const feed = $("chat-feed");
    feed.innerHTML = (state.chat || []).map(c =>
      `<div class="msg ${c.role === "user" ? "msg-user" : "msg-bot"}"><span class="msg-text">${esc(c.text.trim())}</span><span class="msg-time">${esc(c.hora || "")}</span></div>`
    ).join("");
    feed.scrollTop = feed.scrollHeight;

    if (window.SamuraAvatar) window.SamuraAvatar.init($("avatar-canvas"));
    if (window.SamuraVoz) window.SamuraVoz.atualizarBotoes();
  }

  function trocarAba(viewName) {
    document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.view === viewName));
    document.querySelectorAll("#workspace-ativo .view-panel").forEach(p => p.classList.add("hidden"));
    const alvo = $(`view-${viewName}`);
    if (alvo) alvo.classList.remove("hidden");
  }

  function abrirMenuLateral() {
    $("btn-menu").classList.remove("pulse-guide");
    $("side-drawer").classList.remove("hidden");
  }

  function fecharMenuLateral() {
    $("side-drawer").classList.add("hidden");
  }

  function executarFechamentoCaixa() {
    const state = window.SamuraVault.load();
    if (!state.caixaAberto) return;
    const balanco = window.SamuraCaixa.fecharComBalanco(state);
    window.SamuraVault.save(state);
    fecharMenuLateral();
    etapaAtual = 0;
    renderAll(state);
    renderGuia(false);
    mostrarBalanco(balanco);
    if (window.SamuraVoz) {
      window.SamuraVoz.falar(`Caixa fechado e balanço diário salvo. Saldo final de ${fmt(balanco.saldo)}.`);
    }
  }

  function abrirApp(veioDoLogin = false) {
    const s = window.SamuraIdentity.sessaoAtual();
    if (!s) return;
    nomeAtual = s.nome;
    etapaAtual = 0;
    $("auth-screen").classList.add("hidden");
    $("app-shell").classList.remove("hidden");
    $("menu-user").textContent = s.nome;
    $("recepcao-boasvindas").textContent = `Olá, ${s.nome}!`;
    window.SamuraCamaleao.aplicarTema(window.SamuraCamaleao.detectarSazonal());
    if (window.SamuraVoz) window.SamuraVoz.atualizarBotoes();

    const state = window.SamuraVault.load();
    if (!state.chat || state.chat.length === 0) {
      state.chat = [{
        role: "bot",
        text: `Caixa pronto, ${s.nome}! Pode mandar suas vendas, ganhos, entradas de estoque ou passagens.`,
        hora: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
      }];
      window.SamuraVault.save(state);
    }

    renderAll(state);
    if (!state.caixaAberto) {
      // Se veio do clique de login, já tem gesto do usuário e fala imediatamente
      renderGuia(veioDoLogin);
      if (!veioDoLogin) {
        // Na reabertura direta, tenta falar e garante a fala no primeiro toque se o navegador bloquear áudio automático
        renderGuia(true);
      }
    }
  }

  // Alternar entre Entrar e Cadastrar
  function setAuthMode(mode) {
    const isSignup = mode === "signup";
    $("auth-form").dataset.mode = isSignup ? "signup" : "login";
    $("tab-auth-login").classList.toggle("active", !isSignup);
    $("tab-auth-signup").classList.toggle("active", isSignup);
    $("signup-confirm-wrap").classList.toggle("hidden", !isSignup);
    $("auth-pin-confirm").required = isSignup;
    $("btn-auth-submit").textContent = isSignup ? "Criar cadastro" : "Entrar";
    $("auth-msg").textContent = "";
    $("auth-helper").textContent = isSignup
      ? "Crie seu usuário e PIN para isolar seu caixa, estoque e histórico."
      : "Acesse sua conta com usuário e PIN validado. Ainda não tem conta? Toque em Cadastrar.";
  }

  $("tab-auth-login").addEventListener("click", () => setAuthMode("login"));
  $("tab-auth-signup").addEventListener("click", () => setAuthMode("signup"));

  // Acesso e Cadastro validados
  $("auth-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const mode = $("auth-form").dataset.mode || "login";
    const usuario = $("auth-user").value;
    const pin = $("auth-pin").value;
    const confirmPin = $("auth-pin-confirm").value;

    $("btn-auth-submit").disabled = true;
    const res = mode === "signup"
      ? await window.SamuraIdentity.cadastrar(usuario, pin, confirmPin)
      : await window.SamuraIdentity.entrar(usuario, pin);
    $("btn-auth-submit").disabled = false;

    if (!res.ok) {
      $("auth-msg").textContent = res.msg;
      return;
    }
    $("auth-msg").textContent = "";
    $("auth-pin").value = "";
    $("auth-pin-confirm").value = "";
    abrirApp(true);
  });


  // Rastreamento natural do olhar ao tocar ou mover na recepção
  const recEl = $("view-recepcao");
  if (recEl) {
    const seguirOlhar = (clientX, clientY) => {
      const av = $("bot-avatar");
      if (!av || !window.SamuraAvatar) return;
      const rect = av.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      window.SamuraAvatar.olharPara((clientX - cx) / 140, (clientY - cy) / 140);
    };
    recEl.addEventListener("pointermove", (e) => seguirOlhar(e.clientX, e.clientY));
    recEl.addEventListener("touchmove", (e) => {
      if (e.touches && e.touches[0]) seguirOlhar(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
  }

  // Interação direta com o rosto (piscadinha + fala da etapa atual)
  $("bot-avatar").addEventListener("click", () => {
    const etapas = obterEtapas();
    const atual = etapas[etapaAtual];
    aplicarExpressao("expr-piscar");
    if (window.SamuraVoz) window.SamuraVoz.falar(atual.fala);
    setTimeout(() => aplicarExpressao(atual.expr), 480);
  });

  // Controle de voz (na recepção e no menu lateral)
  const toggleVoz = () => {
    if (!window.SamuraVoz) return;
    const ligou = window.SamuraVoz.alternar();
    if (ligou) window.SamuraVoz.falar("Voz ativada.");
  };
  $("btn-voz-toggle").addEventListener("click", toggleVoz);
  $("btn-voz-menu").addEventListener("click", toggleVoz);

  // Fluxo linear Início → Meio → Fim (sem loop infinito)
  $("btn-guide-next").addEventListener("click", () => {
    const etapas = obterEtapas();
    if (etapaAtual < etapas.length - 1) {
      etapaAtual++;
      renderGuia(true);
    } else {
      if (window.SamuraVoz) window.SamuraVoz.parar();
      abrirMenuLateral();
    }
  });

  $("btn-guide-prev").addEventListener("click", () => {
    if (etapaAtual > 0) {
      etapaAtual--;
      renderGuia(true);
    }
  });

  // Expansão Lateral
  $("btn-menu").addEventListener("click", abrirMenuLateral);
  $("btn-menu-close").addEventListener("click", fecharMenuLateral);
  $("side-drawer").addEventListener("click", (e) => {
    if (e.target === $("side-drawer")) fecharMenuLateral();
  });

  $("btn-tema-unico").addEventListener("click", () => {
    const tema = window.SamuraCamaleao.proximoTema();
    if (window.SamuraVoz) window.SamuraVoz.falar(`Tema ${tema.nome}.`);
  });

  $("btn-abrir-caixa").addEventListener("click", () => {
    const fundo = parseFloat($("menu-fundo-inicial").value) || 0;
    const state = window.SamuraVault.load();
    window.SamuraCaixa.abrir(state, fundo);
    const hora = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    const msgAbertura = fundo > 0
      ? `Caixa aberto com fundo inicial de ${fmt(fundo)}. Bom expediente!`
      : `Caixa aberto! Bom expediente!`;
    state.chat = [{ role: "bot", text: msgAbertura, hora }];
    window.SamuraVault.save(state);
    $("menu-fundo-inicial").value = "";
    fecharMenuLateral();
    trocarAba("operar");
    renderAll(state);
    if (window.SamuraVoz) window.SamuraVoz.falar(msgAbertura);
  });

  $("btn-fechar-caixa").addEventListener("click", executarFechamentoCaixa);
  $("btn-fechar-caixa-tab").addEventListener("click", executarFechamentoCaixa);

  $("caixas-history-list").addEventListener("click", (e) => {
    const item = e.target.closest("button[data-balanco-id]");
    if (!item) return;
    const state = window.SamuraVault.load();
    const encontrado = (state.historicoCaixas || []).find(h => h.id === item.dataset.balancoId);
    if (encontrado) {
      fecharMenuLateral();
      mostrarBalanco(encontrado);
    }
  });

  $("btn-balanco-close").addEventListener("click", () => $("balanco-modal").classList.add("hidden"));
  $("balanco-modal").addEventListener("click", (e) => {
    if (e.target === $("balanco-modal")) $("balanco-modal").classList.add("hidden");
  });

  $("btn-logout").addEventListener("click", () => {
    if (window.SamuraVoz) window.SamuraVoz.parar();
    window.SamuraIdentity.sair();
    fecharMenuLateral();
    $("app-shell").classList.add("hidden");
    $("auth-screen").classList.remove("hidden");
    $("auth-pin").value = "";
  });

  // Navegação inferior
  document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.addEventListener("click", () => trocarAba(btn.dataset.view));
  });

  // Passagem
  $("psg-entrada-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const val = parseFloat($("psg-valor-input").value) || 0;
    if (val <= 0) return;
    const state = window.SamuraVault.load();
    window.SamuraCaixa.entrarPassagem(state, val);
    window.SamuraVault.save(state);
    $("psg-valor-input").value = "";
    renderAll(state);
  });

  document.querySelectorAll(".psg-quick").forEach(btn => {
    btn.addEventListener("click", () => {
      const state = window.SamuraVault.load();
      window.SamuraCaixa.entrarPassagem(state, parseFloat(btn.dataset.add));
      window.SamuraVault.save(state);
      renderAll(state);
    });
  });

  $("psg-catalog-grid").addEventListener("click", (e) => {
    const card = e.target.closest(".buy-card[data-buy-key]");
    if (!card) return;
    const state = window.SamuraVault.load();
    const prod = window.SamuraEstoque.buscar(state, card.dataset.buyKey);
    if (!prod || prod.precoUnit <= 0) return;
    window.SamuraCaixa.adicionarItemPassagem(state, {
      key: prod.key,
      nome: prod.nome,
      qtd: 1,
      unidade: prod.unidade,
      precoUnit: prod.precoUnit
    });
    window.SamuraVault.save(state);
    renderAll(state);
  });

  $("psg-lote-list").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-rm-psg]");
    if (!btn) return;
    const state = window.SamuraVault.load();
    window.SamuraCaixa.removerItemPassagem(state, btn.dataset.rmPsg);
    window.SamuraVault.save(state);
    renderAll(state);
  });

  $("btn-psg-fechar").addEventListener("click", () => {
    const state = window.SamuraVault.load();
    const res = window.SamuraCaixa.fecharPassagem(state, false);
    if (!res) return;
    const hora = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    const texto = `Fluxo entregue e operação fechada.\nRecebido: ${fmt(res.recebido)} | Convertido: ${fmt(res.gasto)}${res.troco > 0 ? ` | Troco: ${fmt(res.troco)}` : ""}`;
    state.chat.push({ role: "bot", text: texto, hora });
    window.SamuraVault.save(state);
    renderAll(state);
    trocarAba("caixa");
    if (window.SamuraVoz) window.SamuraVoz.falar(`Passagem entregue e fechada. Convertido ${fmt(res.gasto)}.`);
  });

  $("btn-psg-cancelar").addEventListener("click", () => {
    const state = window.SamuraVault.load();
    window.SamuraCaixa.cancelarPassagem(state);
    window.SamuraVault.save(state);
    renderAll(state);
  });

  // Conversa (responde e fala em voz alta)
  $("chat-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const inp = $("chat-input");
    const val = inp.value.trim();
    if (!val) return;
    inp.value = "";
    const { resposta, state, uiAction } = await window.SamuraEngine.processar(val);
    renderAll(state);
    if (uiAction && uiAction.navegar) trocarAba(uiAction.navegar);
    if (uiAction && uiAction.tema) window.SamuraCamaleao.aplicarTema(uiAction.tema);
    if (uiAction && uiAction.mostrarBalanco) mostrarBalanco(uiAction.mostrarBalanco);
    if (window.SamuraVoz && resposta) {
      // Fala a primeira frase/resumo para ser ágil e natural no caixa
      const primeiraLinha = resposta.split("\n").slice(0, 2).join(". ");
      window.SamuraVoz.falar(primeiraLinha);
    }
  });

  // Estoque
  document.querySelectorAll(".st-preset").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".st-preset").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      $("st-fator").value = btn.dataset.fator;
      $("st-embalagem").value = btn.dataset.emb;
      $("st-unidade").value = btn.dataset.un;
    });
  });

  $("btn-st-mais").addEventListener("click", () => $("st-extra-fields").classList.toggle("hidden"));

  $("stock-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const state = window.SamuraVault.load();
    const item = window.SamuraEstoque.cadastrar(state, {
      nome: $("st-nome").value,
      unidade: $("st-unidade").value || "un",
      embalagem: $("st-embalagem").value || "un",
      fatorCaixa: parseInt($("st-fator").value, 10) || 1,
      precoUnit: parseFloat($("st-preco").value) || 0,
      qtd: parseInt($("st-qtd").value, 10) || 0,
      tipoQtd: $("st-tipo-qtd").value || "unidade",
      minimo: parseInt($("st-minimo").value, 10) || 5,
      somar: false
    });
    if (item) {
      window.SamuraVault.save(state);
      $("st-msg").textContent = `Salvo: ${item.nome} (${fmt(item.precoUnit)}).`;
      $("st-nome").value = "";
      $("st-preco").value = "";
      $("st-qtd").value = "0";
      renderAll(state);
      setTimeout(() => { $("st-msg").textContent = ""; }, 3000);
    }
  });

  $("btn-st-limpar").addEventListener("click", () => {
    $("st-nome").value = "";
    $("st-preco").value = "";
    $("st-qtd").value = "0";
    $("st-nome").focus();
  });

  $("btn-zerar-estoque").addEventListener("click", () => {
    const state = window.SamuraVault.load();
    window.SamuraEstoque.zerarQuantidades(state);
    window.SamuraVault.save(state);
    renderAll(state);
  });

  $("stock-list").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const { act, key } = btn.dataset;
    const state = window.SamuraVault.load();
    const prod = window.SamuraEstoque.buscar(state, key);
    if (!prod) return;

    if (act === "add-un") {
      window.SamuraEstoque.movimentar(state, prod.key, 1, prod.unidade);
      window.SamuraVault.save(state);
      renderAll(state);
    } else if (act === "edit") {
      $("st-nome").value = prod.nome;
      $("st-preco").value = prod.precoUnit;
      $("st-qtd").value = prod.qtdUnidades;
      $("st-unidade").value = prod.unidade;
      $("st-embalagem").value = prod.embalagem;
      $("st-fator").value = prod.fatorCaixa;
      $("st-minimo").value = prod.minimo;
      $("st-nome").focus();
    } else if (act === "del") {
      window.SamuraEstoque.remover(state, prod.key);
      window.SamuraVault.save(state);
      renderAll(state);
    }
  });

  window.SamuraCamaleao.aplicarTema(window.SamuraCamaleao.detectarSazonal());
  if (window.SamuraIdentity.sessaoAtual()) abrirApp(false);
})();
