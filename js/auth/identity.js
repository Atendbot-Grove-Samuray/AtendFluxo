window.SamuraIdentity = (() => {
  const USERS_KEY = "af_contas_v2";
  const SESSION_KEY = "af_sessao_v2";

  function normalizarUsuario(nome) {
    return String(nome || "")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "");
  }

  function limparContas() {
    try {
      const raw = localStorage.getItem(USERS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return (parsed && typeof parsed === "object") ? parsed : {};
    } catch {
      return {};
    }
  }

  function salvarContas(contas) {
    localStorage.setItem(USERS_KEY, JSON.stringify(contas));
  }

  function validarCredenciais(nomeRaw, pinRaw, confirmarPinRaw = null) {
    const nomeLimpo = String(nomeRaw || "").trim();
    const id = normalizarUsuario(nomeLimpo);
    const pin = String(pinRaw || "").trim();

    if (id.length < 2) {
      return { ok: false, msg: "Digite um nome de usuário válido (mínimo 2 caracteres)." };
    }
    if (!/^\d{4,12}$/.test(pin)) {
      return { ok: false, msg: "Use um PIN numérico de 4 a 12 dígitos." };
    }
    if (confirmarPinRaw !== null && pin !== String(confirmarPinRaw || "").trim()) {
      return { ok: false, msg: "A confirmação do PIN não confere." };
    }
    return { ok: true, id, nome: nomeLimpo, pin };
  }

  function gravarSessao(id, nome) {
    const sessao = { id, nome, desde: Date.now() };
    localStorage.setItem(SESSION_KEY, JSON.stringify(sessao));
    return sessao;
  }

  // Cria nova conta no AtendFluxo (valida duplicidade local e no banco)
  async function cadastrar(nomeRaw, pinRaw, confirmarPinRaw) {
    const v = validarCredenciais(nomeRaw, pinRaw, confirmarPinRaw);
    if (!v.ok) return v;

    const contas = limparContas();
    if (contas[v.id]) {
      return { ok: false, msg: "Esse usuário já possui cadastro. Use a aba Entrar." };
    }

    if (window.SamuraDB && window.SamuraDB.temNuvem()) {
      const check = await window.SamuraDB.buscarContaNuvem(v.id);
      if (check.ok && check.row) {
        return { ok: false, msg: "Esse usuário já existe no banco. Use a aba Entrar." };
      }
    }

    const salt = window.SamuraDB.gerarSalt(v.id);
    const pinHash = await window.SamuraDB.derivarChavePin(v.id, v.pin, salt);

    contas[v.id] = {
      id: v.id,
      nome: v.nome,
      pinSalt: salt,
      pinHash,
      criadoEm: new Date().toISOString()
    };
    salvarContas(contas);

    if (window.SamuraDB && window.SamuraDB.temNuvem()) {
      await window.SamuraDB.criarContaNuvem({
        usuarioId: v.id,
        nomeExibicao: v.nome,
        pinSalt: salt,
        pinHash,
        estadoInicial: null
      });
    }

    gravarSessao(v.id, v.nome);
    return { ok: true, id: v.id, nome: v.nome, modo: "cadastro" };
  }

  // Valida usuário e PIN contra o hash armazenado (local ou banco)
  async function entrar(nomeRaw, pinRaw) {
    const v = validarCredenciais(nomeRaw, pinRaw, null);
    if (!v.ok) return v;

    const contas = limparContas();
    let conta = contas[v.id];

    if (!conta && window.SamuraDB && window.SamuraDB.temNuvem()) {
      const remota = await window.SamuraDB.buscarContaNuvem(v.id);
      if (remota.ok && remota.row) {
        conta = {
          id: remota.row.usuario_id,
          nome: remota.row.nome_exibicao || v.nome,
          pinSalt: remota.row.pin_salt,
          pinHash: remota.row.pin_hash,
          criadoEm: remota.row.atualizado_em || new Date().toISOString()
        };
        contas[v.id] = conta;
        salvarContas(contas);
        if (remota.row.estado_json && window.SamuraVault) {
          window.SamuraVault.hidratarRemoto(v.id, remota.row.estado_json);
        }
      }
    }

    if (!conta) {
      return { ok: false, msg: "Usuário não encontrado. Cadastre-se na aba Cadastrar." };
    }

    const hashDigitado = await window.SamuraDB.derivarChavePin(v.id, v.pin, conta.pinSalt);
    if (hashDigitado !== conta.pinHash) {
      return { ok: false, msg: "PIN incorreto para este usuário." };
    }

    gravarSessao(conta.id, conta.nome || v.nome);
    return { ok: true, id: conta.id, nome: conta.nome || v.nome, modo: "login" };
  }

  function sair() {
    localStorage.removeItem(SESSION_KEY);
  }

  function sessaoAtual() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      const s = raw ? JSON.parse(raw) : null;
      return (s && s.id) ? s : null;
    } catch {
      return null;
    }
  }

  function chaveCofre() {
    const s = sessaoAtual();
    const id = s ? s.id : "convidado";
    return `af_cofre_v2_${id}`;
  }

  return { cadastrar, entrar, sair, sessaoAtual, chaveCofre, normalizarUsuario };
})();
