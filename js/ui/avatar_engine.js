window.SamuraAvatar = (() => {
  let canvas = null;
  let ctx = null;
  let rodando = false;

  const W = 320;
  const H = 320;

  // Textura determinística do cabelo crespo volumoso
  const AFRO_PUFFS = [];
  for (let i = 0; i < 42; i++) {
    const ang = -Math.PI * 1.12 + (i / 41) * Math.PI * 1.24;
    const camada = i % 3;
    const raioX = 56 + camada * 9 + Math.sin(i * 2.7) * 4.5;
    const raioY = 50 + camada * 10 + Math.cos(i * 1.9) * 5;
    AFRO_PUFFS.push({
      x: Math.cos(ang) * raioX,
      y: -24 + Math.sin(ang) * raioY - (camada === 2 ? 7 : 0),
      r: 15.5 + (i % 4) * 3.4,
      tone: camada
    });
  }
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    AFRO_PUFFS.push({
      x: -50 + t * 100,
      y: -67 - Math.sin(t * Math.PI) * 16 + Math.cos(i * 3.1) * 3.5,
      r: 16 + (i % 3) * 3.5,
      tone: 2
    });
  }

  // Definição das órbitas subatômicas 3D (passam atrás e por cima dele)
  const ORBITAS = [
    {
      rx: 138, ry: 44, rot: -0.44, cor: "rgba(0, 245, 255, 0.55)",
      particulas: [
        { tipo: "eletron", fase: 0.2, vel: 1.55, cor: "#00F5FF" },
        { tipo: "eletron", fase: 3.35, vel: 1.55, cor: "#80FFFF" }
      ]
    },
    {
      rx: 140, ry: 46, rot: 0.46, cor: "rgba(255, 214, 0, 0.52)",
      particulas: [
        { tipo: "proton", fase: 1.1, vel: -1.15, cor: "#FFD600" },
        { tipo: "neutron", fase: 4.25, vel: -1.15, cor: "#FF7043" }
      ]
    },
    {
      rx: 130, ry: 34, rot: 0.05, cor: "rgba(255, 255, 255, 0.36)",
      particulas: [
        { tipo: "quarks", fase: 0.7, vel: 0.92 },
        { tipo: "quarks", fase: 3.85, vel: 0.92 }
      ]
    },
    {
      rx: 122, ry: 38, rot: 1.48, cor: "rgba(128, 255, 255, 0.28)",
      particulas: [
        { tipo: "eletron", fase: 2.0, vel: 1.85, cor: "#FFFFFF" }
      ]
    }
  ];

  const st = {
    t: 0,
    orbitPhase: 0,
    expressao: "feliz", // feliz | focado | apontando | piscar
    gazeX: 0, gazeY: 0,
    targetGazeX: 0, targetGazeY: 0,
    touchDecay: 0,
    blinkL: 0, blinkR: 0,
    nextBlink: 2.4,
    blinkTimer: 0,
    winkTimer: 0,
    nodImpulse: 0,

    // Tronco, cabeça e correntes
    bodyLean: 0,
    bodyShiftY: 0,
    headTilt: 0,
    headNod: 0,
    chainSway: 0,

    // Braço Esquerdo da tela (Braço direito dele · Relógio + Anel)
    elLX: 58, elLY: 284, wrLX: 64, wrLY: 214, poseL: "wave",
    // Braço Direito da tela (Braço esquerdo dele · Aponta pro ☰)
    elRX: 256, elRY: 292, wrRX: 254, wrRY: 334, poseR: "rest",

    // Articulação labial
    jaw: 0, width: 1, smile: 0.45, tuck: 0, press: 0,
    falando: false
  };

  const VISEMAS = {
    REST: { jaw: 0.00, width: 1.00, smile: 0.44, tuck: 0.0, press: 0.0 },
    MBP:  { jaw: 0.00, width: 0.94, smile: 0.14, tuck: 0.0, press: 1.0 },
    FV:   { jaw: 0.12, width: 1.02, smile: 0.10, tuck: 0.88, press: 0.0 },
    AA:   { jaw: 0.90, width: 1.06, smile: 0.22, tuck: 0.0, press: 0.0 },
    EE:   { jaw: 0.42, width: 1.22, smile: 0.62, tuck: 0.0, press: 0.0 },
    OO:   { jaw: 0.62, width: 0.68, smile: 0.06, tuck: 0.0, press: 0.0 },
    SZ:   { jaw: 0.22, width: 1.08, smile: 0.25, tuck: 0.0, press: 0.0 }
  };

  let timeline = [];
  let tempoFalaMs = 0;
  let analyser = null;
  let freqData = null;

  const lerp = (a, b, f) => a + (b - a) * f;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function roundBox(x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function charParaVisema(ch) {
    if ("aáàãâ".includes(ch)) return { v: "AA", ms: 104 };
    if ("eéêiíy".includes(ch)) return { v: "EE", ms: 86 };
    if ("oóôõuú".includes(ch)) return { v: "OO", ms: 94 };
    if ("mbp".includes(ch)) return { v: "MBP", ms: 70 };
    if ("fv".includes(ch)) return { v: "FV", ms: 76 };
    if ("szcçtdlnrxjgkq".includes(ch)) return { v: "SZ", ms: 54 };
    if (ch === ",") return { v: "REST", ms: 185 };
    if (".!?".includes(ch)) return { v: "REST", ms: 290 };
    return { v: "REST", ms: 40 };
  }

  function montarTimeline(texto, rate = 1.0) {
    const clean = String(texto || "").toLowerCase();
    const fator = 1 / clamp(rate, 0.7, 1.5);
    const lista = [];
    let acc = 0;
    for (let i = 0; i < clean.length; i++) {
      const info = charParaVisema(clean[i]);
      const dur = Math.round(info.ms * fator);
      lista.push({ charIndex: i, inicio: acc, fim: acc + dur, visema: info.v });
      acc += dur;
    }
    timeline = lista;
    tempoFalaMs = 0;
  }

  function iniciarFala(texto, rate = 1.0) {
    montarTimeline(texto, rate);
    st.falando = true;
    const ring = document.getElementById("bot-avatar");
    if (ring) ring.classList.add("falando");
  }

  function sincronizarIndice(charIndex) {
    if (!st.falando || !timeline.length) return;
    const alvo = timeline.find(item => item.charIndex >= charIndex);
    if (alvo) tempoFalaMs = alvo.inicio;
  }

  function pararFala() {
    st.falando = false;
    timeline = [];
    tempoFalaMs = 0;
    analyser = null;
    const ring = document.getElementById("bot-avatar");
    if (ring) ring.classList.remove("falando");
  }

  function conectarAnalyser(node) {
    analyser = node;
    freqData = node ? new Uint8Array(node.frequencyBinCount) : null;
  }

  function setExpressao(expr) {
    st.expressao = expr || "feliz";
    if (expr === "piscar") {
      st.winkTimer = 0.52;
      st.nodImpulse = 1.0;
    }
  }

  function olharPara(nx, ny) {
    st.targetGazeX = clamp(nx, -1, 1);
    st.targetGazeY = clamp(ny, -1, 1);
    st.touchDecay = 2.1;
  }

  function corTema(varNome, fallback) {
    try {
      const v = getComputedStyle(document.body).getPropertyValue(varNome).trim();
      return v || fallback;
    } catch { return fallback; }
  }

  function atualizarFisica(dt) {
    st.t += dt;
    // Energia orbital acelera suavemente quando fala (fluxo vivo)
    st.orbitPhase += dt * (st.falando ? 1.55 : 0.92);

    // Piscar natural
    st.blinkTimer += dt;
    if (st.blinkTimer >= st.nextBlink) {
      st.blinkTimer = 0;
      st.nextBlink = 2.8 + Math.random() * 3.1;
    }
    const faseBlink = st.blinkTimer < 0.16 ? Math.sin((st.blinkTimer / 0.16) * Math.PI) : 0;

    if (st.winkTimer > 0) {
      st.winkTimer = Math.max(0, st.winkTimer - dt);
      st.blinkL = lerp(st.blinkL, 0.08, 0.35);
      st.blinkR = lerp(st.blinkR, 1.0, 0.45);
    } else {
      st.blinkL = lerp(st.blinkL, faseBlink, 0.52);
      st.blinkR = lerp(st.blinkR, faseBlink, 0.52);
    }

    if (st.nodImpulse > 0) st.nodImpulse = Math.max(0, st.nodImpulse - dt * 2.4);

    // Olhar vivo
    if (st.touchDecay > 0) {
      st.touchDecay = Math.max(0, st.touchDecay - dt);
    } else if (st.expressao === "apontando") {
      st.targetGazeX = 0.85;
      st.targetGazeY = -0.78;
    } else if (st.expressao === "focado") {
      st.targetGazeX = -0.1 + Math.sin(st.t * 0.65) * 0.16;
      st.targetGazeY = 0.04 + Math.cos(st.t * 0.5) * 0.06;
    } else {
      st.targetGazeX = Math.sin(st.t * 0.55) * 0.22 + Math.sin(st.t * 1.8) * 0.04;
      st.targetGazeY = Math.cos(st.t * 0.42) * 0.10;
    }

    st.gazeX = lerp(st.gazeX, st.targetGazeX, 0.14);
    st.gazeY = lerp(st.gazeY, st.targetGazeY, 0.14);

    // Visemas labiais
    let alvo = VISEMAS.REST;
    if (st.falando) {
      if (analyser && freqData) {
        analyser.getByteFrequencyData(freqData);
        const low = (freqData[2] + freqData[3] + freqData[4]) / (3 * 255);
        const mid = (freqData[8] + freqData[10] + freqData[12]) / (3 * 255);
        const high = (freqData[20] + freqData[24] + freqData[28]) / (3 * 255);
        alvo = {
          jaw: clamp(low * 1.35 + mid * 0.35, 0, 1),
          width: clamp(0.84 + mid * 0.52 - low * 0.2, 0.68, 1.22),
          smile: 0.25 + mid * 0.22,
          tuck: high > 0.36 && low < 0.2 ? 0.7 : 0,
          press: low < 0.07 && mid < 0.07 ? 0.5 : 0
        };
      } else if (timeline.length) {
        tempoFalaMs += dt * 1000;
        const frame = timeline.find(f => tempoFalaMs >= f.inicio && tempoFalaMs < f.fim);
        alvo = frame ? (VISEMAS[frame.visema] || VISEMAS.REST) : VISEMAS.REST;
      }
    } else {
      const sorrisoBase = st.expressao === "feliz" ? 0.52 : (st.expressao === "apontando" ? 0.48 : 0.34);
      alvo = { jaw: 0, width: 1.0, smile: sorrisoBase, tuck: 0, press: 0 };
    }

    const velBoca = st.falando ? 0.38 : 0.16;
    st.jaw = lerp(st.jaw, alvo.jaw, velBoca);
    st.width = lerp(st.width, alvo.width, velBoca);
    st.smile = lerp(st.smile, alvo.smile, 0.16);
    st.tuck = lerp(st.tuck, alvo.tuck, 0.32);
    st.press = lerp(st.press, alvo.press, 0.35);

    // Movimento corporal e articulação dos DOIS braços ancorados
    const talkBounce = st.falando ? Math.sin(st.t * 8.5) * (1.2 + st.jaw * 2.4) : 0;
    const breath = Math.sin(st.t * 1.55) * 2.2;

    let tBodyLean = 0;
    let tHeadTilt = st.gazeX * 0.06;

    // Alvos dos cotovelos e pulsos (sempre presos aos ombros!)
    let tElLX = 66, tElLY = 290, tWrLX = 68, tWrLY = 334, poseL = "rest";
    let tElRX = 254, tElRY = 290, tWrRX = 252, tWrRY = 334, poseR = "rest";

    if (st.expressao === "focado") {
      // Pose da foto: braço direito (esq. da tela) sobe do ombro -> cotovelo -> mão no queixo
      tBodyLean = -0.035;
      tHeadTilt = -0.07 + Math.sin(st.t * 0.9) * 0.015;
      tElLX = 54; tElLY = 282 + breath * 0.4;
      tWrLX = 114 + Math.sin(st.t * 1.4) * 1.5;
      tWrLY = 212 + breath * 0.45;
      poseL = "chin";
      poseR = "rest";
    } else if (st.expressao === "apontando") {
      // Braço esquerdo (dir. da tela) sobe do ombro -> cotovelo -> aponta pro ☰ no topo direito
      const pulso = Math.sin(st.t * 5.2);
      tBodyLean = 0.045;
      tHeadTilt = 0.065;
      tElRX = 264; tElRY = 272 + breath * 0.4;
      tWrRX = 248 + pulso * 3.5;
      tWrRY = 194 - pulso * 4.5;
      poseL = "rest";
      poseR = "point";
    } else {
      // Boas-vindas: braço direito (esq. da tela) dá um salve conectado ao ombro
      const aceno = Math.sin(st.t * (st.falando ? 6.0 : 3.2));
      tBodyLean = Math.sin(st.t * 0.85) * 0.022;
      tHeadTilt = st.gazeX * 0.065 + Math.sin(st.t * 0.9) * 0.02;
      tElLX = 54 + aceno * 2.5;
      tElLY = 280 + breath * 0.4;
      tWrLX = 62 + aceno * 6.5;
      tWrLY = 212 + Math.cos(st.t * 3.2) * 3.5 - (st.falando ? st.jaw * 6 : 0);
      poseL = "wave";
      poseR = "rest";
    }

    const nodExtra = Math.sin(st.nodImpulse * Math.PI) * 6.5 + talkBounce * 0.65;
    st.bodyLean = lerp(st.bodyLean, tBodyLean, 0.10);
    st.bodyShiftY = lerp(st.bodyShiftY, breath, 0.14);
    st.headTilt = lerp(st.headTilt, tHeadTilt, 0.12);
    st.headNod = lerp(st.headNod, nodExtra, 0.25);
    st.chainSway = lerp(st.chainSway, -st.bodyLean * 40 + Math.sin(st.t * 2.1) * 1.8 + (st.nodImpulse * 3), 0.12);

    st.elLX = lerp(st.elLX, tElLX, 0.13);
    st.elLY = lerp(st.elLY, tElLY, 0.13);
    st.wrLX = lerp(st.wrLX, tWrLX, 0.13);
    st.wrLY = lerp(st.wrLY, tWrLY, 0.13);
    st.poseL = poseL;

    st.elRX = lerp(st.elRX, tElRX, 0.13);
    st.elRY = lerp(st.elRY, tElRY, 0.13);
    st.wrRX = lerp(st.wrRX, tWrRX, 0.13);
    st.wrRY = lerp(st.wrRY, tWrRY, 0.13);
    st.poseR = poseR;
  }

  // Calcula posição exata dos ombros no mundo (acompanhando inclinação e respiração)
  function pontoNoTronco(localX, localY) {
    const pivX = 160;
    const pivY = 262 + st.bodyShiftY;
    const c = Math.cos(st.bodyLean);
    const s = Math.sin(st.bodyLean);
    return {
      x: pivX + localX * c - localY * s,
      y: pivY + localX * s + localY * c
    };
  }

  // ÓRBITAS ATÔMICAS 3D (ELÉTRONS, PRÓTONS, NÊUTRONS E QUARKS)
  function desenharOrbitas(somenteFrente) {
    const cx = 160;
    const cy = 158;

    for (const orb of ORBITAS) {
      // 1. Trilha luminosa da órbita (metade de trás vs metade da frente)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(orb.rot);
      ctx.beginPath();
      if (somenteFrente) {
        ctx.ellipse(0, 0, orb.rx, orb.ry, 0, 0, Math.PI);
      } else {
        ctx.ellipse(0, 0, orb.rx, orb.ry, 0, Math.PI, Math.PI * 2);
      }
      ctx.strokeStyle = orb.cor;
      ctx.lineWidth = somenteFrente ? 1.7 : 1.15;
      ctx.globalAlpha = somenteFrente ? 0.85 : 0.4;
      ctx.stroke();
      ctx.restore();

      // 2. Partículas subatômicas percorrendo a órbita
      for (const p of orb.particulas) {
        const ang = p.fase + st.orbitPhase * p.vel;
        const sinA = Math.sin(ang);
        const ehFrente = sinA >= 0;
        if (ehFrente !== somenteFrente) continue;

        const cosA = Math.cos(ang);
        const lx = cosA * orb.rx;
        const ly = sinA * orb.ry;
        const cR = Math.cos(orb.rot);
        const sR = Math.sin(orb.rot);
        const px = cx + lx * cR - ly * sR;
        const py = cy + lx * sR + ly * cR;

        // Profundidade 3D real (maior e mais brilhante quando passa na frente)
        const prof = 0.72 + (sinA + 1) * 0.24;

        ctx.save();
        ctx.globalAlpha = ehFrente ? 0.96 : 0.5;

        if (p.tipo === "eletron") {
          // Rastro luminoso do elétron
          const angPrev = ang - Math.sign(p.vel) * 0.22;
          const plx = Math.cos(angPrev) * orb.rx;
          const ply = Math.sin(angPrev) * orb.ry;
          const ppx = cx + plx * cR - ply * sR;
          const ppy = cy + plx * sR + ply * cR;
          const trail = ctx.createLinearGradient(ppx, ppy, px, py);
          trail.addColorStop(0, "rgba(0, 245, 255, 0)");
          trail.addColorStop(1, p.cor);
          ctx.beginPath();
          ctx.moveTo(ppx, ppy);
          ctx.lineTo(px, py);
          ctx.strokeStyle = trail;
          ctx.lineWidth = 3 * prof;
          ctx.lineCap = "round";
          ctx.stroke();

          // Núcleo do elétron com halo
          const glow = ctx.createRadialGradient(px, py, 0.5, px, py, 10 * prof);
          glow.addColorStop(0, "#FFFFFF");
          glow.addColorStop(0.35, p.cor);
          glow.addColorStop(1, "rgba(0, 245, 255, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(px, py, 10 * prof, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.tipo === "proton" || p.tipo === "neutron") {
          const r = (p.tipo === "proton" ? 5.2 : 4.4) * prof;
          const glow = ctx.createRadialGradient(px, py, 1, px, py, r * 2.5);
          glow.addColorStop(0, "#FFFFFF");
          glow.addColorStop(0.35, p.cor);
          glow.addColorStop(1, "rgba(255, 190, 0, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(px, py, r * 2.5, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = p.cor;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,0.85)";
          ctx.beginPath();
          ctx.arc(px - r * 0.28, py - r * 0.28, r * 0.36, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.tipo === "quarks") {
          // Tríade de 3 quarks (ciano, ouro, magenta) girando unidos por glúons
          const spin = st.t * 4.8 + p.fase;
          const raioQ = 4.2 * prof;
          const coresQ = ["#00F5FF", "#FFD600", "#FF4D8D"];

          // Halo energético que liga os 3 quarks
          const gluon = ctx.createRadialGradient(px, py, 1, px, py, 11 * prof);
          gluon.addColorStop(0, "rgba(255, 255, 255, 0.55)");
          gluon.addColorStop(1, "rgba(0, 245, 255, 0)");
          ctx.fillStyle = gluon;
          ctx.beginPath();
          ctx.arc(px, py, 11 * prof, 0, Math.PI * 2);
          ctx.fill();

          for (let q = 0; q < 3; q++) {
            const qa = spin + (q * Math.PI * 2) / 3;
            const qx = px + Math.cos(qa) * raioQ;
            const qy = py + Math.sin(qa) * raioQ;
            ctx.fillStyle = coresQ[q];
            ctx.beginPath();
            ctx.arc(qx, qy, 2.7 * prof, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#FFFFFF";
            ctx.beginPath();
            ctx.arc(qx - 0.7, qy - 0.7, 0.9 * prof, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }
    }
  }

  function desenharCorrente(x1, y1, cx, cy, x2, y2, qtdElos, grossura, cores) {
    for (let i = 0; i <= qtdElos; i++) {
      const t = i / qtdElos;
      const omt = 1 - t;
      const x = omt * omt * x1 + 2 * omt * t * cx + t * t * x2;
      const y = omt * omt * y1 + 2 * omt * t * cy + t * t * y2;
      const dx = 2 * omt * (cx - x1) + 2 * t * (x2 - cx);
      const dy = 2 * omt * (cy - y1) + 2 * t * (y2 - cy);
      const ang = Math.atan2(dy, dx);

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.fillStyle = i % 2 === 0 ? cores[0] : cores[1];
      ctx.strokeStyle = cores[2];
      ctx.lineWidth = 1.05;
      roundBox(-grossura * 0.85, -grossura * 0.48, grossura * 1.7, grossura * 0.96, grossura * 0.42);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(255, 250, 225, 0.55)";
      ctx.beginPath();
      ctx.ellipse(0, -grossura * 0.18, grossura * 0.42, grossura * 0.15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Desenha um braço COMPLETO e CONECTADO (ombro -> cotovelo -> pulso -> relógio -> mão)
  function desenharBracoConectado(shX, shY, elX, elY, wrX, wrY, pose, comRelogio, espelhar = false) {
    // 1. Braço superior (ombro -> cotovelo) — nunca descola do ombro!
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Sombra de contorno suave do braço
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.lineTo(elX, elY);
    ctx.strokeStyle = "#5B331E";
    ctx.lineWidth = 28;
    ctx.stroke();

    // Volume iluminado do bíceps/ombro
    const upperGrad = ctx.createLinearGradient(shX - 10, shY, elX + 10, elY);
    upperGrad.addColorStop(0, "#9A6242");
    upperGrad.addColorStop(0.6, "#7D4A2F");
    upperGrad.addColorStop(1, "#663A23");
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.lineTo(elX, elY);
    ctx.strokeStyle = upperGrad;
    ctx.lineWidth = 24.5;
    ctx.stroke();

    // 2. Antebraço (cotovelo -> pulso) — continuidade perfeita no cotovelo
    ctx.beginPath();
    ctx.moveTo(elX, elY);
    ctx.lineTo(wrX, wrY);
    ctx.strokeStyle = "#5B331E";
    ctx.lineWidth = 24;
    ctx.stroke();

    const foreGrad = ctx.createLinearGradient(elX, elY, wrX, wrY);
    foreGrad.addColorStop(0, "#75442B");
    foreGrad.addColorStop(0.55, "#8E573A");
    foreGrad.addColorStop(1, "#824D32");
    ctx.beginPath();
    ctx.moveTo(elX, elY);
    ctx.lineTo(wrX, wrY);
    ctx.strokeStyle = foreGrad;
    ctx.lineWidth = 20.5;
    ctx.stroke();
    ctx.restore();

    // Ângulo exato do antebraço para encaixar relógio e mão sem torção falsa
    const angBraco = Math.atan2(wrY - elY, wrX - elX) + Math.PI / 2;

    ctx.save();
    ctx.translate(wrX, wrY);
    ctx.rotate(angBraco);
    if (espelhar) ctx.scale(-1, 1);

    // 3. Relógio metálico de gomos + pulseira dourada no pulso (alinhados ao antebraço)
    if (comRelogio) {
      ctx.strokeStyle = "#E5BA4E";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-11, 18);
      ctx.quadraticCurveTo(0, 22, 11, 18);
      ctx.stroke();

      roundBox(-13.5, 4, 27, 12.5, 4);
      const watchGrad = ctx.createLinearGradient(-13, 4, 13, 16);
      watchGrad.addColorStop(0, "#B8C2CC");
      watchGrad.addColorStop(0.35, "#FFFFFF");
      watchGrad.addColorStop(0.68, "#9BA6B2");
      watchGrad.addColorStop(1, "#DDE4EB");
      ctx.fillStyle = watchGrad;
      ctx.fill();
      ctx.strokeStyle = "#626D78";
      ctx.lineWidth = 1;
      ctx.stroke();

      for (let gx = -8; gx <= 8; gx += 4) {
        ctx.beginPath();
        ctx.moveTo(gx, 5);
        ctx.lineTo(gx, 16);
        ctx.strokeStyle = "rgba(70, 80, 92, 0.5)";
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
      roundBox(-5.5, 2.5, 11, 15.5, 3.2);
      ctx.fillStyle = "#E8EEF5";
      ctx.fill();
      ctx.strokeStyle = "#5B6570";
      ctx.stroke();
      roundBox(-3.5, 5, 7, 10.5, 2);
      ctx.fillStyle = "#1B2838";
      ctx.fill();
    } else if (pose !== "rest") {
      // Pulseira de aço prateada no outro pulso
      roundBox(-12, 6, 24, 5.5, 2.5);
      ctx.fillStyle = "#CFD7DF";
      ctx.fill();
      ctx.strokeStyle = "#6B7682";
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    // 4. Mão (só desenha quando não está fora da borda inferior)
    if (pose !== "rest") {
      ctx.fillStyle = "#8C5538";
      ctx.strokeStyle = "#542D19";
      ctx.lineWidth = 1;

      if (pose === "chin") {
        roundBox(-12.5, -18, 25, 25, 10);
        ctx.fill();
        ctx.stroke();
        for (let f = 0; f < 4; f++) {
          roundBox(-10.5 + f * 6.5, -26 + f * 1.8, 6.5, 15, 3);
          ctx.fillStyle = f === 0 ? "#975E40" : "#844E33";
          ctx.fill();
          ctx.stroke();
        }
        // Anel dourado em destaque
        roundBox(-4.5, -21, 7.6, 4.4, 2);
        ctx.fillStyle = "#ECC046";
        ctx.fill();
        ctx.strokeStyle = "#7D5409";
        ctx.lineWidth = 0.8;
        ctx.stroke();
      } else if (pose === "point") {
        roundBox(-12, -16, 24, 23, 10);
        ctx.fill();
        ctx.stroke();
        // Indicador apontando firme para o ☰
        roundBox(-4.5, -39, 7.8, 28, 3.8);
        ctx.fillStyle = "#965E40";
        ctx.fill();
        ctx.stroke();
        // Dedos recolhidos
        for (let f = 0; f < 3; f++) {
          roundBox(-11 + f * 7.2, -19 + f * 1.4, 6.8, 12, 3);
          ctx.fillStyle = "#7E4A2F";
          ctx.fill();
          ctx.stroke();
        }
      } else if (pose === "wave") {
        roundBox(-12.5, -18, 25, 24, 10);
        ctx.fill();
        ctx.stroke();
        const dedos = [
          { x: -12.5, y: -33, w: 6.2, h: 19, a: -0.14 },
          { x: -5.8, y: -38, w: 6.4, h: 23, a: -0.04 },
          { x: 1.2, y: -37, w: 6.4, h: 22, a: 0.05 },
          { x: 7.8, y: -31, w: 5.8, h: 18, a: 0.16 }
        ];
        dedos.forEach((d, idx) => {
          ctx.save();
          ctx.translate(d.x + d.w / 2, d.y + d.h);
          ctx.rotate(d.a);
          roundBox(-d.w / 2, -d.h, d.w, d.h, 3);
          ctx.fillStyle = "#945B3D";
          ctx.fill();
          ctx.stroke();
          if (idx === 1) {
            roundBox(-d.w / 2 - 0.5, -8, d.w + 1, 3.8, 1.8);
            ctx.fillStyle = "#ECC046";
            ctx.fill();
          }
          ctx.restore();
        });
        ctx.save();
        ctx.translate(11.5, -4);
        ctx.rotate(0.55);
        roundBox(-3.2, -14, 6.6, 16, 3.2);
        ctx.fillStyle = "#945B3D";
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  function desenharOlho(cx, cy, blink, gazeX, gazeY) {
    const aberto = 1 - clamp(blink, 0, 1);
    const rx = 12.5;
    const ry = Math.max(1.1, 7.4 * aberto);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - rx, cy + 0.5);
    ctx.quadraticCurveTo(cx, cy - ry * 1.25, cx + rx, cy + 0.5);
    ctx.quadraticCurveTo(cx, cy + ry * 1.15, cx - rx, cy + 0.5);
    ctx.closePath();

    if (aberto > 0.12) {
      const sclera = ctx.createLinearGradient(cx, cy - ry, cx, cy + ry);
      sclera.addColorStop(0, "#D6CBC4");
      sclera.addColorStop(0.35, "#FAF6F2");
      sclera.addColorStop(1, "#EFE7E1");
      ctx.fillStyle = sclera;
      ctx.fill();

      ctx.save();
      ctx.clip();

      const ix = cx + gazeX * 4.3;
      const iy = cy + gazeY * 2.9;
      const irisGrad = ctx.createRadialGradient(ix, iy + 1, 1, ix, iy, 6.2);
      irisGrad.addColorStop(0, "#1A0D07");
      irisGrad.addColorStop(0.55, "#3E2215");
      irisGrad.addColorStop(0.88, "#563220");
      irisGrad.addColorStop(1, "#160A05");
      ctx.beginPath();
      ctx.arc(ix, iy, 6.0, 0, Math.PI * 2);
      ctx.fillStyle = irisGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(ix, iy, 2.7, 0, Math.PI * 2);
      ctx.fillStyle = "#080402";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(ix - 1.8, iy - 1.6, 1.5, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.fill();
      ctx.restore();
    }

    ctx.beginPath();
    ctx.moveTo(cx - rx - 1, cy + 0.5);
    ctx.quadraticCurveTo(cx, cy - ry * 1.32, cx + rx + 1, cy + 0.5);
    ctx.strokeStyle = "#160E0A";
    ctx.lineWidth = aberto > 0.15 ? 2.4 : 2.0;
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.restore();
  }

  function desenharBocaEBigode(cx, cy, jaw, width, smile, tuck, press) {
    const halfW = 17.5 * width;
    const openH = 12.8 * jaw;
    const cornerY = cy - smile * 3.8 + jaw * 1.4;
    const upperY = cy - openH * 0.28 + press * 1.3;
    const lowerY = cy + openH * 0.88 - tuck * 3.0 - press * 1.0;

    ctx.save();
    if (openH > 1.3 && press < 0.6) {
      ctx.beginPath();
      ctx.moveTo(cx - halfW * 0.88, cornerY);
      ctx.quadraticCurveTo(cx, cy - openH * 0.32, cx + halfW * 0.88, cornerY);
      ctx.quadraticCurveTo(cx, cy + openH * 1.08, cx - halfW * 0.88, cornerY);
      ctx.closePath();
      ctx.fillStyle = "#48151D";
      ctx.fill();
      ctx.save();
      ctx.clip();
      if (openH > 1.8 || tuck > 0.3) {
        ctx.fillStyle = "#F5EFEA";
        ctx.fillRect(cx - halfW * 0.62, cy - openH * 0.3, halfW * 1.24, Math.min(4.6, openH * 0.46 + 1.1));
      }
      if (openH > 4.6) {
        ctx.fillStyle = "#B85C65";
        ctx.beginPath();
        ctx.ellipse(cx, cy + openH * 0.88, halfW * 0.52, openH * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.beginPath();
    ctx.moveTo(cx - halfW, cornerY);
    ctx.quadraticCurveTo(cx - halfW * 0.42, upperY - 4.0, cx - 2.8, upperY - 2.6);
    ctx.quadraticCurveTo(cx, upperY - 1.4, cx + 2.8, upperY - 2.6);
    ctx.quadraticCurveTo(cx + halfW * 0.42, upperY - 4.0, cx + halfW, cornerY);
    ctx.quadraticCurveTo(cx, upperY + 1.1, cx - halfW, cornerY);
    ctx.closePath();
    ctx.fillStyle = "#62332B";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx - halfW * 0.92, cornerY);
    ctx.quadraticCurveTo(cx, lowerY + 6.5, cx + halfW * 0.92, cornerY);
    ctx.quadraticCurveTo(cx, lowerY + 0.4, cx - halfW * 0.92, cornerY);
    ctx.closePath();
    ctx.fillStyle = "#7D443B";
    ctx.fill();

    if (openH <= 1.5 || press >= 0.5) {
      ctx.beginPath();
      ctx.moveTo(cx - halfW * 0.95, cornerY);
      ctx.quadraticCurveTo(cx, cy + (1 - smile) * 1.5, cx + halfW * 0.95, cornerY);
      ctx.strokeStyle = "rgba(38, 16, 12, 0.78)";
      ctx.lineWidth = press >= 0.5 ? 2.0 : 1.4;
      ctx.lineCap = "round";
      ctx.stroke();
    }

    // Bigode desenhado acompanhando o lábio superior
    ctx.fillStyle = "#16110E";
    ctx.beginPath();
    ctx.moveTo(cx - halfW - 3.2, cornerY - 1.2);
    ctx.quadraticCurveTo(cx - halfW * 0.5, upperY - 9.5, cx - 2.0, upperY - 6.8);
    ctx.quadraticCurveTo(cx, upperY - 5.4, cx + 2.0, upperY - 6.8);
    ctx.quadraticCurveTo(cx + halfW * 0.5, upperY - 9.5, cx + halfW + 3.2, cornerY - 1.2);
    ctx.quadraticCurveTo(cx + halfW * 0.45, upperY - 2.6, cx, upperY - 2.0);
    ctx.quadraticCurveTo(cx - halfW * 0.45, upperY - 2.6, cx - halfW - 3.2, cornerY - 1.2);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx - 5.0, lowerY + 6.8);
    ctx.lineTo(cx + 5.0, lowerY + 6.8);
    ctx.quadraticCurveTo(cx, lowerY + 14.5, cx - 5.0, lowerY + 6.8);
    ctx.closePath();
    ctx.fillStyle = "rgba(22, 17, 14, 0.88)";
    ctx.fill();
    ctx.restore();
  }

  function desenhar() {
    if (!ctx || !canvas) return;
    ctx.clearRect(0, 0, W, H);

    const corNeon = corTema("--accent-neon", "#80FFFF");
    const corForte = corTema("--accent-strong", "#0052CC");

    const jawDrop = st.jaw * 4.2;
    const headShiftX = st.gazeX * 4.4 + st.bodyLean * 42;
    const headShiftY = st.gazeY * 2.5 + st.bodyShiftY * 0.65 + st.headNod * 0.5;

    // 1. Fundo radial luminoso
    const bg = ctx.createRadialGradient(160, 142, 24, 160, 160, 172);
    bg.addColorStop(0, "#FFFFFF");
    bg.addColorStop(0.55, corNeon);
    bg.addColorStop(1, corForte);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 2. METADE DE TRÁS DAS ÓRBITAS ATÔMICAS (passam por trás do SamuraBot)
    desenharOrbitas(false);

    // 3. TRONCO, REGATA VERMELHA & CORRENTES
    ctx.save();
    ctx.translate(160, 262 + st.bodyShiftY);
    ctx.rotate(st.bodyLean);
    ctx.translate(-160, -262);

    // Ombros e peitoral conectados
    const skinBody = ctx.createLinearGradient(80, 224, 240, 320);
    skinBody.addColorStop(0, "#9A6242");
    skinBody.addColorStop(0.5, "#7E4B30");
    skinBody.addColorStop(1, "#5C331E");
    ctx.fillStyle = skinBody;
    ctx.beginPath();
    ctx.moveTo(64, 330);
    ctx.quadraticCurveTo(72, 232, 122, 224);
    ctx.lineTo(198, 224);
    ctx.quadraticCurveTo(248, 232, 256, 330);
    ctx.closePath();
    ctx.fill();

    // Regata vermelha
    const shirtGrad = ctx.createLinearGradient(96, 224, 224, 330);
    shirtGrad.addColorStop(0, "#E53935");
    shirtGrad.addColorStop(0.55, "#C62828");
    shirtGrad.addColorStop(1, "#8E1919");
    ctx.fillStyle = shirtGrad;
    ctx.beginPath();
    ctx.moveTo(88, 330);
    ctx.quadraticCurveTo(92, 274, 108, 230);
    ctx.lineTo(128, 224);
    ctx.quadraticCurveTo(160, 254, 192, 224);
    ctx.lineTo(212, 230);
    ctx.quadraticCurveTo(228, 274, 232, 330);
    ctx.closePath();
    ctx.fill();

    // Pescoço
    const neckGrad = ctx.createLinearGradient(138, 194, 182, 244);
    neckGrad.addColorStop(0, "#5A321D");
    neckGrad.addColorStop(0.45, "#875236");
    neckGrad.addColorStop(1, "#6E3F27");
    ctx.fillStyle = neckGrad;
    ctx.beginPath();
    ctx.moveTo(138, 196);
    ctx.lineTo(182, 196);
    ctx.lineTo(188, 236);
    ctx.quadraticCurveTo(160, 252, 132, 236);
    ctx.closePath();
    ctx.fill();

    // Correntes pesadas (prata + ouro com balanço físico)
    const sw = st.chainSway;
    desenharCorrente(132, 226, 160 + sw * 0.7, 290, 188, 226, 18, 2.9, ["#ECEFF4", "#BAC3CE", "#5E6772"]);
    ctx.save();
    ctx.translate(160 + sw * 0.75, 290);
    ctx.rotate(sw * 0.015);
    roundBox(-5, -2, 10, 15, 2.2);
    ctx.fillStyle = "#D5DCE4";
    ctx.fill();
    ctx.strokeStyle = "#626C78";
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();

    desenharCorrente(124, 226, 160 + sw * 0.85, 276, 196, 226, 14, 5.5, ["#F2C95A", "#C99426", "#78530A"]);
    desenharCorrente(118, 228, 160 + sw * 1.1, 310, 202, 228, 16, 6.4, ["#F7D36B", "#D19D2E", "#75510A"]);
    ctx.restore();

    // 4. CABEÇA COMPLETA
    ctx.save();
    ctx.translate(160 + headShiftX, 152 + headShiftY);
    ctx.rotate(st.headTilt);

    // Volume do cabelo crespo
    for (const p of AFRO_PUFFS) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.tone === 2 ? "#211C1A" : (p.tone === 1 ? "#171312" : "#100D0C");
      ctx.fill();
    }

    // Orelhas
    ctx.fillStyle = "#77462C";
    ctx.beginPath(); ctx.ellipse(-46, 9, 7.5, 14, -0.1, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(46, 9, 7.5, 14, 0.1, 0, Math.PI * 2); ctx.fill();

    // Rosto esculpido
    const faceGrad = ctx.createRadialGradient(-10, -14, 10, 0, 12, 70);
    faceGrad.addColorStop(0, "#A96F4D");
    faceGrad.addColorStop(0.55, "#875135");
    faceGrad.addColorStop(1, "#5A321D");
    ctx.beginPath();
    ctx.moveTo(-45, -16);
    ctx.bezierCurveTo(-47, -64, 47, -64, 45, -16);
    ctx.bezierCurveTo(45, 22, 30, 56 + jawDrop * 0.65, 0, 62 + jawDrop);
    ctx.bezierCurveTo(-30, 56 + jawDrop * 0.65, -45, 22, -45, -16);
    ctx.closePath();
    ctx.fillStyle = faceGrad;
    ctx.fill();

    // Barba bem aparada no contorno do maxilar
    ctx.beginPath();
    ctx.moveTo(-43, 7);
    ctx.bezierCurveTo(-43, 38, -24, 61 + jawDrop, 0, 64 + jawDrop);
    ctx.bezierCurveTo(24, 61 + jawDrop, 43, 38, 43, 7);
    ctx.quadraticCurveTo(37, 27, 23, 42 + jawDrop * 0.4);
    ctx.quadraticCurveTo(0, 50 + jawDrop * 0.5, -23, 42 + jawDrop * 0.4);
    ctx.quadraticCurveTo(-37, 27, -43, 7);
    ctx.closePath();
    ctx.fillStyle = "rgba(20, 15, 12, 0.8)";
    ctx.fill();

    // Nariz
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.quadraticCurveTo(2, 5, 0.5, 14);
    ctx.strokeStyle = "rgba(232, 178, 140, 0.42)";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-10, 15);
    ctx.quadraticCurveTo(0, 20, 10, 15);
    ctx.strokeStyle = "rgba(56, 26, 14, 0.52)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Olhos
    desenharOlho(-21, -5, st.blinkL, st.gazeX, st.gazeY);
    desenharOlho(21, -5, st.blinkR, st.gazeX, st.gazeY);

    // Sobrancelhas
    const liftL = st.expressao === "focado" ? -3.0 : (st.expressao === "apontando" ? -1.8 : -0.9);
    const liftR = st.expressao === "apontando" ? -4.2 : (st.expressao === "focado" ? 0.8 : -0.9);
    const talkLift = st.falando ? -st.jaw * 2.2 : 0;

    ctx.strokeStyle = "#17110E";
    ctx.lineWidth = 4.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-34, -18 + liftL + talkLift);
    ctx.quadraticCurveTo(-21, -22 + liftL + talkLift, -9, -17 + talkLift);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(9, -17 + talkLift);
    ctx.quadraticCurveTo(21, -22 + liftR + talkLift, 34, -18 + liftR + talkLift);
    ctx.stroke();

    // Boca + bigode
    desenharBocaEBigode(0, 32 + jawDrop * 0.35, st.jaw, st.width, st.smile, st.tuck, st.press);

    // Raiz do cabelo na testa
    ctx.fillStyle = "#161210";
    ctx.beginPath();
    ctx.moveTo(-45, -20);
    ctx.bezierCurveTo(-43, -61, 43, -61, 45, -20);
    ctx.bezierCurveTo(32, -46, 14, -50, 0, -50);
    ctx.bezierCurveTo(-14, -50, -32, -46, -45, -20);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // 5. DOIS BRAÇOS 100% CONECTADOS NOS OMBROS REAIS
    const shL = pontoNoTronco(-68, -14);
    const shR = pontoNoTronco(68, -14);

    desenharBracoConectado(shL.x, shL.y, st.elLX, st.elLY, st.wrLX, st.wrLY, st.poseL, true, false);
    desenharBracoConectado(shR.x, shR.y, st.elRX, st.elRY, st.wrRX, st.wrRY, st.poseR, false, true);

    // 6. METADE DA FRENTE DAS ÓRBITAS ATÔMICAS (passam POR CIMA dele em 3D!)
    desenharOrbitas(true);
  }

  let ultimoTs = 0;
  function loop(ts) {
    if (!rodando) return;
    const dt = ultimoTs ? Math.min(0.05, (ts - ultimoTs) / 1000) : 0.016;
    ultimoTs = ts;

    if (canvas && canvas.offsetParent !== null) {
      atualizarFisica(dt);
      desenhar();
    }
    requestAnimationFrame(loop);
  }

  function init(canvasEl) {
    canvas = canvasEl;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (!rodando) {
      rodando = true;
      ultimoTs = 0;
      requestAnimationFrame(loop);
    }
  }

  return { init, setExpressao, olharPara, iniciarFala, sincronizarIndice, pararFala, conectarAnalyser };
})();
