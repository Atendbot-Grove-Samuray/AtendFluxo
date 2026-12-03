window.SamuraDB = (() => {
  // Opcional: preencha com a URL e a chave anon/publishable do seu projeto Supabase quando quiser nuvem ativa.
  // Se ficar vazio, opera 100% no cofre local seguro sem erros de rede.
  const CONFIG = {
    url: "https://zblgseudwaqymqcgzhiv.supabase.co",
    anonKey: "sb_publishable_jlMavnUmq-aW0s01_c1FJA_Exq34fP5",
    table: "atendfluxo_cofres"
  };

  function temNuvem() {
    return Boolean(CONFIG.url && CONFIG.anonKey);
  }

  function hexFromBuffer(buf) {
    return Array.from(new Uint8Array(buf))
      .map(b => b.toString(16).padStart(2, "0"))
      .join("");
  }

  function fallbackHash(str) {
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= c + i;
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    return ((h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0"));
  }

  async function derivarChavePin(usuarioNorm, pin, salt) {
    const material = `${salt}:${usuarioNorm}:${pin}`;
    if (window.crypto && window.crypto.subtle) {
      try {
        const enc = new TextEncoder().encode(material);
        const digest = await window.crypto.subtle.digest("SHA-256", enc);
        return hexFromBuffer(digest);
      } catch (_) {}
    }
    return fallbackHash(material);
  }

  function gerarSalt(usuarioNorm) {
    const base = `${usuarioNorm}_atendfluxo_v1`;
    if (window.crypto && window.crypto.getRandomValues) {
      const rnd = new Uint8Array(8);
      window.crypto.getRandomValues(rnd);
      return hexFromBuffer(rnd) + "_" + fallbackHash(base).slice(0, 8);
    }
    return fallbackHash(base + Date.now());
  }

  async function apiRequest(path, options = {}) {
    if (!temNuvem()) return { ok: false, offline: true };
    const endpoint = `${CONFIG.url.replace(/\/+$/, "")}/rest/v1/${path}`;
    const headers = {
      "apikey": CONFIG.anonKey,
      "Authorization": `Bearer ${CONFIG.anonKey}`,
      "Content-Type": "application/json",
      ...(options.headers || {})
    };
    const resp = await fetch(endpoint, { ...options, headers });
    const text = await resp.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
    if (!resp.ok) {
      return { ok: false, status: resp.status, data };
    }
    return { ok: true, data };
  }

  async function buscarContaNuvem(usuarioNorm) {
    if (!temNuvem()) return { ok: false, offline: true };
    const q = `${CONFIG.table}?usuario_id=eq.${encodeURIComponent(usuarioNorm)}&select=usuario_id,nome_exibicao,pin_salt,pin_hash,estado_json,atualizado_em`;
    const res = await apiRequest(q, { method: "GET" });
    if (!res.ok) return res;
    const row = Array.isArray(res.data) && res.data.length ? res.data[0] : null;
    return { ok: true, row };
  }

  async function criarContaNuvem({ usuarioId, nomeExibicao, pinSalt, pinHash, estadoInicial }) {
    if (!temNuvem()) return { ok: false, offline: true };
    const payload = [{
      usuario_id: usuarioId,
      nome_exibicao: nomeExibicao,
      pin_salt: pinSalt,
      pin_hash: pinHash,
      estado_json: estadoInicial || null,
      atualizado_em: new Date().toISOString()
    }];
    return apiRequest(CONFIG.table, {
      method: "POST",
      headers: { "Prefer": "return=representation" },
      body: JSON.stringify(payload)
    });
  }

  async function salvarEstadoNuvem(usuarioId, estadoObj) {
    if (!temNuvem() || !usuarioId) return { ok: false, offline: true };
    const q = `${CONFIG.table}?usuario_id=eq.${encodeURIComponent(usuarioId)}`;
    return apiRequest(q, {
      method: "PATCH",
      headers: { "Prefer": "return=minimal" },
      body: JSON.stringify({
        estado_json: estadoObj,
        atualizado_em: new Date().toISOString()
      })
    });
  }

  return {
    CONFIG,
    temNuvem,
    derivarChavePin,
    gerarSalt,
    buscarContaNuvem,
    criarContaNuvem,
    salvarEstadoNuvem
  };
})();
