/* Funções compartilhadas pelas três páginas */
(function () {
  const cfg = window.CONFIG || {};
  const configurado = cfg.SUPABASE_URL && !cfg.SUPABASE_URL.includes("SEU-PROJETO") &&
    cfg.SUPABASE_KEY && !cfg.SUPABASE_KEY.includes("COLE-AQUI");

  const sb = configurado && window.supabase ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY) : null;

  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") e.className = v;
      else if (k === "style") e.style.cssText = v;
      else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
      else if (k === "value") e.value = v;
      else if (k === "checked") e.checked = !!v;
      else e.setAttribute(k, v === true ? "" : String(v));
    }
    for (const c of kids.flat(Infinity)) {
      if (c == null || c === false) continue;
      e.append(c instanceof Node ? c : String(c));
    }
    return e;
  }

  const brl = (v) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const num = (v) => Number(v || 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
  const qtd = (v, un) => num(v) + " " + (un || "");
  const digitos = (s) => String(s || "").replace(/\D/g, "");

  function foneBR(s) {
    let d = digitos(s);
    if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
    if (d.length === 11) return "(" + d.slice(0, 2) + ") " + d.slice(2, 7) + "-" + d.slice(7);
    if (d.length === 10) return "(" + d.slice(0, 2) + ") " + d.slice(2, 6) + "-" + d.slice(6);
    return d;
  }

  function waLink(numero, msg) {
    let d = digitos(numero);
    if (d.length <= 11) d = "55" + d;
    return "https://wa.me/" + d + (msg ? "?text=" + encodeURIComponent(msg) : "");
  }

  function dataHora(iso) {
    const d = new Date(iso);
    return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) + " " +
      d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }

  function tempoRestante(iso) {
    const ms = new Date(iso) - new Date();
    if (ms <= 0) return "vencida";
    const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
    return h > 0 ? h + " h " + m + " min" : m + " min";
  }

  function ha(iso) {
    const min = Math.round((new Date() - new Date(iso)) / 60000);
    if (min < 1) return "agora";
    if (min < 60) return "há " + min + " min";
    const h = Math.round(min / 60);
    if (h < 48) return "há " + h + " h";
    return "há " + Math.round(h / 24) + " dias";
  }

  // Só aceita imagens do próprio site (img/...) ou https
  function imgSegura(url) {
    if (!url) return null;
    const u = String(url).trim();
    if (/^https:\/\//i.test(u)) return u;
    if (/^img\/[\w.\-]+$/i.test(u)) return (window.FOTOS && window.FOTOS[u]) || u;
    return null;
  }

  let toastTimer;
  function toast(msg, erro) {
    let t = document.getElementById("toast");
    if (!t) { t = h("div", { id: "toast", role: "status" }); document.body.append(t); }
    t.textContent = msg;
    t.className = "toast show" + (erro ? " erro" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.className = "toast"), 3500);
  }

  const ERROS = {
    vendedor_nao_encontrado: "Este link de vendedor não existe ou foi desativado.",
    whatsapp_invalido: "Confira o número de WhatsApp (com DDD).",
    dados_invalidos: "Preencha o nome da empresa e o seu nome.",
    cliente_nao_encontrado: "Não encontramos cadastro com esse WhatsApp. Faça o cadastro.",
    cliente_invalido: "Seu acesso expirou. Entre de novo com o seu WhatsApp.",
    vendedor_inativo: "Este vendedor não está atendendo no momento.",
    itens_invalidos: "Escolha pelo menos um produto.",
    quantidade_invalida: "Confira as quantidades.",
    produto_indisponivel: "Um dos produtos ficou indisponível. Atualize a página.",
    "Invalid login credentials": "E-mail ou senha incorretos."
  };
  function msgErro(e) {
    const m = (e && (e.message || e.error_description || e.msg)) || String(e || "");
    for (const k of Object.keys(ERROS)) if (m.includes(k)) return ERROS[k];
    return "Algo deu errado. Tente de novo. (" + m.slice(0, 120) + ")";
  }

  function avisoConfig(root) {
    root.replaceChildren(h("div", { class: "centro" }, h("div", { class: "card", style: "max-width:460px" },
      h("h1", {}, "Falta configurar"),
      h("p", { class: "muted" }, "Abra o arquivo config.js e coloque a URL e a chave pública do seu projeto no Supabase. Veja o LEIA-ME.")
    )));
  }

  function marca(sub) {
    return h("div", { class: "marca" },
      h("div", { class: "logo" }, cfg.SIGLA || "LS"),
      h("div", { class: "col" }, h("strong", {}, cfg.EMPRESA || ""), sub ? h("span", { class: "muted small" }, sub) : null));
  }

  window.App = { cfg, sb, configurado, h, brl, num, qtd, digitos, foneBR, waLink, dataHora, tempoRestante, ha, imgSegura, toast, msgErro, avisoConfig, marca };
})();
