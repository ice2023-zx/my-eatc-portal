(function () {
  "use strict";

  var STORAGE_KEY = "eastc_ai_chat_history";
  var MAX_HISTORY = 30;

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function loadLocalHistory() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter(validMsg).slice(-MAX_HISTORY) : [];
    } catch (e) {
      return [];
    }
  }

  function saveLocalHistory(messages) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-MAX_HISTORY)));
    } catch (e) { /* ignore */ }
  }

  function validMsg(m) {
    return m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string";
  }

  function getClient() {
    if (typeof eastcSupabase !== "undefined" && eastcSupabase) return eastcSupabase;
    if (typeof window !== "undefined" && window.eastcSupabase) return window.eastcSupabase;
    return null;
  }

  function getCurrentUser() {
    var client = getClient();
    if (!client || !client.auth) return Promise.resolve(null);
    return client.auth.getUser().then(function (res) {
      return res && res.data ? res.data.user : null;
    }).catch(function () { return null; });
  }

  async function loadDbHistory(user) {
    var client = getClient();
    if (!user || !client) return null;
    var res = await client
      .from("ai_chat_messages")
      .select("role, content, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(MAX_HISTORY);
    if (res.error || !Array.isArray(res.data)) return null;
    return res.data.slice().reverse().filter(validMsg).map(function (m) { return { role: m.role, content: m.content }; });
  }

  async function saveDbMessage(user, role, content) {
    var client = getClient();
    if (!user || !client) return;
    try {
      await client.from("ai_chat_messages").insert({ user_id: user.id, role: role, content: content });
    } catch (e) { /* non-blocking */ }
  }

  function buildWidget() {
    var fab = el("button", "ai-fab");
    fab.type = "button";
    fab.setAttribute("aria-label", "Open AI Assistant");
    fab.setAttribute("aria-expanded", "false");
    fab.title = "Ask EASTC AI Assistant";
    fab.innerHTML = "&#129302;"; // robot emoji
    var badge = el("span", "ai-fab-badge");
    fab.appendChild(badge);

    var panel = el("section", "ai-panel");
    panel.setAttribute("aria-label", "EASTC AI Assistant");

    var header = el("div", "ai-header");
    var titleWrap = el("div");
    var title = el("h3", null, "EASTC AI Assistant");
    var subtitle = el("p", null, "Ask about courses, timetable, NHIF, Statistics, ICT, and more.");
    titleWrap.appendChild(title);
    titleWrap.appendChild(subtitle);
    var closeBtn = el("button", "ai-close");
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Close assistant");
    closeBtn.innerHTML = "&times;";
    header.appendChild(titleWrap);
    header.appendChild(closeBtn);

    var messagesEl = el("div", "ai-messages");
    var typing = el("div", "ai-typing");
    typing.innerHTML = 'EASTC AI is thinking <span>.</span><span>.</span><span>.</span>';

    var suggestions = el("div", "ai-suggestions");
    var suggestionItems = [
      "How do I use this portal?",
      "Explain mean, median and mode",
      "Help me understand my assignment",
      "Where do I find NHIF batches?"
    ];

    var compose = el("div", "ai-compose");
    var form = document.createElement("form");
    var input = document.createElement("textarea");
    input.className = "ai-input";
    input.rows = 1;
    input.placeholder = "Type your question...";
    input.setAttribute("aria-label", "Your question");
    var send = el("button", "ai-send");
    send.type = "submit";
    send.setAttribute("aria-label", "Send message");
    send.innerHTML = "&#10148;";
    form.appendChild(input);
    form.appendChild(send);
    var note = el("div", "ai-footer-note", "AI can make mistakes. Verify important academic information.");
    compose.appendChild(form);
    compose.appendChild(note);

    panel.appendChild(header);
    panel.appendChild(messagesEl);
    panel.appendChild(typing);
    panel.appendChild(suggestions);
    panel.appendChild(compose);

    document.body.appendChild(fab);
    document.body.appendChild(panel);

    return { fab: fab, panel: panel, closeBtn: closeBtn, messagesEl: messagesEl, typing: typing, suggestions: suggestions, suggestionItems: suggestionItems, form: form, input: input, send: send };
  }

  function scrollToBottom(messagesEl) {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function renderMessage(messagesEl, role, content, extra) {
    var msg = el("div", "ai-msg " + (role === "user" ? "user" : role === "error" ? "error" : "assistant"));
    msg.textContent = content;
    if (extra && extra.setup) {
      var setup = el("div", "ai-setup", extra.setup);
      msg.appendChild(setup);
    }
    messagesEl.appendChild(msg);
    scrollToBottom(messagesEl);
    return msg;
  }

  function renderWelcome(messagesEl) {
    messagesEl.innerHTML = "";
    renderMessage(messagesEl, "assistant",
      "Hello! I am the EASTC AI Assistant. I can help you understand Statistics, Mathematics, ICT, assignments, quizzes, and how to use this portal. What would you like to know?"
    );
  }

  function setLoading(ui, loading) {
    ui.send.disabled = loading;
    ui.input.disabled = loading;
    ui.typing.classList.toggle("show", loading);
    if (loading) scrollToBottom(ui.messagesEl);
  }

  async function sendMessage(ui, state, text) {
    var question = String(text || "").trim();
    if (!question || state.busy) return;

    ui.suggestions.style.display = "none";
    renderMessage(ui.messagesEl, "user", question);
    state.messages.push({ role: "user", content: question });
    saveLocalHistory(state.messages);
    ui.input.value = "";
    ui.input.style.height = "auto";

    state.busy = true;
    setLoading(ui, true);

    if (state.user) saveDbMessage(state.user, "user", question);

    try {
      var client = getClient();
      if (!client || !client.functions) {
        throw { message: "Supabase client is not available on this page.", setup: null };
      }

      var response = await client.functions.invoke("ai-chat", {
        body: {
          messages: state.messages.slice(-20).map(function (m) { return { role: m.role, content: m.content }; })
        }
      });

      // supabase-js v2 returns { data, error }
      if (response.error) {
        // FunctionsHttpError may contain context with JSON body
        var errBody = null;
        var errStatus = response.error.context && response.error.context.status ? response.error.context.status : null;
        try {
          if (response.error.context && typeof response.error.context.json === "function") {
            errBody = await response.error.context.json();
          }
        } catch (e) { /* ignore */ }
        var msg = (errBody && (errBody.error || errBody.message)) || response.error.message || "Could not reach the AI assistant.";
        var setup = errBody && errBody.setup ? errBody.setup : null;
        if (!setup && /not configured|AI_API_KEY|503/i.test(msg)) {
          setup = "Set the AI_API_KEY secret in Supabase (Project Settings > Edge Functions > Secrets), then deploy: supabase functions deploy ai-chat. Optional: AI_API_URL, AI_MODEL.";
        }
        if (!setup && (errStatus === 404 || errStatus === 403 || /Edge Function returned a non-2xx/i.test(msg))) {
          setup = "The 'ai-chat' Edge Function is not reachable. Deploy it with: supabase functions deploy ai-chat. Then set AI_API_KEY in Supabase Edge Function secrets.";
        }
        throw { message: msg, setup: setup };
      }

      var data = response.data || {};
      if (data.error) {
        throw { message: data.error, setup: data.setup || null };
      }

      var reply = String(data.reply || "").trim();
      if (!reply) throw { message: "The AI assistant returned an empty response. Please try again.", setup: null };

      renderMessage(ui.messagesEl, "assistant", reply);
      state.messages.push({ role: "assistant", content: reply });
      saveLocalHistory(state.messages);
      if (state.user) saveDbMessage(state.user, "assistant", reply);

    } catch (err) {
      var friendly = (err && err.message) ? err.message : "Something went wrong. Please try again.";
      var setupText = err && err.setup ? err.setup : null;
      // Network / not deployed hint
      if (!setupText && /Failed to send a request|fetch|network|FunctionsFetchError/i.test(friendly)) {
        setupText = "Make sure the Supabase Edge Function 'ai-chat' is deployed and your internet connection is working. Deploy with: supabase functions deploy ai-chat. Then set AI_API_KEY in Supabase Edge Function secrets.";
      }
      renderMessage(ui.messagesEl, "error", "Sorry, I couldn't answer right now. " + friendly, setupText ? { setup: setupText } : null);
    } finally {
      state.busy = false;
      setLoading(ui, false);
      ui.input.focus();
    }
  }

  async function init() {
    var ui = buildWidget();
    var state = { messages: [], busy: false, user: null, loadedRemote: false };

    function openPanel() {
      ui.panel.classList.add("open");
      ui.fab.setAttribute("aria-expanded", "true");
      ui.input.focus();
      if (!state.loadedRemote) {
        state.loadedRemote = true;
        getCurrentUser().then(async function (user) {
          state.user = user;
          var dbHistory = await loadDbHistory(user);
          if (dbHistory && dbHistory.length > 0) {
            state.messages = dbHistory.slice(-MAX_HISTORY);
            saveLocalHistory(state.messages);
            ui.messagesEl.innerHTML = "";
            state.messages.forEach(function (m) { renderMessage(ui.messagesEl, m.role, m.content); });
            ui.suggestions.style.display = "none";
          }
        });
      }
    }
    function closePanel() {
      ui.panel.classList.remove("open");
      ui.fab.setAttribute("aria-expanded", "false");
    }

    ui.fab.addEventListener("click", function () {
      if (ui.panel.classList.contains("open")) closePanel(); else openPanel();
    });
    ui.closeBtn.addEventListener("click", closePanel);

    // Load local history initially
    state.messages = loadLocalHistory();
    if (state.messages.length === 0) {
      renderWelcome(ui.messagesEl);
    } else {
      state.messages.forEach(function (m) { renderMessage(ui.messagesEl, m.role, m.content); });
      ui.suggestions.style.display = "none";
    }

    // Suggestions
    ui.suggestionItems.forEach(function (text) {
      var btn = el("button", "ai-suggestion", text);
      btn.type = "button";
      btn.addEventListener("click", function () { sendMessage(ui, state, text); });
      ui.suggestions.appendChild(btn);
    });

    ui.form.addEventListener("submit", function (e) {
      e.preventDefault();
      sendMessage(ui, state, ui.input.value);
    });

    ui.input.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage(ui, state, ui.input.value);
      }
    });

    ui.input.addEventListener("input", function () {
      ui.input.style.height = "auto";
      ui.input.style.height = Math.min(ui.input.scrollHeight, 120) + "px";
    });

    // Close on Escape
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && ui.panel.classList.contains("open")) closePanel();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();



