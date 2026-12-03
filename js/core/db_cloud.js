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

  async function sha256Hex(texto) {
    if (window.crypto && window.crypto.subtle) {
      const enc = new TextEncoder().encode(texto);
      const digest = await window.crypto.subtle.digest("SHA-256", enc);
      return hexFromBuffer(digest);
    }
    return fallbackHash(texto);
  }

  async function derivarChavePin(usuarioNorm, pin, salt) {
    const material = `${salt}:${usuarioNorm}:${pin}:atendfluxo_quant_v2`;
    if (window.crypto && window.crypto.subtle && window.crypto.subtle.importKey && window.crypto.subtle.deriveBits) {
      try {
        const enc = new TextEncoder();
        const keyMaterial = await window.crypto.subtle.importKey(
          "raw",
          enc.encode(`${usuarioNorm}:${pin}`),
          "PBKDF2",
          false,
          ["deriveBits"]
        );
        const bits = await window.crypto.subtle.deriveBits(
          {
            name: "PBKDF2",
            salt: enc.encode(salt),
            iterations: 250000,
            hash: "SHA-256"
          },
          keyMaterial,
          256
        );
        const derivedHex = hexFromBuffer(bits);
        return await sha256Hex(`${derivedHex}:${material}`);
      } catch (_) {}
    }
    return sha256Hex(material);
  }

  function gerarSalt(usuarioNorm) {
    const base = `${usuarioNorm}_atendfluxo_q2`;
    if (window.crypto && window.crypto.getRandomValues) {
      const rnd = new Uint8Array(16);
      window.crypto.getRandomValues(rnd);
      return hexFromBuffer(rnd) + "_" + fallbackHash(base).slice(0, 12);
    }
    return fallbackHash(base + Date.now() + Math.random());
  }

  async function obterContextoIp() {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 2500) : null;
    try {
      const r = await fetch("https://api.ipify.org?format=json", {
        signal: ctrl ? ctrl.signal : undefined,
        cache: "no-store"
      });
      if (timer) clearTimeout(timer);
      if (r.ok) {
        const j = await r.json();
        if (j && j.ip) {
          return {
            ip: String(j.ip).trim(),
            origem: "ipify",
            capturadoEm: new Date().toISOString()
          };
        }
      }
    } catch (_) {
      if (timer) clearTimeout(timer);
    }
    return {
      ip: "indisponivel",
      origem: "local_sem_rede_ip",
      capturadoEm: new Date().toISOString()
    };
  }

  async function apiRequest(path, options = {}) {
    if (!temNuvem()) {
      return { ok: false, offline: true, erro: "Configuracao Supabase ausente em db_cloud.js" };
    }
    const endpoint = `${CONFIG.url.replace(/\/+$/, "")}/rest/v1/${path}`;
    const chave = String(CONFIG.anonKey || "").trim();
    const isJwt = chave.startsWith("eyJ");
    const headers = {
      "apikey": chave,
      ...(isJwt ? { "Authorization": `Bearer ${chave}` } : {}),
      "Content-Type": "application/json",
      ...(options.headers || {})
    };
    try {
      const resp = await fetch(endpoint, { ...options, headers });
      const text = await resp.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
      if (!resp.ok) {
        return {
          ok: false,
          status: resp.status,
          data,
          erro: (data && (data.message || data.error || data.hint)) || `HTTP ${resp.status}`
        };
      }
      return { ok: true, status: resp.status, data };
    } catch (err) {
      return {
        ok: false,
        status: 0,
        data: null,
        erro: (err && err.message) || "Falha de conexao com Supabase"
      };
    }
  }

  async function buscarContaNuvem(usuarioNorm) {
    if (!temNuvem()) return { ok: false, offline: true, erro: "Sem configuracao Supabase" };
    const q = `${CONFIG.table}?usuario_id=eq.${encodeURIComponent(usuarioNorm)}&select=usuario_id,nome_exibicao,pin_salt,pin_hash,estado_json,atualizado_em`;
    const res = await apiRequest(q, { method: "GET" });
    if (!res.ok) return res;
    const row = Array.isArray(res.data) && res.data.length ? res.data[0] : null;
    return { ok: true, row };
  }

  async function criarContaNuvem({ usuarioId, nomeExibicao, pinSalt, pinHash, estadoInicial, contextoIp }) {
    if (!temNuvem()) return { ok: false, offline: true, erro: "Sem configuracao Supabase" };
    const ctxIp = contextoIp || await obterContextoIp();
    const estadoComIp = {
      ...(estadoInicial && typeof estadoInicial === "object" ? estadoInicial : {}),
      seguranca_rede: {
        ip_cadastro: ctxIp.ip,
        ultimo_ip: ctxIp.ip,
        ips_autorizados: ctxIp.ip && ctxIp.ip !== "indisponivel" ? [ctxIp.ip] : [],
        atualizado_em: ctxIp.capturadoEm
      }
    };
    const payload = [{
      usuario_id: usuarioId,
      nome_exibicao: nomeExibicao,
      pin_salt: pinSalt,
      pin_hash: pinHash,
      estado_json: estadoComIp,
      atualizado_em: new Date().toISOString()
    }];
    return apiRequest(CONFIG.table, {
      method: "POST",
      headers: { "Prefer": "return=representation" },
      body: JSON.stringify(payload)
    });
  }

  async function salvarEstadoNuvem(usuarioId, estadoObj, contextoIp) {
    if (!temNuvem() || !usuarioId) return { ok: false, offline: true, erro: "Sessao ou nuvem indisponivel" };
    const ctxIp = contextoIp || await obterContextoIp();
    const anterior = (estadoObj && estadoObj.seguranca_rede) || {};
    const listaIps = Array.isArray(anterior.ips_autorizados) ? [...anterior.ips_autorizados] : [];
    if (ctxIp.ip && ctxIp.ip !== "indisponivel" && !listaIps.includes(ctxIp.ip)) {
      listaIps.push(ctxIp.ip);
    }
    const estadoAtualizado = {
      ...(estadoObj && typeof estadoObj === "object" ? estadoObj : {}),
      seguranca_rede: {
        ...anterior,
        ultimo_ip: ctxIp.ip,
        ips_autorizados: listaIps,
        atualizado_em: ctxIp.capturadoEm
      }
    };
    const q = `${CONFIG.table}?usuario_id=eq.${encodeURIComponent(usuarioId)}`;
    return apiRequest(q, {
      method: "PATCH",
      headers: { "Prefer": "return=minimal" },
      body: JSON.stringify({
        estado_json: estadoAtualizado,
        atualizado_em: new Date().toISOString()
      })
    });
  }

  return {
    CONFIG,
    temNuvem,
    sha256Hex,
    derivarChavePin,
    gerarSalt,
    obterContextoIp,
    buscarContaNuvem,
    criarContaNuvem,
    salvarEstadoNuvem
  };
})();
