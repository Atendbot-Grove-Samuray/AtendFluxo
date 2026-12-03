window.SamuraVoz = (() => {
  const KEY = "af_voz_ativa_v1";
  let vozEscolhida = null;
  let vozEhMasculinaNativa = false;
  let timerFim = null;
  let timerStart = null;
  let timerSpeak = null;
  let audioCtx = null;

  const RE_MASC = /antonio|daniel|fabio|humberto|julio|nicolau|valerio|donato|felipe|ricardo|thiago|tiago|rafael|bruno|carlos|male|masculin/i;
  const RE_FEM = /francisca|luciana|maria|helena|vitoria|camila|fernanda|thalita|brenda|elza|giovanna|leila|leticia|manuela|yara|female|feminin/i;

  function estaAtiva() {
    const salvo = localStorage.getItem(KEY);
    return salvo === null ? true : salvo === "1";
  }

  function definirAtiva(ativa) {
    localStorage.setItem(KEY, ativa ? "1" : "0");
    if (!ativa) parar();
    atualizarBotoes();
    return ativa;
  }

  function alternar() {
    return definirAtiva(!estaAtiva());
  }

  function atualizarBotoes() {
    const ativa = estaAtiva();
    const btnFace = document.getElementById("btn-voz-toggle");
    if (btnFace) {
      btnFace.textContent = ativa ? "🔊" : "🔇";
      btnFace.setAttribute("aria-label", ativa ? "Silenciar voz" : "Ativar voz");
    }
    const labelMenu = document.getElementById("voz-menu-label");
    if (labelMenu) labelMenu.textContent = ativa ? "🔊 Voz ligada" : "🔇 Voz silenciosa";
  }

  function carregarVoz() {
    if (!("speechSynthesis" in window)) return null;
    const vozes = window.speechSynthesis.getVoices() || [];
    const ptBR = vozes.filter(v => /pt[-_]BR/i.test(v.lang));
    const ptQualquer = vozes.filter(v => /^pt/i.test(v.lang));

    // 1. Prioridade máxima: voz masculina neural/natural em pt-BR
    const mascNeural = ptBR.find(v => RE_MASC.test(v.name) && /natural|neural|online/i.test(v.name));
    // 2. Voz masculina padrão em pt-BR ou pt
    const mascPadrao = ptBR.find(v => RE_MASC.test(v.name)) || ptQualquer.find(v => RE_MASC.test(v.name));
    // 3. Qualquer pt-BR que NÃO seja explicitamente feminina
    const neutra = ptBR.find(v => !RE_FEM.test(v.name)) || ptQualquer.find(v => !RE_FEM.test(v.name));
    // 4. Último recurso do sistema
    const fallback = ptBR[0] || ptQualquer[0] || null;

    vozEscolhida = mascNeural || mascPadrao || neutra || fallback;
    vozEhMasculinaNativa = Boolean(mascNeural || mascPadrao);
    return vozEscolhida;
  }

  if ("speechSynthesis" in window) {
    carregarVoz();
    window.speechSynthesis.onvoiceschanged = carregarVoz;
  }

  function limparParaFala(texto) {
    return String(texto || "")
      .replace(/[•·|✅⚠️🔄📦📊💬☰↻🔊🔇]/g, " ")
      .replace(/[\u{1F300}-\u{1FAFF}]/gu, "")
      .replace(/\n+/g, ". ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function tocarSinalSuave() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const agora = audioCtx.currentTime;
      [220, 277.18, 329.63].forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, agora + i * 0.075);
        gain.gain.setValueAtTime(0.001, agora + i * 0.075);
        gain.gain.exponentialRampToValueAtTime(0.055, agora + i * 0.075 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, agora + i * 0.075 + 0.14);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(agora + i * 0.075);
        osc.stop(agora + i * 0.075 + 0.16);
      });
    } catch (_) {}
  }

  function parar() {
    clearTimeout(timerFim);
    clearTimeout(timerStart);
    clearTimeout(timerSpeak);
    if (window.SamuraAvatar) window.SamuraAvatar.pararFala();
    if ("speechSynthesis" in window) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
  }

  // Suporte pronto para áudio gravado (MP3/WAV real) com análise espectral da boca
  function tentarAudioGravado(caminho, textoFallback) {
    if (!estaAtiva()) return;
    const audio = new Audio(caminho);
    audio.crossOrigin = "anonymous";
    audio.onplay = () => {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx && window.SamuraAvatar) {
          if (!audioCtx) audioCtx = new Ctx();
          const src = audioCtx.createMediaElementSource(audio);
          const node = audioCtx.createAnalyser();
          node.fftSize = 128;
          src.connect(node);
          node.connect(audioCtx.destination);
          window.SamuraAvatar.conectarAnalyser(node);
          window.SamuraAvatar.iniciarFala(textoFallback || " ", 1);
        }
      } catch (_) {
        if (window.SamuraAvatar) window.SamuraAvatar.iniciarFala(textoFallback || " ", 1);
      }
    };
    audio.onended = () => { if (window.SamuraAvatar) window.SamuraAvatar.pararFala(); };
    audio.onerror = () => falar(textoFallback);
    audio.play().catch(() => falar(textoFallback));
  }

  function falar(texto, opts = {}) {
    const limpo = limparParaFala(texto);
    if (!limpo) return;
    parar();

    const rate = opts.rate || 0.96;
    const durEstimada = Math.min(11000, Math.max(1500, limpo.length * 72));

    if (!estaAtiva()) return;

    const temTTS = ("speechSynthesis" in window) && (typeof SpeechSynthesisUtterance !== "undefined");
    if (!temTTS) {
      tocarSinalSuave();
      if (window.SamuraAvatar) window.SamuraAvatar.iniciarFala(limpo, rate);
      timerFim = setTimeout(() => { if (window.SamuraAvatar) window.SamuraAvatar.pararFala(); }, durEstimada);
      return;
    }

    let iniciou = false;
    const utter = new SpeechSynthesisUtterance(limpo);
    utter.lang = "pt-BR";
    utter.rate = rate;
    utter.volume = 1;

    const v = vozEscolhida || carregarVoz();
    if (v) utter.voice = v;
    // Se achou voz masculina nativa, mantém timbre natural (0.94); se caiu em voz genérica, aprofunda o tom (0.78)
    utter.pitch = opts.pitch || (vozEhMasculinaNativa ? 0.94 : 0.78);

    utter.onstart = () => {
      iniciou = true;
      clearTimeout(timerStart);
      if (window.SamuraAvatar) window.SamuraAvatar.iniciarFala(limpo, rate);
    };
    utter.onboundary = (ev) => {
      if (typeof ev.charIndex === "number" && window.SamuraAvatar) {
        window.SamuraAvatar.sincronizarIndice(ev.charIndex);
      }
    };
    utter.onend = () => {
      clearTimeout(timerStart);
      clearTimeout(timerFim);
      if (window.SamuraAvatar) window.SamuraAvatar.pararFala();
    };
    utter.onerror = () => {
      clearTimeout(timerStart);
      clearTimeout(timerFim);
      if (!iniciou) {
        tocarSinalSuave();
        if (window.SamuraAvatar) window.SamuraAvatar.iniciarFala(limpo, rate);
        timerFim = setTimeout(() => { if (window.SamuraAvatar) window.SamuraAvatar.pararFala(); }, durEstimada);
      } else if (window.SamuraAvatar) {
        window.SamuraAvatar.pararFala();
      }
    };

    timerSpeak = setTimeout(() => {
      try {
        window.speechSynthesis.resume();
        window.speechSynthesis.speak(utter);

        timerStart = setTimeout(() => {
          if (!iniciou) {
            tocarSinalSuave();
            if (window.SamuraAvatar) window.SamuraAvatar.iniciarFala(limpo, rate);
            timerFim = setTimeout(() => { if (window.SamuraAvatar) window.SamuraAvatar.pararFala(); }, durEstimada);
          }
        }, 520);
      } catch (_) {
        tocarSinalSuave();
        if (window.SamuraAvatar) window.SamuraAvatar.iniciarFala(limpo, rate);
        timerFim = setTimeout(() => { if (window.SamuraAvatar) window.SamuraAvatar.pararFala(); }, durEstimada);
      }
    }, 80);
  }

  return { falar, tentarAudioGravado, parar, alternar, estaAtiva, atualizarBotoes };
})();
