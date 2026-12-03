window.SamuraIdentity = (() => {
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

  function gravarSessao(id, nome, ip = "indisponivel") {
    const sessao = { id, nome, ip, desde: Date.now() };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(sessao));
    localStorage.setItem(SESSION_KEY, JSON.stringify(sessao));
    return sessao;
  }

  // Exige confirmação imediata na API do Supabase antes de liberar o cadastro
  async function cadastrar(nomeRaw, pinRaw, confirmarPinRaw) {
    const v = validarCredenciais(nomeRaw, pinRaw, confirmarPinRaw);
    if (!v.ok) return v;

    if (!window.SamuraDB || !window.SamuraDB.temNuvem()) {
      return { ok: false, msg: "Banco na nuvem não configurado. Operação bloqueada." };
    }

    const check = await window.SamuraDB.buscarContaNuvem(v.id);
    if (!check.ok) {
      return {
        ok: false,
        msg: `Falha ao consultar banco (${check.status || "rede"}): ${check.erro || "erro na consulta"}`
      };
    }
    if (check.row) {
      return { ok: false, msg: "Esse usuário já existe no banco. Use a aba Entrar." };
    }

    const ctxIp = await window.SamuraDB.obterContextoIp();
    const salt = window.SamuraDB.gerarSalt(v.id);
    const pinHash = await window.SamuraDB.derivarChavePin(v.id, v.pin, salt);

    const criado = await window.SamuraDB.criarContaNuvem({
      usuarioId: v.id,
      nomeExibicao: v.nome,
      pinSalt: salt,
      pinHash,
      estadoInicial: null,
      contextoIp: ctxIp
    });

    if (!criado.ok) {
      return {
        ok: false,
        msg: `Falha ao salvar no banco (${criado.status || "rede"}): ${criado.erro || "gravação recusada"}`
      };
    }

    gravarSessao(v.id, v.nome, ctxIp.ip);
    return { ok: true, id: v.id, nome: v.nome, ip: ctxIp.ip, modo: "cadastro" };
  }

  // Valida usuário e PIN direto contra o registro confirmado no Supabase
  async function entrar(nomeRaw, pinRaw) {
    const v = validarCredenciais(nomeRaw, pinRaw, null);
    if (!v.ok) return v;

    if (!window.SamuraDB || !window.SamuraDB.temNuvem()) {
      return { ok: false, msg: "Banco na nuvem não configurado. Acesso bloqueado." };
    }

    const remota = await window.SamuraDB.buscarContaNuvem(v.id);
    if (!remota.ok) {
      return {
        ok: false,
        msg: `Erro ao validar no banco (${remota.status || "rede"}): ${remota.erro || "falha na rede"}`
      };
    }
    if (!remota.row) {
      return { ok: false, msg: "Usuário não encontrado no banco. Cadastre-se na aba Cadastrar." };
    }

    const conta = {
      id: remota.row.usuario_id,
      nome: remota.row.nome_exibicao || v.nome,
      pinSalt: remota.row.pin_salt,
      pinHash: remota.row.pin_hash
    };

    const hashDigitado = await window.SamuraDB.derivarChavePin(v.id, v.pin, conta.pinSalt);
    if (hashDigitado !== conta.pinHash) {
      return { ok: false, msg: "PIN incorreto para este usuário." };
    }

    const ctxIp = await window.SamuraDB.obterContextoIp();
    if (remota.row.estado_json && window.SamuraVault) {
      window.SamuraVault.hidratarRemoto(v.id, remota.row.estado_json);
    }

    gravarSessao(conta.id, conta.nome, ctxIp.ip);
    return { ok: true, id: conta.id, nome: conta.nome, ip: ctxIp.ip, modo: "login" };
  }

  function sair() {
    sessionStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_KEY);
  }

  function sessaoAtual() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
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
