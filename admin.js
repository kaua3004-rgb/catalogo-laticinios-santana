/* Administração: reservas, produtos, vendedores */
(function () {
  const { sb, h, brl, qtd, waLink, foneBR, dataHora, tempoRestante, imgSegura, toast, msgErro, avisoConfig, cfg } = App;
  const root = document.getElementById("root");
  if (!sb) return avisoConfig(root);

  let eu = null, secao = "reservas", produtos = [], vendedores = [], reservas = [], fStatus = "aguardando", fVend = "";

  async function carregar() {
    await sb.rpc("cancelar_vencidas");
    const [p, v, r] = await Promise.all([
      sb.from("produtos").select("*").order("ordem").order("nome"),
      sb.from("vendedores").select("*").order("nome"),
      sb.from("reservas").select("*, clientes(loja, nome, whatsapp), vendedores(nome), reserva_itens(nome, quantidade, unidade)")
        .order("criado_em", { ascending: false }).limit(1000)
    ]);
    for (const x of [p, v, r]) if (x.error) toast(msgErro(x.error), true);
    produtos = p.data || []; vendedores = v.data || []; reservas = r.data || [];
  }

  function modal(titulo, conteudo) {
    const fundo = h("div", { class: "modal-fundo", onclick: (e) => { if (e.target === fundo) fundo.remove(); } });
    fundo.append(h("div", { class: "modal stack", role: "dialog", "aria-modal": "true", "aria-label": titulo }, h("h2", {}, titulo), conteudo));
    document.body.append(fundo);
    return fundo;
  }
  const campo = (rotulo, el) => h("label", { class: "campo" }, rotulo, el);

  // ---------- Reservas ----------
  async function status(r, s) {
    if (s === "cancelada" && !confirm("Cancelar a reserva nº " + r.id + "?")) return;
    const campos = s === "paga" ? { status: s, pago_em: new Date().toISOString() } : { status: s, cancelado_em: new Date().toISOString() };
    const { error } = await sb.from("reservas").update(campos).eq("id", r.id);
    if (error) return toast(msgErro(error), true);
    toast("Reserva atualizada."); await carregar(); render();
  }

  function secReservas() {
    const ini = new Date(); ini.setDate(1); ini.setHours(0, 0, 0, 0);
    const agu = reservas.filter((r) => r.status === "aguardando");
    const pagoMes = reservas.filter((r) => r.status === "paga" && new Date(r.pago_em || r.criado_em) >= ini);
    const lista = reservas.filter((r) => (!fStatus || r.status === fStatus) && (!fVend || r.vendedor_id === fVend));
    const tagS = (r) => r.status === "aguardando" ? h("span", { class: "tag tag-amarelo" }, "Vence em " + tempoRestante(r.expira_em))
      : r.status === "paga" ? h("span", { class: "tag tag-verde" }, "Paga") : h("span", { class: "tag tag-cinza" }, "Cancelada");
    return [
      h("div", {}, h("h1", {}, "Reservas"), h("p", { class: "muted" }, "Todas as reservas de todos os vendedores.")),
      h("div", { class: "stats4" },
        h("div", { class: "stat" }, h("span", { class: "small muted" }, "Aguardando pagamento"), h("div", { class: "v" }, brl(agu.reduce((s, r) => s + Number(r.total), 0))), h("span", { class: "small muted" }, agu.length + " reservas")),
        h("div", { class: "stat" }, h("span", { class: "small muted" }, "Pago no mês"), h("div", { class: "v", style: "color:var(--verde)" }, brl(pagoMes.reduce((s, r) => s + Number(r.total), 0))), h("span", { class: "small muted" }, pagoMes.length + " reservas")),
        h("div", { class: "stat" }, h("span", { class: "small muted" }, "Produtos ativos"), h("div", { class: "v" }, String(produtos.filter((p) => p.ativo).length))),
        h("div", { class: "stat" }, h("span", { class: "small muted" }, "Vendedores ativos"), h("div", { class: "v" }, String(vendedores.filter((v) => v.ativo).length)))),
      h("div", { class: "row wrap" },
        h("select", { "aria-label": "Status", style: "width:auto", onchange: (e) => { fStatus = e.target.value; render(); } },
          [["aguardando", "Aguardando"], ["paga", "Pagas"], ["cancelada", "Canceladas"], ["", "Todas"]].map(([k, t]) => h("option", { value: k, selected: fStatus === k ? "selected" : null }, t))),
        h("select", { "aria-label": "Vendedor", style: "width:auto", onchange: (e) => { fVend = e.target.value; render(); } },
          h("option", { value: "" }, "Todos os vendedores"),
          vendedores.map((v) => h("option", { value: v.id, selected: fVend === v.id ? "selected" : null }, v.nome)))),
      h("div", { class: "tabela-box" }, h("table", { class: "t" },
        h("thead", {}, h("tr", {}, ["Nº", "Cliente", "Vendedor", "Itens", "Total", "Data", "Status", ""].map((t) => h("th", { scope: "col" }, t)))),
        h("tbody", {}, lista.length ? lista.map((r) => {
          const c = r.clientes || {};
          return h("tr", {},
            h("td", {}, String(r.id)),
            h("td", {}, h("div", { class: "col" }, h("strong", {}, c.loja || "-"), h("span", { class: "small muted" }, (c.nome || "") + " · " + foneBR(c.whatsapp)))),
            h("td", {}, (r.vendedores || {}).nome || "-"),
            h("td", { class: "small" }, (r.reserva_itens || []).map((i) => qtd(i.quantidade, i.unidade) + " " + i.nome).join(" · ")),
            h("td", { class: "num" }, h("strong", {}, brl(r.total))),
            h("td", { class: "small" }, dataHora(r.criado_em)),
            h("td", {}, tagS(r)),
            h("td", {}, r.status === "aguardando" ? h("div", { class: "row" },
              h("button", { class: "btn btn-pri mini", type: "button", onclick: () => status(r, "paga") }, "Paga"),
              h("button", { class: "btn btn-perigo mini", type: "button", onclick: () => status(r, "cancelada") }, "Cancelar")) : null));
        }) : h("tr", {}, h("td", { colspan: "8", class: "muted" }, "Nenhuma reserva."))))),
    ];
  }

  // ---------- Produtos ----------
  function formProduto(p) {
    p = p || { nome: "", descricao: "", categoria: "Pronta entrega", preco: "", unidade: "kg", passo: 1, peso_info: "", imagem_url: "", ordem: produtos.length + 1, ativo: true };
    const f = {
      nome: h("input", { value: p.nome, required: true }),
      descricao: h("textarea", {}, p.descricao || ""),
      categoria: h("input", { value: p.categoria || "", list: "cats" }),
      preco: h("input", { type: "number", step: "0.01", min: "0", inputmode: "decimal", value: p.preco, required: true }),
      unidade: h("select", {}, ["kg", "un", "peça", "cx", "pct"].map((u) => h("option", { value: u, selected: p.unidade === u ? "selected" : null }, u))),
      passo: h("input", { type: "number", step: "0.001", min: "0.001", inputmode: "decimal", value: p.passo }),
      peso_info: h("input", { value: p.peso_info || "", placeholder: "Ex.: Peça de 4 kg (peso médio)" }),
      ordem: h("input", { type: "number", step: "1", value: p.ordem }),
      ativo: h("input", { type: "checkbox", checked: p.ativo }),
      foto: h("input", { type: "file", accept: "image/png,image/jpeg,image/webp" })
    };
    const atual = imgSegura(p.imagem_url);
    const salvar = h("button", { class: "btn btn-pri btn-bloco", type: "submit" }, "Salvar");
    const form = h("form", { class: "stack", onsubmit: async (ev) => {
      ev.preventDefault();
      salvar.disabled = true; salvar.textContent = "Salvando…";
      let imagem_url = p.imagem_url || null;
      const arq = f.foto.files[0];
      if (arq) {
        if (arq.size > 5 * 1024 * 1024) { salvar.disabled = false; salvar.textContent = "Salvar"; return toast("A foto deve ter no máximo 5 MB.", true); }
        const ext = (arq.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
        const caminho = Date.now() + "-" + Math.random().toString(36).slice(2, 8) + "." + ext;
        const up = await sb.storage.from("produtos").upload(caminho, arq, { contentType: arq.type, upsert: false });
        if (up.error) { salvar.disabled = false; salvar.textContent = "Salvar"; return toast(msgErro(up.error), true); }
        imagem_url = sb.storage.from("produtos").getPublicUrl(caminho).data.publicUrl;
      }
      const dados = {
        nome: f.nome.value.trim(), descricao: f.descricao.value.trim() || null, categoria: f.categoria.value.trim() || "Pronta entrega",
        preco: Number(f.preco.value), unidade: f.unidade.value, passo: Number(f.passo.value) || 1,
        peso_info: f.peso_info.value.trim() || null, ordem: parseInt(f.ordem.value, 10) || 0, ativo: f.ativo.checked, imagem_url
      };
      const q = p.id ? sb.from("produtos").update(dados).eq("id", p.id) : sb.from("produtos").insert(dados);
      const { error } = await q;
      salvar.disabled = false; salvar.textContent = "Salvar";
      if (error) return toast(msgErro(error), true);
      fundo.remove(); toast("Produto salvo."); await carregar(); render();
    } },
      h("datalist", { id: "cats" }, [...new Set(["Pronta entrega", "Sob encomenda", ...produtos.map((x) => x.categoria)])].filter(Boolean).map((c) => h("option", { value: c }))),
      campo("Nome", f.nome), campo("Descrição", f.descricao),
      h("div", { class: "grid-form" }, campo("Categoria", f.categoria), campo("Preço (R$)", f.preco), campo("Vendido por", f.unidade),
        campo("Quanto o + adiciona", f.passo), campo("Ordem no catálogo", f.ordem)),
      campo("Informação de peso (opcional)", f.peso_info),
      atual ? h("img", { src: atual, alt: "Foto atual", style: "width:120px;height:120px;object-fit:cover;border-radius:12px" }) : null,
      campo(atual ? "Trocar foto" : "Foto", f.foto),
      h("label", { class: "check" }, f.ativo, "Mostrar no catálogo"),
      salvar);
    const fundo = modal(p.id ? "Editar produto" : "Novo produto", form);
  }

  function secProdutos() {
    return [
      h("div", { class: "row between wrap" }, h("div", {}, h("h1", {}, "Produtos"), h("p", { class: "muted" }, "O que aparece no catálogo de todos os vendedores.")),
        h("button", { class: "btn btn-pri", type: "button", onclick: () => formProduto() }, "+ Novo produto")),
      h("div", { class: "tabela-box" }, h("table", { class: "t" },
        h("thead", {}, h("tr", {}, ["", "Produto", "Categoria", "Preço", "Passo", "Status", ""].map((t) => h("th", { scope: "col" }, t)))),
        h("tbody", {}, produtos.length ? produtos.map((p) => {
          const img = imgSegura(p.imagem_url);
          return h("tr", {},
            h("td", {}, img ? h("img", { class: "miniatura", src: img, alt: "" }) : h("div", { class: "miniatura" })),
            h("td", {}, h("div", { class: "col" }, h("strong", {}, p.nome), p.peso_info ? h("span", { class: "small muted" }, p.peso_info) : null)),
            h("td", {}, p.categoria),
            h("td", { class: "num" }, h("strong", {}, brl(p.preco) + "/" + p.unidade)),
            h("td", { class: "num" }, qtd(p.passo, p.unidade)),
            h("td", {}, h("span", { class: "tag " + (p.ativo ? "tag-verde" : "tag-cinza") }, p.ativo ? "No catálogo" : "Oculto")),
            h("td", {}, h("button", { class: "btn btn-sec mini", type: "button", onclick: () => formProduto(p) }, "Editar")));
        }) : h("tr", {}, h("td", { colspan: "7", class: "muted" }, "Nenhum produto ainda.")))))
    ];
  }

  // ---------- Vendedores ----------
  function formVendedor(v) {
    v = v || { nome: "", slug: "", email: "", whatsapp: "", comissao: 5, admin: false, ativo: true };
    const f = {
      nome: h("input", { value: v.nome, required: true }),
      slug: h("input", { value: v.slug, required: true, pattern: "[a-z0-9\\-]{2,40}", placeholder: "ex.: joao", autocapitalize: "none" }),
      email: h("input", { type: "email", value: v.email, required: true, autocapitalize: "none" }),
      whatsapp: h("input", { type: "tel", value: foneBR(v.whatsapp), placeholder: "(11) 98765-4321" }),
      comissao: h("input", { type: "number", step: "0.1", min: "0", max: "100", value: v.comissao }),
      admin: h("input", { type: "checkbox", checked: v.admin }),
      ativo: h("input", { type: "checkbox", checked: v.ativo })
    };
    f.nome.addEventListener("input", () => {
      if (!v.id) f.slug.value = f.nome.value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
    });
    const salvar = h("button", { class: "btn btn-pri btn-bloco", type: "submit" }, "Salvar");
    const form = h("form", { class: "stack", onsubmit: async (ev) => {
      ev.preventDefault();
      let w = App.digitos(f.whatsapp.value);
      if (w && w.length <= 11) w = "55" + w;
      const dados = { nome: f.nome.value.trim(), slug: f.slug.value.trim().toLowerCase(), email: f.email.value.trim().toLowerCase(),
        whatsapp: w || null, comissao: Number(f.comissao.value) || 0, admin: f.admin.checked, ativo: f.ativo.checked };
      if (v.id === eu.id && (!dados.admin || !dados.ativo)) return toast("Você não pode tirar o seu próprio acesso de administrador.", true);
      salvar.disabled = true;
      const { error } = v.id ? await sb.from("vendedores").update(dados).eq("id", v.id) : await sb.from("vendedores").insert(dados);
      salvar.disabled = false;
      if (error) return toast(/duplicate|unique/i.test(error.message) ? "Já existe um vendedor com esse link ou e-mail." : msgErro(error), true);
      fundo.remove(); toast("Vendedor salvo."); await carregar(); render();
    } },
      campo("Nome", f.nome),
      campo("Link do vendedor (só letras minúsculas, números e -)", f.slug),
      campo("E-mail de acesso", f.email),
      campo("WhatsApp (recebe os avisos de reserva)", f.whatsapp),
      campo("Comissão (%)", f.comissao),
      h("label", { class: "check" }, f.ativo, "Ativo (pode entrar e receber clientes)"),
      h("label", { class: "check" }, f.admin, "Administrador (vê tudo e edita produtos e vendedores)"),
      v.id ? null : h("p", { class: "small muted" }, "Depois de salvar, crie o login desse e-mail no Supabase: Authentication > Users > Add user > Send invitation (ou Create new user). Veja o LEIA-ME."),
      salvar);
    const fundo = modal(v.id ? "Editar vendedor" : "Novo vendedor", form);
  }

  function secVendedores() {
    const base = location.origin + location.pathname.replace(/[^/]*$/, "") + "catalogo.html?v=";
    return [
      h("div", { class: "row between wrap" }, h("div", {}, h("h1", {}, "Vendedores"), h("p", { class: "muted" }, "Cada vendedor tem o próprio link para clientes.")),
        h("button", { class: "btn btn-pri", type: "button", onclick: () => formVendedor() }, "+ Novo vendedor")),
      h("div", { class: "tabela-box" }, h("table", { class: "t" },
        h("thead", {}, h("tr", {}, ["Nome", "Link para clientes", "E-mail", "WhatsApp", "Comissão", "Status", ""].map((t) => h("th", { scope: "col" }, t)))),
        h("tbody", {}, vendedores.map((v) => h("tr", {},
          h("td", {}, h("strong", {}, v.nome), v.admin ? h("span", { class: "small muted" }, " · admin") : null),
          h("td", { class: "small" }, h("a", { href: base + v.slug, target: "_blank", rel: "noopener" }, base + v.slug)),
          h("td", { class: "small" }, v.email),
          h("td", { class: "small" }, foneBR(v.whatsapp)),
          h("td", { class: "num" }, App.num(v.comissao) + "%"),
          h("td", {}, h("span", { class: "tag " + (v.ativo ? "tag-verde" : "tag-cinza") }, v.ativo ? "Ativo" : "Inativo")),
          h("td", {}, h("button", { class: "btn btn-sec mini", type: "button", onclick: () => formVendedor(v) }, "Editar")))))))
    ];
  }

  function render() {
    const item = (k, t) => h("button", { type: "button", class: secao === k ? "on" : "", onclick: () => { secao = k; render(); } }, t);
    root.replaceChildren(h("div", { class: "admin" },
      h("aside", {},
        h("div", { class: "marca", style: "padding:0 6px 14px" }, h("div", { class: "logo" }, cfg.SIGLA || "LS"),
          h("div", { class: "col" }, h("strong", {}, cfg.EMPRESA), h("span", { class: "small muted" }, "Administração"))),
        item("reservas", "Reservas"), item("produtos", "Produtos"), item("vendedores", "Vendedores"),
        h("a", { class: "btn mini", style: "color:#DCE6F7;justify-content:flex-start", href: "vendedor.html" }, "← Meu painel de vendedor"),
        h("button", { type: "button", onclick: async () => { await sb.auth.signOut(); location.href = "vendedor.html"; } }, "Sair")),
      h("main", {}, secao === "produtos" ? secProdutos() : secao === "vendedores" ? secVendedores() : secReservas())));
  }

  async function iniciar() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { location.href = "vendedor.html"; return; }
    const { data } = await sb.rpc("meu_perfil");
    if (!data || !data.admin) {
      root.replaceChildren(h("div", { class: "centro" }, h("div", { class: "card stack", style: "max-width:420px" },
        h("h1", {}, "Sem acesso"), h("p", { class: "muted" }, "Esta área é só para administradores."),
        h("a", { class: "btn btn-pri", href: "vendedor.html" }, "Ir para o meu painel"))));
      return;
    }
    eu = data;
    await carregar();
    render();
  }

  iniciar().catch((e) => toast(msgErro(e), true));
})();
