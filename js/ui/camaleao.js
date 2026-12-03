window.SamuraCamaleao = (() => {
  const THEME_KEY = "af_tema_anual_v2";

  const TEMAS = [
    { id: "brisa",     nome: "Brisa",            icone: "☀️", particles: ["✦", "✧", "•"] },
    { id: "virada",    nome: "Virada",           icone: "🎆", particles: ["✨", "⭐", "🥂", "💫"] },
    { id: "carnaval",  nome: "Carnaval",         icone: "🎭", particles: ["🎊", "🎉", "✨", "🎵"] },
    { id: "pascoa",    nome: "Páscoa",           icone: "🐣", particles: ["✨", "🌸", "⭐", "💛"] },
    { id: "maes",      nome: "Mães",             icone: "💐", particles: ["🌸", "✨", "💖", "🌷"] },
    { id: "saojoao",   nome: "São João",         icone: "🔥", particles: ["🔥", "🌽", "✨", "⭐"] },
    { id: "brasil",    nome: "Festa Brasileira", icone: "🇧🇷", particles: ["⭐", "✨", "💚", "💛"] },
    { id: "primavera", nome: "Primavera",        icone: "🌻", particles: ["🌻", "🌼", "✨", "🦋"] },
    { id: "natal",     nome: "Natal",            icone: "🎄", particles: ["❄️", "✨", "⭐", "🎄"] }
  ];

  function buscarTema(id) {
    return TEMAS.find(t => t.id === id) || TEMAS[0];
  }

  function detectarFestaDaData() {
    const hoje = new Date();
    const m = hoje.getMonth() + 1;
    const d = hoje.getDate();

    if ((m === 12 && d >= 27) || (m === 1 && d <= 6)) return "virada";
    if (m === 2 || (m === 3 && d <= 8)) return "carnaval";
    if ((m === 3 && d >= 20) || (m === 4 && d <= 20)) return "pascoa";
    if (m === 5 && d <= 15) return "maes";
    if (m === 6) return "saojoao";
    if ((m === 7 && d <= 10) || (m === 9 && d <= 12)) return "brasil";
    if ((m === 9 && d >= 22) || m === 10) return "primavera";
    if (m === 12 && d <= 26) return "natal";
    return "brisa";
  }

  function detectarSazonal() {
    const salvo = localStorage.getItem(THEME_KEY);
    if (salvo && TEMAS.some(t => t.id === salvo)) return salvo;
    return detectarFestaDaData();
  }

  function renderParticulas(temaObj) {
    const layer = document.getElementById("fx-layer");
    if (!layer) return;
    layer.innerHTML = "";
    const icons = temaObj.particles;
    const total = temaObj.id === "brisa" ? 8 : 14;
    for (let i = 0; i < total; i++) {
      const span = document.createElement("span");
      span.className = "fx-particle";
      span.textContent = icons[i % icons.length];
      span.style.left = `${(i * 19 + 6) % 94}%`;
      span.style.animationDuration = `${7 + (i % 6) * 1.5}s`;
      span.style.animationDelay = `-${(i * 1.1) % 8}s`;
      span.style.fontSize = `${13 + (i % 3) * 4}px`;
      layer.appendChild(span);
    }
  }

  function aplicarTema(id) {
    const tema = buscarTema(id);
    document.body.setAttribute("data-tema", tema.id);
    localStorage.setItem(THEME_KEY, tema.id);
    const label = document.getElementById("tema-atual-label");
    if (label) label.textContent = `${tema.icone} ${tema.nome}`;
    renderParticulas(tema);
    return tema;
  }

  function proximoTema() {
    const atual = document.body.getAttribute("data-tema") || "brisa";
    const idx = TEMAS.findIndex(t => t.id === atual);
    const prox = TEMAS[(idx + 1) % TEMAS.length];
    return aplicarTema(prox.id);
  }

  return { aplicarTema, proximoTema, detectarSazonal, detectarFestaDaData, TEMAS };
})();
