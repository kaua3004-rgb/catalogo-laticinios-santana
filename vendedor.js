/* Área do vendedor: login, visão geral, reservas, clientes */
(function () {
  const { sb, h, brl, qtd, waLink, foneBR, dataHora, tempoRestante, ha, toast, msgErro, avisoConfig, marca, cfg } = App;
  const root = document.getElementById("root");
  if (!sb) return avisoConfig(root);

  let eu = null, reservas = [], clientes = [], aba = "geral", filtro = "aguardando", timer = null;

  // ---------- Login ----------
  function telaLogin(aviso) {
    const email = h("input", { id: "email", type: "email", autocomplete: "username", inputmode: "email" });
    const senha = h("input", { id: "senha", type: "password", autocomplete: "current-password" });
    const botao = h("button", { class: "btn btn-pri btn-bloco", type: "submit" }, "Entrar");
    async function entrar(ev) {
      ev.preventDefault();
      botao.disabled = true;
      const { error } = await sb.auth.signInWithPassword({ email: email.value.trim(), password: senha.value });
      botao.disabled = false;
      if (error) return toast(msgErro(error), true);
      iniciar();
    }
    async function esqueci() {
      if (!email.value.trim()) return toast("Digite seu e-mail primeiro.", true);
      const { error } = await sb.auth.resetPasswordForEmail(email.value.trim(), { redirectTo: location.origin + location.pathname });
      toast(error ? msgErro(error) : "Se o e-mail estiver cadastrado, você vai receber um link para criar uma nova senha.", !!error);
    }
    root.replaceChildren(h("div", { class: "centro" },
      h("form", { class: "card stack", style: "max-width:420px;width:100%", onsubmit: entrar },
        marca("Área do vendedor"),
        h("h1", {}, "Entrar"),
        aviso ? h("p", { class: "small", style: "color:#A1261A" }, aviso) : h("p", { class: "muted" }, "Use o e-mail e a senha que a administração passou para você."),
        h("label", { class: "campo", for: "email" }, "E-mail", email),
        h("label", { class: "campo", for: "senha" }, "Senha", senha),
        botao,
        h("button", { type: "button", class: "btn-link small", onclick: esqueci }, "Esqueci minha senha"))));
    email.focus();
  }

  function telaNovaSenha() {
    const senha = h("input", { id: "nova", type: "password", autocomplete: "new-password", minlength: "8" });
    const botao = h("button", { class: "btn btn-pri btn-bloco", type: "submit" }, "Salvar senha");
    root.replaceChildren(h("div", { class: "centro" },
      h("form", { class: "card stack", style: "max-width:420px;width:100%", onsubmit: async (ev) => {
        ev.preventDefault();
        if (senha.value.length < 8) return toast("Use pelo menos 8 caracteres.", true);
        botao.disabled = true;
        const { error } = await sb.auth.updateUser({ password: senha.value });
        botao.disabled = false;
        if (error) return toast(msgErro(error), true);
        toast("Senha salva.");
        history.replaceState(null, "", location.pathname);
        iniciar();
      } },
        marca("Área do vendedor"), h("h1", {}, "Criar nova senha"),
        h("label", { class: "campo", for: "nova" }, "Nova senha (mínimo 8 caracteres)", senha), botao)));
  }

  // ---------- Dados ----------
  async function carregar() {
    await sb.rpc("cancelar_vencidas");
    const [r, c] = await Promise.all([
      sb.from("reservas").select("*, clientes(loja, nome, whatsapp), reserva_itens(nome, quantidade, unidade, subtotal)")
        .eq("vendedor_id", eu.id).order("criado_em", { ascending: false }).limit(500),
      sb.from("clientes").select("*").eq("vendedor_id", eu.id).order("criado_em", { ascending: false })
    ]);
    if (r.error) toast(msgErro(r.error), true); else reservas = r.data || [];
    if (c.error) toast(msgErro(c.error), true); else clientes = c.data || [];
  }

  // Marca como paga e, ao mesmo tempo, abre o WhatsApp do cliente com a confirmação.
  // É um link de verdade (abre na hora, sem bloqueio no iPhone); a atualização roda junto.
  function confirmarPagamento(ev, r) {
    if (!confirm("Confirmar o pagamento da reserva nº " + r.id + " (" + brl(r.total) + ")?")) { ev.preventDefault(); return; }
    mudarStatus(r, "paga");
  }

  async function mudarStatus(r, status) {
    if (status === "cancelada" && !confirm("Cancelar a reserva nº " + r.id + "?")) return;
    const campos = status === "paga" ? { status, pago_em: new Date().toISOString() } : { status, cancelado_em: new Date().toISOString() };
    const { error } = await sb.from("reservas").update(campos).eq("id", r.id);
    if (error) return toast(msgErro(error), true);
    toast(status === "paga" ? "Reserva marcada como paga." : "Reserva cancelada.");
    await carregar(); render();
  }

  // ---------- Telas ----------
  const linkCliente = () => location.origin + location.pathname.replace(/[^/]*$/, "") + "catalogo.html?v=" + eu.slug;
  const iniciais = (s) => String(s || "?").trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase();
  const itensTxt = (r) => (r.reserva_itens || []).map((i) => qtd(i.quantidade, i.unidade) + " " + i.nome).join(" · ");

  function copiar(txt) {
    if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toast("Copiado!"), () => toast("Não deu para copiar.", true));
    else toast("Copie manualmente: " + txt);
  }

  function cartaoReserva(r, compacto) {
    const c = r.clientes || {};
    const aguardando = r.status === "aguardando";
    const cobrar = "Olá " + (c.nome || "") + "! Aqui é " + eu.nome + " da " + cfg.EMPRESA + ". Sobre a sua reserva nº " + r.id +
      " (" + itensTxt(r) + "), total estimado " + brl(r.total) + ". Vamos combinar o pagamento e a entrega?";
    const confirmacao = "Olá " + (c.nome || "") + "! Confirmamos o pagamento da sua reserva nº " + r.id + " (" + itensTxt(r) + "), no valor de " +
      brl(r.total) + ". Obrigado pela compra! " + eu.nome + " · " + cfg.EMPRESA;
    const tag = aguardando ? h("span", { class: "tag tag-amarelo" }, "Vence em " + tempoRestante(r.expira_em))
      : r.status === "paga" ? h("span", { class: "tag tag-verde" }, "Paga") : h("span", { class: "tag tag-cinza" }, "Cancelada");
    if (compacto) {
      return h("div", { class: "row" }, h("div", { class: "avatar" }, iniciais(c.loja)),
        h("div", { class: "col grow" }, h("strong", { class: "small" }, (c.loja || "Cliente") + " · nº " + r.id),
          h("span", { class: "small muted" }, itensTxt(r))),
        h("div", { class: "col", style: "align-items:flex-end" }, h("strong", { class: "small" }, brl(r.total)),
          h("span", { class: "small", style: "color:#9A3412" }, tempoRestante(r.expira_em))));
    }
    return h("div", { class: "card stack reserva" },
      h("div", { class: "row between", style: "align-items:flex-start" },
        h("div", { class: "col" }, h("strong", {}, (c.loja || "Cliente") + " · nº " + r.id),
          h("span", { class: "small muted" }, (c.nome || "") + " · " + foneBR(c.whatsapp))), tag),
      h("div", { class: "itens" }, itensTxt(r)),
      h("div", { class: "row between" }, h("strong", { style: "font-size:18px" }, brl(r.total)), h("span", { class: "small muted" }, "Reservado " + ha(r.criado_em))),
      aguardando ? h("div", { class: "row wrap" },
        h("a", { class: "btn btn-sec mini grow", href: waLink(c.whatsapp, cobrar), target: "_blank", rel: "noopener" }, "Cobrar no WhatsApp"),
        h("a", { class: "btn btn-pri mini grow", href: waLink(c.whatsapp, confirmacao), target: "_blank", rel: "noopener", onclick: (ev) => confirmarPagamento(ev, r) }, "Confirmar pagamento"),
        h("button", { class: "btn btn-perigo mini", type: "button", onclick: () => mudarStatus(r, "cancelada") }, "Cancelar"))
        : h("a", { class: "btn-link small", href: waLink(c.whatsapp, "Olá " + (c.nome || "") + "!"), target: "_blank", rel: "noopener" }, "Falar no WhatsApp"));
  }

  function telaGeral() {
    const agu = reservas.filter((r) => r.status === "aguardando");
    const ini = new Date(); ini.setDate(1); ini.setHours(0, 0, 0, 0);
    const pagasMes = reservas.filter((r) => r.status === "paga" && new Date(r.pago_em || r.criado_em) >= ini);
    const somaAgu = agu.reduce((s, r) => s + Number(r.total), 0);
    const somaPago = pagasMes.reduce((s, r) => s + Number(r.total), 0);
    const semana = clientes.filter((c) => new Date() - new Date(c.criado_em) < 7 * 864e5).length;
    const link = linkCliente();
    const convite = "Olá! Veja o catálogo da " + cfg.EMPRESA + " e reserve seus queijos por aqui: " + link;
    const hora = new Date().getHours();
    const saud = hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";
    const urgentes = agu.slice().sort((a, b) => new Date(a.expira_em) - new Date(b.expira_em)).slice(0, 5);

    return h("div", { class: "conteudo" },
      h("div", {}, h("h1", {}, saud + ", " + eu.nome), h("p", { class: "small muted" }, new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }))),
      h("div", { class: "stats" },
        h("div", { class: "stat" }, h("span", { class: "small muted" }, "Aguardando pagamento"), h("div", { class: "v" }, brl(somaAgu)), h("span", { class: "small muted" }, agu.length + " reservas")),
        h("div", { class: "stat" }, h("span", { class: "small muted" }, "Pago no mês"), h("div", { class: "v", style: "color:var(--verde)" }, brl(somaPago)), h("span", { class: "small muted" }, pagasMes.length + " reservas")),
        h("div", { class: "stat dest" }, h("span", { class: "small muted" }, "Minha comissão no mês"), h("div", { class: "v" }, brl(somaPago * Number(eu.comissao || 0) / 100)), h("span", { class: "small muted" }, App.num(eu.comissao) + "% sobre o pago")),
        h("div", { class: "stat" }, h("span", { class: "small muted" }, "Meus clientes"), h("div", { class: "v" }, String(clientes.length)), h("span", { class: "small muted" }, semana + " novos na semana"))),
      h("div", { class: "card stack" },
        h("strong", {}, "Seu link para clientes"),
        h("span", { class: "small muted" }, "Quem se cadastra por ele fica com você. As reservas aparecem aqui."),
        h("div", { class: "link-box" }, h("code", {}, link), h("button", { class: "btn btn-sec mini", type: "button", onclick: () => copiar(link) }, "Copiar")),
        h("a", { class: "btn btn-zap btn-bloco", href: "https://wa.me/?text=" + encodeURIComponent(convite), target: "_blank", rel: "noopener" }, "Enviar convite no WhatsApp")),
      h("div", { class: "card stack" },
        h("div", { class: "row between" }, h("strong", {}, "Cobrar primeiro"), h("button", { class: "btn-link small", type: "button", onclick: () => { aba = "reservas"; filtro = "aguardando"; render(); } }, "Ver todas")),
        urgentes.length ? urgentes.map((r) => cartaoReserva(r, true)) : h("p", { class: "small muted" }, "Nenhuma reserva aguardando pagamento.")));
  }

  function telaReservas() {
    const cont = (s) => reservas.filter((r) => r.status === s).length;
    const lista = reservas.filter((r) => r.status === filtro);
    if (filtro === "aguardando") lista.sort((a, b) => new Date(a.expira_em) - new Date(b.expira_em));
    return [
      h("div", { class: "abas", role: "tablist" },
        [["aguardando", "Aguardando"], ["paga", "Pagas"], ["cancelada", "Canceladas"]].map(([k, t]) =>
          h("button", { type: "button", role: "tab", "aria-selected": filtro === k ? "true" : "false", class: filtro === k ? "on" : "", onclick: () => { filtro = k; render(); } }, t + " (" + cont(k) + ")"))),
      h("div", { class: "conteudo" }, lista.length ? lista.map((r) => cartaoReserva(r)) : h("div", { class: "vazio" }, "Nada por aqui."))
    ];
  }

  function telaClientes() {
    return h("div", { class: "conteudo" },
      h("h1", {}, "Meus clientes"),
      clientes.length ? clientes.map((c) => {
        const rs = reservas.filter((r) => r.cliente_id === c.id && r.status === "paga");
        return h("div", { class: "card row" }, h("div", { class: "avatar" }, iniciais(c.loja)),
          h("div", { class: "col grow" }, h("strong", {}, c.loja), h("span", { class: "small muted" }, c.nome + " · " + foneBR(c.whatsapp)),
            h("span", { class: "small muted" }, "Compras pagas: " + rs.length + " · desde " + new Date(c.criado_em).toLocaleDateString("pt-BR"))),
          h("a", { class: "btn btn-sec mini", href: waLink(c.whatsapp, "Olá " + c.nome + "!"), target: "_blank", rel: "noopener" }, "WhatsApp"));
      }) : h("div", { class: "vazio" }, "Ainda ninguém se cadastrou pelo seu link."));
  }

  function render() {
    const nAgu = reservas.filter((r) => r.status === "aguardando").length;
    const corpo = aba === "reservas" ? telaReservas() : aba === "clientes" ? telaClientes() : telaGeral();
    const nav = (k, t, badge) => h("button", { type: "button", class: aba === k ? "on" : "", "aria-current": aba === k ? "page" : null, onclick: () => { aba = k; render(); window.scrollTo(0, 0); } },
      h("span", {}, t, badge ? h("span", { class: "badge" }, String(badge)) : null));
    root.replaceChildren(h("div", { class: "app" },
      h("header", { class: "topo-claro row between" }, marca(eu.slug),
        h("div", { class: "row" },
          eu.admin ? h("a", { class: "btn btn-sec mini", href: "admin.html" }, "Administração") : null,
          h("button", { class: "btn-link small", type: "button", onclick: async () => { await sb.auth.signOut(); clearInterval(timer); telaLogin(); } }, "Sair"))),
      corpo,
      h("nav", { class: "nav", "aria-label": "Menu" }, h("div", { class: "dentro" },
        nav("geral", "Visão geral"), nav("reservas", "Reservas", nAgu), nav("clientes", "Clientes"),
        h("button", { type: "button", onclick: () => window.open(linkCliente(), "_blank", "noopener") }, h("span", {}, "Catálogo"))))));
  }

  async function iniciar() {
    if (/type=(recovery|invite)/.test(location.hash)) return telaNovaSenha();
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return telaLogin();
    const { data, error } = await sb.rpc("meu_perfil");
    if (error || !data) { await sb.auth.signOut(); return telaLogin("Este e-mail não está cadastrado como vendedor ativo. Fale com a administração."); }
    eu = data;
    await carregar();
    render();
    clearInterval(timer);
    timer = setInterval(async () => {
      if (document.hidden || document.querySelector(".modal-fundo")) return;
      const antes = reservas.filter((r) => r.status === "aguardando").length;
      await carregar();
      const depois = reservas.filter((r) => r.status === "aguardando").length;
      if (depois > antes) toast("Nova reserva chegou!");
      const foco = document.activeElement && document.activeElement.tagName === "INPUT";
      if (!foco) render();
    }, 30000);
  }

  sb.auth.onAuthStateChange((ev) => { if (ev === "PASSWORD_RECOVERY") telaNovaSenha(); });
  iniciar().catch((e) => telaLogin(msgErro(e)));
})();
