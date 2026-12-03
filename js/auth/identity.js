window.SamuraIdentity = (() => {
  const SESSION_KEY = "af_sessao_v2";
  const SUPORTE_EMAIL = "atendbot@gmail.com";

  function normalizarUsuario(nome) {
    return String(nome || "")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "");
  }

  function mapearCodigoErro(status) {
    if (status === 401 || status === 403) return "AF-401";
    if (status === 400 || status === 404) return "AF-404";
    if (status === 409) return "AF-409";
    if (!status || status === 0) return "AF-000";
    return "AF-500";
  }

  function respostaErro(status) {
    const codigo = mapearCodigoErro(status);
    const mailto = `mailto:${SUPORTE_EMAIL}?subject=${encodeURIComponent(`Suporte AtendFluxo - ${codigo}`)}`;
    return {
      ok: false,
      codigo,
      suporteUrl: mailto,
      msg: `Não foi possível concluir agora (Cód. ${codigo}). Se persistir, contate o suporte.`
    };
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
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(sessao));
    return sessao;
  }

  async function cadastrar(nomeRaw, pinRaw, confirmarPinRaw) {
    const v = validarCredenciais(nomeRaw, pinRaw, confirmarPinRaw);
    if (!v.ok) return v;

    if (!window.SamuraDB || !window.SamuraDB.temNuvem()) {
      return respostaErro(500);
    }

    const check = await window.SamuraDB.buscarContaNuvem(v.id);
    if (!check.ok) return respostaErro(check.status);
    if (check.row) {
      return { ok: false, msg: "Esse usuário já possui cadastro. Use a aba Entrar." };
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

    if (!criado.ok) return respostaErro(criado.status);

    gravarSessao(v.id, v.nome, ctxIp.ip);
    return { ok: true, id: v.id, nome: v.nome, ip: ctxIp.ip, modo: "cadastro" };
  }

  async function entrar(nomeRaw, pinRaw) {
    const v = validarCredenciais(nomeRaw, pinRaw, null);
    if (!v.ok) return v;

    if (!window.SamuraDB || !window.SamuraDB.temNuvem()) {
      return respostaErro(500);
    }

    const remota = await window.SamuraDB.buscarContaNuvem(v.id);
    if (!remota.ok) return respostaErro(remota.status);
    if (!remota.row) {
      return { ok: false, msg: "Usuário não encontrado. Cadastre-se na aba Cadastrar." };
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
      const raw = sessionStorage.getItem(SESSION_KEY);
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
