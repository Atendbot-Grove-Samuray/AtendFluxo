// Ponte para LLM Local Real (Ollama ou servidor OpenAI/llama.cpp local)
window.SamuraLLM = (() => {
  const CFG_KEY = "sb_llm_cfg_v2";

  function getConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem(CFG_KEY) || "{}");
      return {
        enabled: Boolean(saved.enabled),
        endpoint: (saved.endpoint || "http://127.0.0.1:11434").replace(/\/+$/, ""),
        model: saved.model || "qwen2.5:0.5b"
      };
    } catch {
      return { enabled: false, endpoint: "http://127.0.0.1:11434", model: "qwen2.5:0.5b" };
    }
  }

  function saveConfig(cfg) {
    const clean = {
      enabled: Boolean(cfg.enabled),
      endpoint: String(cfg.endpoint || "http://127.0.0.1:11434").trim().replace(/\/+$/, ""),
      model: String(cfg.model || "qwen2.5:0.5b").trim()
    };
    localStorage.setItem(CFG_KEY, JSON.stringify(clean));
    return clean;
  }

  async function testarConexao(endpoint) {
    const base = String(endpoint || "").trim().replace(/\/+$/, "");
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      // Tenta API Ollama (/api/tags)
      const res = await fetch(`${base}/api/tags`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        const modelos = (data.models || []).map(m => m.name);
        const preferido = modelos.find(m => /qwen|llama/i.test(m)) || modelos[0] || "qwen2.5:0.5b";
        return { ok: true, tipo: "ollama", model: preferido, modelos };
      }
    } catch (_) {
      clearTimeout(timer);
    }

    // Tenta servidor llama.cpp / OpenAI-compatible (/v1/models)
    const ctrl2 = new AbortController();
    const timer2 = setTimeout(() => ctrl2.abort(), 5000);
    try {
      const res2 = await fetch(`${base}/v1/models`, { signal: ctrl2.signal });
      clearTimeout(timer2);
      if (res2.ok) {
        const data2 = await res2.json();
        const modelos = (data2.data || []).map(m => m.id);
        return { ok: true, tipo: "openai", model: modelos[0] || "local-model", modelos };
      }
    } catch (_) {
      clearTimeout(timer2);
    }

    return { ok: false, erro: "Sem resposta. Verifique se o Ollama está rodando com OLLAMA_ORIGINS=\"*\"." };
  }

  function montarSystemPrompt(state) {
    const r = window.SamuraCaixa.calcularResumo(state);
    const produtos = window.SamuraEstoque.listar(state)
      .map(p => `${p.nome}(preco:${p.precoUnit}, qtd:${p.qtdUnidades} ${p.unidade})`)
      .join("; ") || "nenhum";

    return `Você é o cérebro operacional do SamuraBot em português do Brasil.
Você entende qualquer negócio e tem controle sobre as ferramentas do app.
NUNCA invente valores ou saldos. Use APENAS os dados reais abaixo e acione a ferramenta certa.

ESTADO REAL AGORA:
- Caixa: ${state.caixaAberto ? "ABERTO" : "FECHADO"} | Saldo: R$ ${r.saldo} | Lucro: R$ ${r.lucroLiquido}
- Passagem disponível p/ comprar estoque: R$ ${r.passagemAberto} | Convertido: R$ ${r.passagemDevolvida}
- Catálogo: ${produtos}

FERRAMENTAS DISPONÍVEIS (responda APENAS JSON válido):
{"acao":"<nome>","params":{...},"fala":"<resposta curta e natural em PT-BR>"}

Ações possíveis:
- "passagem_entrada": params {"valor":numero,"metodo":"DINHEIRO|PIX|CARTAO"} (ex: "500 de passagem", "recebi 100 pra comprar")
- "passagem_converter": params {"itens":[{"qtd":n,"unidade":"","nome":""}],"valor":0,"custo":0} (dinheiro da passagem vira estoque)
- "passagem_resumo": params {}
- "passagem_zerar": params {}
- "simular_compra": params {"orcamento":0} (calcula o que dá pra comprar)
- "venda": params {"itens":[{"qtd":n,"unidade":"","nome":""}],"valor":0,"metodo":"DINHEIRO|PIX|CARTAO|FIADO"}
- "compra": params {"itens":[{"qtd":n,"unidade":"","nome":""}],"valor":0}
- "sangria": params {"valor":numero,"descricao":""}
- "caixa_abrir": params {"valor":0}
- "caixa_fechar": params {}
- "caixa_resumo": params {}
- "caixa_zerar": params {"tudo":false}
- "meta_definir": params {"valor":numero}
- "estoque_ver": params {}
- "estoque_alertas": params {}
- "estoque_cadastrar": params {"nome":"","precoUnit":0,"fatorCaixa":1,"qtd":0}
- "estoque_zerar": params {"apagar":false}
- "historico_zerar": params {}
- "navegar": params {"aba":"operar|estoque|caixa"}
- "conversar": params {} (use quando for conversa livre, saudação ou orientação de negócios)`;
  }

  function extrairJSON(texto) {
    const limpo = String(texto || "").replace(/```json|```/gi, "").trim();
    const inicio = limpo.indexOf("{");
    const fim = limpo.lastIndexOf("}");
    if (inicio === -1 || fim === -1) return null;
    try { return JSON.parse(limpo.slice(inicio, fim + 1)); }
    catch { return null; }
  }

  async function consultar(textoUsuario, state) {
    const cfg = getConfig();
    if (!cfg.enabled) return { ok: false, motivo: "desativado" };

    const historico = (state.chat || []).slice(-6).map(m => ({
      role: m.role === "user" ? "user" : "assistant",
      content: m.text
    }));

    const messages = [
      { role: "system", content: montarSystemPrompt(state) },
      ...historico,
      { role: "user", content: textoUsuario }
    ];

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 22000);

    try {
      const res = await fetch(`${cfg.endpoint}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ctrl.signal,
        body: JSON.stringify({
          model: cfg.model,
          messages,
          stream: false,
          format: "json",
          options: { temperature: 0.1 }
        })
      });
      clearTimeout(timer);

      if (!res.ok) return { ok: false, motivo: `HTTP ${res.status}` };
      const data = await res.json();
      const raw = data.message?.content || "";
      const parsed = extrairJSON(raw);
      if (!parsed || !parsed.acao) return { ok: false, motivo: "JSON inválido" };

      return {
        ok: true,
        acao: String(parsed.acao),
        params: parsed.params || {},
        fala: parsed.fala ? String(parsed.fala).trim() : ""
      };
    } catch (err) {
      clearTimeout(timer);
      return { ok: false, motivo: err.name === "AbortError" ? "timeout" : "offline" };
    }
  }

  return { getConfig, saveConfig, testarConexao, consultar };
})();
