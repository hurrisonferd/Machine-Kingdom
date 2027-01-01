import { ROUTES, PROJECTS } from "./data/routes.js";
import { approvedMembers, resolveMember } from "./core/members.js";

function el(tag, options = {}, children = []) {
  const node = document.createElement(tag);
  if (options.className) node.className = options.className;
  if (options.id) node.id = options.id;
  if (options.text != null) node.textContent = String(options.text);
  if (options.attrs) for (const [key, value] of Object.entries(options.attrs)) node.setAttribute(key, value);
  if (options.style) for (const [key, value] of Object.entries(options.style)) node.style.setProperty(key, value);
  for (const child of children) if (child) node.appendChild(child);
  return node;
}

function button(label, onClick, options = {}) {
  const node = el("button", { className: options.className || "btn", text: label, attrs: { type: "button" } });
  node.addEventListener("click", onClick);
  if (options.id) node.id = options.id;
  if (options.attrs) for (const [key, value] of Object.entries(options.attrs)) node.setAttribute(key, value);
  return node;
}

function memberFor(message) {
  const id = message.member_id || (message.role === "member" ? message.speaker : null);
  if (!id) return null;
  const result = resolveMember(id);
  return result.status === "OK" ? result.member : null;
}

export function createUI(app) {
  const nav = document.getElementById("nav");
  const view = document.getElementById("view");
  const hold = document.getElementById("hold");
  const resources = document.getElementById("resource-panel");
  const providerBadge = document.getElementById("provider-badge");
  const networkBadge = document.getElementById("network-badge");
  const storageBadge = document.getElementById("storage-badge");
  const receiptLine = document.getElementById("receipt-line");
  const shell = document.getElementById("app");

  const routeIcons = { BOOT: "◇", KINGDOM: "♜", MEMBERS: "✦", CHAT: "◫", ARTIFACTS: "▤", RESOURCES: "◉", SETTINGS: "⚙" };

  function renderNav() {
    nav.replaceChildren();
    nav.appendChild(el("div", { className: "nav-title", text: "BIOS / BootOS" }));
    const list = el("div", { className: "nav-list" });
    for (const route of ROUTES) {
      const item = button(route.label, () => app.navigate(route.route_id), {
        className: "nav-button",
        id: `nav-${route.route_id}`
      });
      item.setAttribute("aria-current", app.state.route === route.route_id ? "page" : "false");
      item.setAttribute("aria-label", route.label);
      item.setAttribute("aria-description", route.description);
      item.replaceChildren(
        el("span", { className: "nav-icon", text: routeIcons[route.route_id] || "◇", attrs: { "aria-hidden": "true" } }),
        el("span", { className: "nav-label", text: route.label }, [el("small", { text: route.description })])
      );
      list.appendChild(item);
    }
    nav.appendChild(list);
  }

  function renderResources() {
    resources.replaceChildren();
    resources.appendChild(el("div", { className: "panel-title", text: "Provider & resources" }));
    const measured = app.state.resources?.measurements || {};
    const rows = [
      ["Provider", app.state.provider === "NONE" ? "none configured" : app.state.provider],
      ["Mode", app.state.resourceMode],
      ["Network", app.state.network],
      ["Storage", app.state.storagePressure ? "pressure / export required" : "local IndexedDB"],
      ["Memory facts", String(app.state.factCount ?? 0)],
      ["Artifacts", String(app.state.artifactCount ?? 0)],
      ["Feedback records", String(app.state.feedbackCount ?? 0)],
      ["Storage quota", measured.storage_quota_bytes == null ? "not reported by browser" : `${measured.storage_quota_bytes} bytes`],
      ["Storage usage", measured.storage_usage_bytes == null ? "not reported by browser" : `${measured.storage_usage_bytes} bytes`],
      ["Cache", measured.cache_present ? `${measured.cache_keys.length} cache(s)` : "no cache observed"],
      ["Retrieval latency", measured.retrieval_latency_ms == null ? "no turn yet" : `${measured.retrieval_latency_ms} ms`],
      ["Pending operations", String((app.state.workingMemory?.pending_operations || []).length)],
      ["Recovery", app.state.lastReceipt || "none observed"],
      ["Canonical cast", `${app.state.canonicalMemberCount || 0} public homes`],
      ["Source revision", String(app.state.canonicalRevision || "unresolved").slice(0, 24)],
      ["External inference", "UNAVAILABLE"],
      ["Federation", "HOLD"]
    ];
    for (const [key, value] of rows) {
      resources.appendChild(el("div", { className: "resource-row" }, [
        el("span", { text: key }),
        el("span", { text: value })
      ]));
    }
    resources.appendChild(button("Refresh measurements", () => app.inspectResources(), { id: "resource-refresh", className: "btn btn-secondary" }));
    providerBadge.textContent = app.state.provider === "NONE" ? "LOCAL_ONLY" : app.state.provider;
    providerBadge.className = "badge " + (app.state.provider === "NONE" ? "badge-local" : "badge-warn");
    networkBadge.textContent = `NETWORK ${app.state.network}`;
    networkBadge.className = "badge " + (app.state.network === "OFFLINE" ? "badge-warn" : "");
    storageBadge.textContent = app.state.storagePressure ? "STORAGE PRESSURE" : "STORAGE OK";
    storageBadge.className = "badge " + (app.state.storagePressure ? "badge-warn" : "");
    receiptLine.textContent = app.state.lastReceipt || "No operation receipt.";
  }

  function projectionBanner() {
    return el("div", { className: "projection-banner", text: "Approved public MemberOS projection. Private continuity OFF. No private archive, memory tier or held record is loaded." });
  }

  function renderBoot() {
    view.replaceChildren(
      el("section", { className: "hero" }, [
        el("div", { className: "eyebrow", text: "BIOS / BootOS" }),
        el("h2", { text: "Local shell ready." }),
        el("p", { text: "This prototype runs without an external inference provider. Navigation, authored dialogue, local memory, corrections, artifacts and exports are available. Unsupported requests return HOLD or an explicit unsupported result." }),
        projectionBanner(),
        el("div", { className: "card-grid" }, [
          el("div", { className: "card" }, [el("h3", { text: "No provider" }), el("p", { text: "LOCAL_ONLY. No API key, account or remote model." })]),
          el("div", { className: "card" }, [el("h3", { text: `${app.state.canonicalMemberCount || 0} public homes` }), el("p", { text: "Approved presentation and approved public excerpts from the pinned MemberOS projection." })]),
          el("div", { className: "card" }, [el("h3", { text: "Local memory" }), el("p", { text: "IndexedDB facts, corrections and history." })]),
          el("div", { className: "card" }, [el("h3", { text: "HOLD first" }), el("p", { text: "Unknown routes, unsafe imports and unsupported commands fail closed." })])
        ])
      ])
    );
  }

  function renderKingdom() {
    const cards = PROJECTS.map((project) => el("div", { className: "card" }, [
      el("h3", { text: project.name }),
      el("p", { text: project.summary }),
      el("p", { text: `Status: ${project.status}` })
    ]));
    view.replaceChildren(
      el("section", { className: "hero" }, [
        el("div", { className: "eyebrow", text: "Approved project registry" }),
        el("h2", { text: "Kingdom" }),
        el("p", { text: "Project homes only. Project source remains in its own repository or native research home." }),
        el("div", { className: "card-grid" }, cards)
      ])
    );
  }

  function renderMembers() {
    const members = approvedMembers();
    const cards = members.map((member) => {
      const role = member.council?.role || member.roles?.[0] || "public presentation";
      const card = el("button", {
        className: "card member-card",
        id: `member-card-${member.member_id}`,
        attrs: {
          "data-member": member.member_id,
          "data-search": `${member.member_id} ${member.canonical_name} ${(member.aliases || []).join(" ")} ${role} ${(member.roles || []).join(" ")}`.toLowerCase(),
          "data-council": member.council ? "true" : "false",
          type: "button"
        }
      }, [
        el("span", { className: "member-card-symbol", text: member.presentation.symbol }),
        el("span", { className: "member-card-name", text: member.canonical_name }),
        el("span", { className: "member-card-role", text: role }),
        el("span", { className: "member-card-color", text: member.presentation.color_family })
      ]);
      card.style.setProperty("--member-color", member.presentation.color);
      card.addEventListener("click", () => app.selectMember(member.member_id));
      return card;
    });
    if (app.state.unavailableMember) {
      cards.unshift(el("div", { className: "card", id: "member-unavailable" }, [
        el("h3", { text: "Member unavailable" }),
        el("p", { text: `No approved public capsule for ${app.state.unavailableMember}. No profile data or private fallback was loaded.` })
      ]));
    }
    const search = el("input", { id: "member-search", attrs: { type: "search", placeholder: "Search name, alias or role", "aria-label": "Search approved members" } });
    const councilToggle = button("Design Council only", () => {
      const active = councilToggle.getAttribute("aria-pressed") === "true";
      councilToggle.setAttribute("aria-pressed", active ? "false" : "true");
      filter();
    }, { id: "council-filter", className: "btn btn-secondary" });
    councilToggle.setAttribute("aria-pressed", "false");
    const count = el("p", { id: "member-count", text: `${members.length} approved public homes. ${members.filter((m) => m.council).length} Design Council.` });
    const grid = el("div", { className: "card-grid member-grid", id: "member-grid" }, cards);
    function filter() {
      const query = search.value.trim().toLowerCase();
      const councilOnly = councilToggle.getAttribute("aria-pressed") === "true";
      let visible = 0;
      for (const card of grid.querySelectorAll("[data-member]")) {
        const matchesQuery = !query || card.dataset.search.includes(query);
        const matchesCouncil = !councilOnly || card.dataset.council === "true";
        const show = matchesQuery && matchesCouncil;
        card.hidden = !show;
        if (show) visible += 1;
      }
      count.textContent = `${visible} of ${members.length} approved public homes shown. ${members.filter((m) => m.council).length} Design Council.`;
    }
    search.addEventListener("input", filter);
    view.replaceChildren(
      el("section", { className: "hero" }, [
        el("div", { className: "eyebrow", text: "MemberOS public projection" }),
        el("h2", { text: "Members" }),
        projectionBanner(),
        el("div", { className: "filter-row" }, [search, councilToggle]),
        count,
        grid
      ])
    );
  }

  function castBar() {
    const members = approvedMembers();
    const active = app.state.cast.length ? app.state.cast : (app.state.member ? [app.state.member.member_id] : []);
    const chips = active.map((id) => {
      const result = resolveMember(id);
      if (result.status !== "OK") return null;
      const member = result.member;
      const chip = el("span", { className: "cast-chip", attrs: { "data-cast": member.member_id } }, [
        el("span", { text: `${member.presentation.symbol} ${member.canonical_name}` }),
        button("×", () => app.removeFromCast(member.member_id), { className: "chip-remove", attrs: { "aria-label": `Remove ${member.canonical_name}` } })
      ]);
      chip.style.setProperty("--member-color", member.presentation.color);
      return chip;
    }).filter(Boolean);
    const select = el("select", { id: "cast-select", attrs: { "aria-label": "Add a member to the active cast" } });
    for (const member of members) {
      if (active.includes(member.member_id)) continue;
      select.appendChild(el("option", { text: `${member.presentation.symbol} ${member.canonical_name}`, attrs: { value: member.member_id } }));
    }
    const add = button("Add", () => { if (select.value) app.addToCast(select.value); }, { id: "cast-add", className: "btn btn-secondary" });
    return el("div", { className: "cast-bar", id: "active-cast" }, [
      el("span", { className: "cast-label", text: "Active cast" }),
      ...chips,
      select,
      add
    ]);
  }

  function renderChat() {
    const member = app.state.member;
    if (!member) {
      view.replaceChildren(
        el("section", { className: "hero" }, [
          el("div", { className: "eyebrow", text: "ChatOS" }),
          el("h2", { text: "Choose a member" }),
          el("p", { text: "Select an approved public capsule in Members. No private continuity is loaded." }),
          button("Open Members", () => app.navigate("MEMBERS"))
        ])
      );
      return;
    }
    const role = member.council?.role || member.roles?.[0] || "public presentation";
    const header = el("div", { className: "member-header", id: `member-card-${member.member_id}`, attrs: { "data-member": member.member_id } }, [
      el("div", { className: "member-symbol", text: member.presentation.symbol }),
      el("div", {}, [
        el("h2", { text: member.canonical_name }),
        el("div", { className: "member-meta", text: `${member.presentation.color_family} · ${role} · approved public projection · private continuity OFF` })
      ])
    ]);
    header.style.setProperty("--member-color", member.presentation.color);
    const expression = el("div", { className: "expression-stage", id: "expression-stage", attrs: { "data-expression": "idle" }, text: member.presentation.symbol });
    const log = el("div", { className: "chat-log", id: "chat-log", attrs: { "aria-live": "polite", tabindex: "0" } });
    for (const message of app.state.messages) log.appendChild(renderMessage(message));
    const input = el("input", {
      id: "composer-input",
      attrs: {
        type: "text",
        autocomplete: "off",
        enterkeyhint: "send",
        inputmode: "text",
        placeholder: "Ask, or type /help",
        "aria-label": "Message"
      }
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") app.send(input.value).then(() => { input.value = ""; });
    });
    const send = button("Send", () => app.send(input.value).then(() => { input.value = ""; }), { id: "send-button" });
    const composer = el("div", { className: "composer", id: "composer" }, [input, send]);
    const actions = el("div", { className: "actions" }, [
      button("Help", () => app.command("/help")),
      button("Status", () => app.command("/status")),
      button("Info", () => app.command("/info")),
      button("Artifacts", () => app.navigate("ARTIFACTS")),
      button("Back", () => app.back(), { className: "btn btn-secondary" })
    ]);
    const bindings = member.source_bindings || {};
    const history = member.approved_history || [];
    const info = el("details", { className: "member-info", id: "member-info" }, [
      el("summary", { text: "Member information and source bindings" }),
      el("p", { text: `Home: ${bindings.home || "unknown"}` }),
      el("p", { text: `Public revision: ${bindings.public_revision || "unknown"}` }),
      el("p", { text: `Presentation: ${bindings.presentation_source?.file || "unknown"} ${bindings.presentation_source?.marker || ""}` }),
      el("p", { text: `Approved history events: ${history.length}. Approved public dialogue lines: ${(member.approved_dialogue || []).length}.` }),
      el("p", { text: `Roles: ${(member.roles || []).join(", ") || "none"}.` }),
      el("p", { text: member.council ? `Design Council: ${member.council.role} (${member.council.group}).` : "Design Council: not listed." }),
      el("p", { text: "Private continuity: OFF. No private archive, raw deposit, memory tier or relationship record is loaded." }),
      history.length ? el("div", {}, [
        el("h4", { text: "Recent approved history" }),
        ...history.slice(-3).map((item) => el("p", { className: "history-line", text: `${item.date || ""} — ${item.text || ""}` }))
      ]) : null
    ]);
    view.replaceChildren(
      el("section", {}, [
        header,
        castBar(),
        el("div", { className: "member-panel" }, [
          el("strong", { text: "Approved public excerpt: " }),
          el("span", { text: member.voice_excerpt || "No approved excerpt loaded." })
        ]),
        expression,
        log,
        composer,
        actions,
        info,
        el("div", { className: "status-line", id: "chat-status", text: `Local only · ${app.state.network} · ${app.state.resourceMode} · authored projection; no independent execution` })
      ])
    );
    requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
  }

  function renderMessage(message) {
    const role = message.role === "user" ? "message-user" : message.role === "member" ? "message-member" : "message-system";
    const node = el("div", { className: `message ${role}` });
    if (message.role === "member") {
      const member = memberFor(message);
      if (member) node.style.setProperty("--member-color", member.presentation.color);
      node.appendChild(el("span", { className: "message-label", text: member?.canonical_name || message.speaker || "MEMBER" }));
      if (message.source === "APPROVED_PUBLIC_DIALOGUE") {
        node.appendChild(el("span", { className: "message-source", text: "approved public excerpt" }));
      }
    } else if (message.role === "user") {
      node.appendChild(el("span", { className: "message-label", text: "YOU" }));
    }
    node.appendChild(el("span", { text: message.content }));
    return node;
  }

  function renderArtifacts() {
    const list = el("div", { id: "artifact-list", className: "card-grid" });
    if (!app.state.artifacts.length) {
      list.appendChild(el("div", { className: "card" }, [el("h3", { text: "No artifacts" }), el("p", { text: "Create a local text artifact below." })]));
    }
    for (const artifact of app.state.artifacts) {
      const card = el("div", { className: "card", id: `artifact-${artifact.artifact_id}` }, [
        el("h3", { text: artifact.filename }),
        el("p", { text: `${artifact.bytes} bytes · ${artifact.license}` }),
        el("p", { className: "hash-line", text: artifact.sha256 }),
        button("Export", () => app.exportArtifact(artifact.artifact_id), { id: `artifact-export-${artifact.artifact_id}` })
      ]);
      list.appendChild(card);
    }
    const filename = el("input", { id: "artifact-filename", attrs: { type: "text", value: "note.txt", "aria-label": "Artifact filename" } });
    const text = el("textarea", { id: "artifact-text", attrs: { rows: "4", "aria-label": "Artifact text" } });
    text.value = "Local artifact fixture.";
    const create = button("Create artifact", () => app.createArtifact(filename.value, text.value), { id: "artifact-create" });
    const importInput = el("input", { id: "artifact-import", attrs: { type: "file", accept: "application/json", "aria-label": "Import artifact bundle" } });
    importInput.addEventListener("change", async () => {
      const file = importInput.files?.[0];
      if (!file) return;
      try {
        const bundle = JSON.parse(await file.text());
        await app.importArtifact(bundle);
      } catch (error) {
        app.hold("IMPORT_REJECTED", error.message);
      }
    });
    view.replaceChildren(
      el("section", { className: "hero" }, [
        el("div", { className: "eyebrow", text: "Local artifact store" }),
        el("h2", { text: "Artifacts" }),
        el("p", { text: "Content-addressed local artifacts. Export requires no provider or account. Import validates schema, path and SHA-256." }),
        list,
        el("div", { className: "card" }, [el("h3", { text: "Create local text artifact" }), filename, el("div", { className: "actions" }, [text]), el("div", { className: "actions" }, [create])]),
        el("div", { className: "card" }, [el("h3", { text: "Import bundle" }), el("p", { text: "Malformed, oversized or path-traversing bundles fail closed." }), importInput])
      ])
    );
  }

  function renderResourcesView() {
    const salience = app.state.lastSalience || [];
    view.replaceChildren(
      el("section", { className: "hero" }, [
        el("div", { className: "eyebrow", text: "Visible limits" }),
        el("h2", { text: "Resources" }),
        el("p", { text: "External inference is unavailable by design. Federation is on HOLD. Storage and context limits are shown rather than hidden." }),
        el("div", { className: "card-grid" }, [
          el("div", { className: "card" }, [el("h3", { text: "Provider" }), el("p", { text: "none configured" })]),
          el("div", { className: "card" }, [el("h3", { text: "Mode" }), el("p", { text: app.state.resourceMode })]),
          el("div", { className: "card" }, [el("h3", { text: "Network" }), el("p", { text: app.state.network })]),
          el("div", { className: "card" }, [el("h3", { text: "Storage" }), el("p", { text: app.state.storagePressure ? "pressure — export or cleanup required" : "local IndexedDB" })]),
          el("div", { className: "card" }, [el("h3", { text: "Canonical projection" }), el("p", { text: `${app.state.canonicalMemberCount || 0} public homes at ${app.state.canonicalRevision || "unresolved"}` })]),
          el("div", { className: "card" }, [el("h3", { text: "Last salience candidates" }), el("p", { text: salience.length ? salience.map((item) => `${item.member_id}:${item.score}`).join(", ") : "No dialogue turn yet." })]),
          el("div", { className: "card", id: "learning-card" }, [
            el("h3", { text: "Learned preferences" }),
            el("p", { text: Object.keys(app.state.learning?.preferences || {}).length ? Object.entries(app.state.learning.preferences).map(([id, value]) => `${id}: ${value}`).join(", ") : "No explicit feedback recorded." }),
            el("p", { text: `${app.state.learning?.record_count || 0} reversible learning records; no model-weight update.` }),
            el("div", { className: "actions" }, [
              button("Review", () => app.command("/learning review")),
              button("Reset", () => app.command("/learning reset")),
              button("Export", () => app.command("/learning export"))
            ])
          ])
        ]),
        el("div", { className: "actions" }, [
          button("Simulate provider exhaustion", () => app.setProvider("EXHAUSTED")),
          button("Simulate storage pressure", () => app.setStoragePressure(true)),
          button("Asset request", () => app.command("/asset-request")),
          button("Back", () => app.back(), { className: "btn btn-secondary" })
        ])
      ])
    );
  }

  function renderSettings() {
    view.replaceChildren(
      el("section", { className: "hero" }, [
        el("div", { className: "eyebrow", text: "Local preferences" }),
        el("h2", { text: "Settings" }),
        el("p", { text: "No account, key or remote sync. Reduced motion is controlled by the browser preference; the fixture override exists for acceptance testing." }),
        el("div", { className: "card-grid" }, [
          el("div", { className: "card" }, [el("h3", { text: "Reduced motion" }), el("p", { text: app.state.reducedMotion ? "enabled" : "browser preference" }), button("Toggle fixture override", () => app.setReducedMotion(!app.state.reducedMotion))]),
          el("div", { className: "card" }, [el("h3", { text: "Offline shell" }), el("p", { text: app.state.serviceWorker ? "registered" : "not registered" })]),
          el("div", { className: "card" }, [el("h3", { text: "Export" }), el("p", { text: "Local artifacts only; no provider required." })])
        ])
      ])
    );
  }

  function render() {
    shell.dataset.route = app.state.route;
    shell.dataset.state = app.state.resourceMode;
    shell.classList.toggle("reduced-motion", app.state.reducedMotion);
    renderNav();
    renderResources();
    if (app.state.route === "BOOT") renderBoot();
    else if (app.state.route === "KINGDOM") renderKingdom();
    else if (app.state.route === "MEMBERS") renderMembers();
    else if (app.state.route === "CHAT") renderChat();
    else if (app.state.route === "ARTIFACTS") renderArtifacts();
    else if (app.state.route === "RESOURCES") renderResourcesView();
    else if (app.state.route === "SETTINGS") renderSettings();
    else renderBoot();
  }

  function showHold(reason, detail = "") {
    hold.hidden = false;
    hold.replaceChildren(
      el("h2", { text: "HOLD" }),
      el("p", { text: reason }),
      el("p", { text: detail || "Nothing was sent, stored or executed." }),
      el("div", { className: "actions" }, [
        button("Back", () => { hold.hidden = true; app.back(); }),
        button("Open Resources", () => { hold.hidden = true; app.navigate("RESOURCES"); })
      ])
    );
  }

  function clearHold() { hold.hidden = true; hold.replaceChildren(); }

  function appendMessage(message) {
    const log = document.getElementById("chat-log");
    if (log) {
      log.appendChild(renderMessage(message));
      log.scrollTop = log.scrollHeight;
    }
  }

  function renderExpression(expressionId) {
    const stage = document.getElementById("expression-stage");
    if (!stage) return;
    stage.dataset.expression = expressionId;
    stage.dataset.expressionLabel = expressionId;
    stage.dataset.renderMode = app.state.embodiment?.render_mode || "SYMBOL_PLACEHOLDER";
    stage.dataset.assetStatus = app.state.embodiment?.asset_status || "NO_AUTHORIZED_ASSET";
    stage.setAttribute("aria-label", `Expression: ${expressionId}`);
  }

  return { render, showHold, clearHold, appendMessage, renderExpression };
}
