/* Página do cliente: cadastro, catálogo, reserva */
(function () {
  const { sb, h, brl, qtd, waLink, foneBR, dataHora, tempoRestante, imgSegura, toast, msgErro, avisoConfig, marca, cfg } = App;
  const root = document.getElementById("root");
  if (!sb) return avisoConfig(root);

  const slug = (new URLSearchParams(location.search).get("v") || "").toLowerCase().replace(/[^a-z0-9-]/g, "");
  const KEY = "ls_cliente_" + slug;
  const CART = "ls_carrinho_" + slug;

  let vendedor = null, cliente = null, produtos = [], carrinho = {}, categoria = "Todos", busca = "", tela = "catalogo";

  try { cliente = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { cliente = null; }
  try { carrinho = JSON.parse(localStorage.getItem(CART) || "{}") || {}; } catch (e) { carrinho = {}; }
  const salvarCarrinho = () => { try { localStorage.setItem(CART, JSON.stringify(carrinho)); } catch (e) {} };

  function erroTela(titulo, texto) {
    root.replaceChildren(h("div", { class: "centro" }, h("div", { class: "card stack", style: "max-width:420px" },
      marca(), h("h1", {}, titulo), h("p", { class: "muted" }, texto))));
  }

  async function iniciar() {
    if (!slug) return erroTela("Link incompleto", "Peça ao seu vendedor o link do catálogo.");
    const { data, error } = await sb.rpc("vendedor_publico", { p_slug: slug });
    if (error) return erroTela("Não foi possível abrir", msgErro(error));
    if (!data) return erroTela("Link inválido", "Este link de vendedor não existe ou foi desativado.");
    vendedor = data;
    if (!cliente) return telaCadastro(false);
    await carregarProdutos();
    render();
  }

  async function carregarProdutos() {
    const { data, error } = await sb.from("produtos").select("*").eq("ativo", true).order("ordem").order("nome");
    if (error) { toast(msgErro(error), true); produtos = []; return; }
    produtos = data || [];
    for (const id of Object.keys(carrinho)) if (!produtos.find((p) => p.id === id)) delete carrinho[id];
  }

  // ---------- Cadastro ----------
  function telaCadastro(soEntrar) {
    const loja = h("input", { id: "loja", autocomplete: "organization", placeholder: "Ex.: Pizzaria Forno Bom" });
    const nome = h("input", { id: "nome", autocomplete: "name", placeholder: "Nome e sobrenome" });
    const zap = h("input", { id: "zap", type: "tel", inputmode: "tel", autocomplete: "tel", placeholder: "(11) 98765-4321" });
    const aceite = h("input", { type: "checkbox", id: "aceite" });
    const botao = h("button", { class: "btn btn-pri btn-bloco", type: "submit" }, soEntrar ? "Entrar" : "Ver o catálogo");

    async function enviar(ev) {
      ev.preventDefault();
      if (!soEntrar && !aceite.checked) return toast("Marque a caixa de autorização para continuar.", true);
      botao.disabled = true;
      const { data, error } = soEntrar
        ? await sb.rpc("entrar_cliente", { p_slug: slug, p_whatsapp: zap.value })
        : await sb.rpc("cadastrar_cliente", { p_slug: slug, p_loja: loja.value, p_nome: nome.value, p_whatsapp: zap.value });
      botao.disabled = false;
      if (error) return toast(msgErro(error), true);
      cliente = data;
      try { localStorage.setItem(KEY, JSON.stringify(cliente)); } catch (e) {}
      await carregarProdutos();
      tela = "catalogo";
      render();
    }

    root.replaceChildren(h("div", { class: "centro" },
      h("form", { class: "card stack", style: "max-width:440px;width:100%", onsubmit: enviar },
        marca("Queijos e laticínios"),
        h("span", { class: "tag tag-amarelo", style: "align-self:flex-start" }, "Catálogo para revenda"),
        h("h1", {}, soEntrar ? "Entrar com WhatsApp" : "Reserve seus queijos"),
        h("p", { class: "muted" }, "Você foi convidado por ", h("strong", { style: "color:var(--texto)" }, vendedor.nome),
          soEntrar ? ". Informe o WhatsApp que você usou no cadastro." : ". Faça um cadastro rápido para ver o catálogo e separar o que precisa."),
        soEntrar ? null : h("label", { class: "campo", for: "loja" }, "Nome da empresa", loja),
        soEntrar ? null : h("label", { class: "campo", for: "nome" }, "Seu nome", nome),
        h("label", { class: "campo", for: "zap" }, "WhatsApp", zap),
        soEntrar ? null : h("label", { class: "check", for: "aceite" }, aceite,
          "Usamos o nome da empresa, seu nome e telefone apenas para registrar sua reserva e para o seu vendedor entrar em contato."),
        botao,
        h("hr", { class: "sep" }),
        h("div", { class: "small muted", style: "text-align:center" },
          soEntrar ? "Ainda não tem cadastro? " : "Já tem cadastro? ",
          h("button", { type: "button", class: "btn-link", onclick: () => telaCadastro(!soEntrar) },
            soEntrar ? "Cadastrar" : "Entrar só com o WhatsApp")),
        h("p", { class: "small muted", style: "text-align:center;margin:0" }, "Sem senha. Seu acesso fica salvo neste aparelho.")
      )));
    (soEntrar ? zap : loja).focus();
  }

  // ---------- Catálogo ----------
  function totais() {
    let total = 0, itens = 0;
    for (const p of produtos) {
      const q = carrinho[p.id] || 0;
      if (q > 0) { total += q * Number(p.preco); itens++; }
    }
    return { total, itens };
  }

  function mudar(p, delta) {
    const passo = Number(p.passo) || 1;
    const atual = carrinho[p.id] || 0;
    const novo = Math.max(0, Math.round((atual + delta * passo) * 1000) / 1000);
    if (novo === 0) delete carrinho[p.id]; else carrinho[p.id] = novo;
    salvarCarrinho();
    render();
  }

  function cartaoProduto(p) {
    const img = imgSegura(p.imagem_url);
    const enc = /encomenda/i.test(p.categoria || "");
    const q = carrinho[p.id] || 0;
    return h("article", { class: "produto" },
      img ? h("img", { src: img, alt: p.nome, loading: "lazy" }) : h("div", { class: "semfoto" }, p.nome),
      h("div", { class: "corpo" },
        h("div", { class: "row between", style: "align-items:flex-start" },
          h("strong", { style: "font-size:16px;line-height:1.3" }, p.nome),
          p.categoria ? h("span", { class: "tag " + (enc ? "tag-laranja" : "tag-verde") }, p.categoria) : null),
        p.descricao ? h("p", { class: "small muted", style: "margin:0" }, p.descricao) : null,
        h("div", { class: "row between" },
          h("div", { class: "col" },
            h("span", { class: "preco" }, brl(p.preco) + "/" + p.unidade),
            p.peso_info ? h("span", { class: "small muted" }, p.peso_info) : null),
          h("div", { class: "stepper" },
            h("button", { class: "menos", type: "button", "aria-label": "Diminuir " + p.nome, onclick: () => mudar(p, -1), disabled: q <= 0 }, "−"),
            h("span", { class: "valor", "aria-live": "polite" }, qtd(q, p.unidade)),
            h("button", { class: "mais", type: "button", "aria-label": "Aumentar " + p.nome, onclick: () => mudar(p, 1) }, "+")))));
  }

  function telaCatalogo() {
    const cats = ["Todos", ...new Set(produtos.map((p) => p.categoria).filter(Boolean))];
    const termo = busca.trim().toLowerCase();
    const lista = produtos.filter((p) => (categoria === "Todos" || p.categoria === categoria) &&
      (!termo || (p.nome + " " + (p.descricao || "")).toLowerCase().includes(termo)));
    const { total, itens } = totais();

    const campoBusca = h("input", { "aria-label": "Buscar produto", placeholder: "Buscar produto", value: busca,
      oninput: (e) => { busca = e.target.value; const pos = e.target.selectionStart; render(); const n = document.getElementById("busca"); if (n) { n.focus(); n.setSelectionRange(pos, pos); } } });
    campoBusca.id = "busca";

    return [
      h("header", { class: "topo" },
        h("div", { class: "row between" },
          h("div", { class: "marca" }, h("div", { class: "logo" }, cfg.SIGLA || "LS"),
            h("div", { class: "col" }, h("strong", {}, "Olá, " + cliente.loja), h("span", { class: "muted small" }, "Seu vendedor: " + vendedor.nome))),
          vendedor.whatsapp ? h("a", { class: "btn btn-sec mini", href: waLink(vendedor.whatsapp, "Olá " + vendedor.nome + ", aqui é " + cliente.nome + " da " + cliente.loja + "."), target: "_blank", rel: "noopener" }, "WhatsApp") : null),
        h("label", { class: "busca" }, campoBusca)),
      h("div", { class: "conteudo" },
        cats.length > 2 ? h("div", { class: "chips", role: "group", "aria-label": "Categorias" },
          cats.map((c) => h("button", { type: "button", class: "chip" + (c === categoria ? " on" : ""), "aria-pressed": c === categoria ? "true" : "false", onclick: () => { categoria = c; render(); } }, c))) : null,
        lista.length ? lista.map(cartaoProduto) : h("div", { class: "vazio" }, produtos.length ? "Nenhum produto encontrado." : "Nenhum produto disponível no momento."),
        h("p", { class: "small muted", style: "text-align:center" }, "Produtos vendidos por peso: o valor final é confirmado na pesagem."),
        h("button", { type: "button", class: "btn-link", onclick: () => { tela = "minhas"; render(); } }, "Ver minhas reservas"),
        h("button", { type: "button", class: "btn-link small", onclick: sair }, "Não é " + cliente.nome + "? Sair")),
      h("div", { class: "barra" }, h("div", { class: "dentro" },
        h("div", { class: "col grow" },
          h("span", { class: "small muted" }, itens ? itens + (itens === 1 ? " produto" : " produtos") + " · valor estimado" : "Nenhum produto escolhido"),
          h("span", { class: "total" }, brl(total))),
        h("button", { class: "btn btn-pri", type: "button", disabled: !itens, onclick: confirmar }, "Reservar")))
    ];
  }

  function sair() {
    try { localStorage.removeItem(KEY); localStorage.removeItem(CART); } catch (e) {}
    cliente = null; carrinho = {};
    telaCadastro(true);
  }

  function confirmar() {
    const escolhidos = produtos.filter((p) => carrinho[p.id] > 0);
    const { total } = totais();
    const fundo = h("div", { class: "modal-fundo", onclick: (e) => { if (e.target === fundo) fundo.remove(); } });
    const btn = h("button", { class: "btn btn-pri btn-bloco", type: "button" }, "Confirmar reserva");
    btn.addEventListener("click", async () => {
      btn.disabled = true; btn.textContent = "Enviando…";
      const itens = escolhidos.map((p) => ({ produto_id: p.id, quantidade: carrinho[p.id] }));
      const { data, error } = await sb.rpc("criar_reserva", { p_token: cliente.token, p_itens: itens });
      if (error) {
        btn.disabled = false; btn.textContent = "Confirmar reserva";
        if (String(error.message).includes("cliente_invalido")) { fundo.remove(); toast(msgErro(error), true); return sair(); }
        return toast(msgErro(error), true);
      }
      fundo.remove();
      const resumo = escolhidos.map((p) => ({ nome: p.nome, q: carrinho[p.id], un: p.unidade, sub: carrinho[p.id] * Number(p.preco) }));
      carrinho = {}; salvarCarrinho();
      const link = telaSucesso(data, resumo);
      // Leva o cliente direto para o WhatsApp do vendedor responsável, com o pedido escrito
      if (link) setTimeout(() => { location.href = link; }, 700);
    });
    fundo.append(h("div", { class: "modal stack", role: "dialog", "aria-modal": "true", "aria-label": "Confirmar reserva" },
      h("h2", {}, "Confirmar reserva"),
      escolhidos.map((p) => h("div", { class: "linha-item" }, h("span", {}, qtd(carrinho[p.id], p.unidade) + " · " + p.nome), h("strong", {}, brl(carrinho[p.id] * Number(p.preco))))),
      h("hr", { class: "sep" }),
      h("div", { class: "linha-item" }, h("span", {}, "Total estimado"), h("strong", { class: "total" }, brl(total))),
      h("p", { class: "small muted" }, "Os produtos ficam separados por " + (cfg.PRAZO_HORAS || 24) + " horas. O valor final é confirmado na pesagem."),
      vendedor.whatsapp ? h("p", { class: "small", style: "margin:0" }, "Ao confirmar, você vai para o WhatsApp de ", h("strong", {}, vendedor.nome), " para enviar o pedido.") : null,
      btn,
      h("button", { class: "btn btn-sec btn-bloco", type: "button", onclick: () => fundo.remove() }, "Continuar escolhendo")));
    document.body.append(fundo);
  }

  function telaSucesso(r, resumo) {
    const msg = "Olá " + vendedor.nome + "! Fiz a reserva nº " + r.id + " pelo catálogo.\n" +
      resumo.map((i) => "• " + qtd(i.q, i.un) + " " + i.nome).join("\n") +
      "\nTotal estimado: " + brl(r.total) + "\n" + cliente.loja + " · " + cliente.nome;
    const link = vendedor.whatsapp ? waLink(vendedor.whatsapp, msg) : null;
    root.replaceChildren(h("div", { class: "app" }, h("div", { class: "conteudo", style: "padding-top:40px" },
      h("div", { class: "col", style: "align-items:center;text-align:center;gap:10px" },
        h("div", { class: "logo", style: "width:64px;height:64px;border-radius:999px;font-size:28px", "aria-hidden": "true" }, "✓"),
        h("h1", {}, "Reserva enviada!"),
        h("p", { class: "muted" }, vendedor.nome + " já recebeu seu pedido e vai chamar você no WhatsApp para combinar o pagamento e a entrega.")),
      h("div", { class: "card stack" },
        h("div", { class: "row between" }, h("strong", {}, "Reserva nº " + r.id), h("span", { class: "tag tag-amarelo" }, "Aguardando pagamento")),
        resumo.map((i) => h("div", { class: "linha-item" }, h("span", {}, qtd(i.q, i.un) + " · " + i.nome), h("span", {}, brl(i.sub)))),
        h("hr", { class: "sep" }),
        h("div", { class: "linha-item" }, h("span", { class: "muted" }, "Total estimado"), h("strong", { class: "total", style: "color:var(--azul)" }, brl(r.total)))),
      h("div", { class: "card small" }, "Separado até ", h("strong", {}, dataHora(r.expira_em)), ". Depois disso a reserva é cancelada."),
      link ? h("p", { class: "small muted", style: "text-align:center;margin:0" }, "Abrindo o WhatsApp de " + vendedor.nome + "… Se não abrir, toque no botão abaixo.") : null,
      link ? h("a", { class: "btn btn-zap btn-bloco", href: link }, "Enviar pedido para " + vendedor.nome + " no WhatsApp") : null,
      h("button", { class: "btn btn-sec btn-bloco", type: "button", onclick: () => { tela = "catalogo"; render(); } }, "Voltar ao catálogo"))));
    return link;
  }

  async function telaMinhas() {
    root.replaceChildren(h("div", { class: "app" }, h("div", { class: "conteudo" }, h("p", { class: "muted" }, "Carregando…"))));
    const { data, error } = await sb.rpc("minhas_reservas", { p_token: cliente.token });
    if (error) { toast(msgErro(error), true); tela = "catalogo"; return render(); }
    const rotulo = { aguardando: ["Aguardando pagamento", "tag-amarelo"], paga: ["Paga", "tag-verde"], cancelada: ["Cancelada", "tag-cinza"] };
    root.replaceChildren(h("div", { class: "app" },
      h("header", { class: "topo-claro row" },
        h("button", { class: "btn-link", type: "button", onclick: () => { tela = "catalogo"; render(); } }, "← Catálogo"),
        h("strong", {}, "Minhas reservas")),
      h("div", { class: "conteudo" },
        (data || []).length ? data.map((r) => h("div", { class: "card stack reserva" },
          h("div", { class: "row between" }, h("strong", {}, "Nº " + r.id + " · " + dataHora(r.criado_em)),
            h("span", { class: "tag " + (rotulo[r.status] || ["", ""])[1] }, (rotulo[r.status] || [r.status])[0])),
          h("div", { class: "itens" }, r.itens.map((i) => qtd(i.quantidade, i.unidade) + " " + i.nome).join(" · ")),
          h("div", { class: "row between" }, h("strong", {}, brl(r.total)),
            r.status === "aguardando" ? h("span", { class: "small muted" }, "vence em " + tempoRestante(r.expira_em)) : null)))
          : h("div", { class: "vazio" }, "Você ainda não fez reservas."))));
  }

  function render() {
    if (!cliente) return telaCadastro(false);
    if (tela === "minhas") return telaMinhas();
    root.replaceChildren(h("div", { class: "app" }, telaCatalogo()));
  }

  iniciar().catch((e) => erroTela("Não foi possível abrir", msgErro(e)));
})();
