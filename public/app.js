const messageList = document.getElementById("messageList");
const messageInput = document.getElementById("messageInput");
const sendButton = document.getElementById("sendButton");
const clearChatButton = document.getElementById("clearChatButton");
const imageInput = document.getElementById("imageInput");
const imagePreviewList = document.getElementById("imagePreviewList");
const warningBanner = document.getElementById("warningBanner");
const modelName = document.getElementById("modelName");
const imageMode = document.getElementById("imageMode");
const statusPill = document.getElementById("statusPill");
const messageTemplate = document.getElementById("messageTemplate");
const CHAT_STORAGE_KEY = "ollama-local-chat-history-v1";
const CODE_SCALE_STORAGE_KEY = "ollama-local-code-scale-v1";
const codeScaleInput = document.getElementById("codeScaleInput");
const codeScaleValue = document.getElementById("codeScaleValue");

let messages = [];
let pendingImages = [];
let supportsImages = false;

function applyCodeScale(value) {
  const numericValue = Number(value) || 100;
  document.documentElement.style.setProperty("--code-scale", `${numericValue}%`);
  codeScaleInput.value = String(numericValue);
  codeScaleValue.textContent = `${numericValue}%`;
}

function loadCodeScale() {
  try {
    const storedValue = localStorage.getItem(CODE_SCALE_STORAGE_KEY);
    applyCodeScale(storedValue || 100);
  } catch (error) {
    applyCodeScale(100);
  }
}

function saveCodeScale(value) {
  try {
    localStorage.setItem(CODE_SCALE_STORAGE_KEY, String(value));
  } catch (error) {
    console.error("Unable to save code scale:", error);
  }
}

function setStatus(text) {
  statusPill.textContent = text;
}

function setWarning(text) {
  if (text) {
    warningBanner.hidden = false;
    warningBanner.textContent = text;
    return;
  }

  warningBanner.hidden = true;
  warningBanner.textContent = "";
}

function escapeHtml(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function formatInlineCode(text) {
  const escaped = escapeHtml(text);
  return escaped.replace(/`([^`]+)`/g, "<code>$1</code>");
}

function highlightPython(code) {
  let escaped = escapeHtml(code);
  const placeholders = [];

  function nextToken() {
    return `__token_${placeholders.length.toString(36)}__`;
  }

  function protect(pattern, className, mapMatch = (match) => ({ prefix: "", value: match })) {
    escaped = escaped.replace(pattern, (...args) => {
      const match = args[0];
      const groups = args.slice(1, -2);
      const token = nextToken();
      const { prefix = "", value = match } = mapMatch(match, groups);
      placeholders.push(`${prefix}<span class="${className}">${value}</span>`);
      return token;
    });
  }

  protect(/(^|\s)(#.*)$/gm, "syntax-comment", (_match, groups) => ({
    prefix: groups[0] || "",
    value: groups[1] || "",
  }));
  protect(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g, "syntax-string");
  protect(/\b(\d+(?:\.\d+)?)\b/g, "syntax-number");
  protect(
    /\b(False|None|True|and|as|assert|async|await|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield)\b/g,
    "syntax-keyword"
  );
  protect(
    /\b(self|cls|print|len|range|str|int|float|dict|list|set|tuple|open|enumerate|zip|map|filter|sum|min|max)\b/g,
    "syntax-builtin"
  );

  placeholders.forEach((value, index) => {
    const token = `__token_${index.toString(36)}__`;
    escaped = escaped.replace(token, value);
  });

  return escaped;
}

function renderCodeBlock(language, code) {
  const normalizedLanguage = (language || "").trim().toLowerCase();
  const body =
    normalizedLanguage === "python" || normalizedLanguage === "py"
      ? highlightPython(code)
      : escapeHtml(code);

  const label = normalizedLanguage || "code";
  return (
    `<pre class="code-block"><div class="code-block-label">${label}</div>` +
    `<code class="language-${label}">${body}</code></pre>`
  );
}

function formatMessage(text) {
  const parts = [];
  const fencePattern = /```(\w+)?\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;

  while ((match = fencePattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(`<span>${formatInlineCode(text.slice(lastIndex, match.index))}</span>`);
    }

    parts.push(renderCodeBlock(match[1], match[2].replace(/\n$/, "")));
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push(`<span>${formatInlineCode(text.slice(lastIndex))}</span>`);
  }

  return parts.length ? parts.join("") : formatInlineCode(text);
}

function getPersistedMessages() {
  return messages.filter((message) => !message.pending).map((message) => ({
    role: message.role,
    content: message.content,
    images: Array.isArray(message.images) ? message.images : [],
  }));
}

function saveChatHistory() {
  try {
    localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(getPersistedMessages()));
  } catch (error) {
    console.error("Unable to save chat history:", error);
  }
}

function loadChatHistory() {
  try {
    const rawValue = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!rawValue) {
      return false;
    }

    const parsed = JSON.parse(rawValue);
    if (!Array.isArray(parsed)) {
      return false;
    }

    messages = parsed
      .filter((message) => message && typeof message.role === "string" && typeof message.content === "string")
      .map((message) => ({
        role: message.role,
        content: message.content,
        images: Array.isArray(message.images) ? message.images : [],
      }));

    return messages.length > 0;
  } catch (error) {
    console.error("Unable to load chat history:", error);
    return false;
  }
}

function renderMessages() {
  messageList.innerHTML = "";

  for (const message of messages) {
    const fragment = messageTemplate.content.cloneNode(true);
    const root = fragment.querySelector(".message");
    const roleEl = fragment.querySelector(".message-role");
    const statusEl = fragment.querySelector(".message-status");
    const bodyEl = fragment.querySelector(".message-body");
    const imagesEl = fragment.querySelector(".message-images");

    root.classList.add(message.role);
    if (message.pending) {
      root.classList.add("pending");
      statusEl.hidden = false;
      statusEl.classList.add("is-spinning");
      statusEl.title = "Модель обрабатывает сообщение";
    }
    roleEl.textContent = message.role === "user" ? "Вы" : "Модель";
    bodyEl.innerHTML = formatMessage(message.content);

    if (Array.isArray(message.images)) {
      for (const image of message.images) {
        const preview = document.createElement("img");
        preview.src = image.data;
        preview.alt = image.name || "attachment";
        imagesEl.appendChild(preview);
      }
    }

    messageList.appendChild(fragment);
  }

  messageList.scrollTop = messageList.scrollHeight;
}

function startThinkingIndicator() {
  messages.push({
    role: "assistant",
    content: "Запрос получен. Модель обрабатывает сообщение...",
    images: [],
    pending: true,
  });
  renderMessages();
}

function renderPendingImages() {
  imagePreviewList.innerHTML = "";

  for (const [index, image] of pendingImages.entries()) {
    const wrapper = document.createElement("div");
    wrapper.className = "image-preview";

    const preview = document.createElement("img");
    preview.src = image.data;
    preview.alt = image.name;

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.textContent = "×";
    removeButton.addEventListener("click", () => {
      pendingImages.splice(index, 1);
      renderPendingImages();
    });

    wrapper.append(preview, removeButton);
    imagePreviewList.appendChild(wrapper);
  }
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`Unable to read file ${file.name}`));
    reader.readAsDataURL(file);
  });
}

async function loadConfig() {
  try {
    const response = await fetch("/api/config");
    const config = await response.json();
    supportsImages = Boolean(config.supportsImages);
    modelName.textContent = config.model;
    imageMode.textContent = supportsImages ? "vision включён" : "текущая модель без vision";
    if (!supportsImages) {
      setWarning("Текущая модель не умеет анализировать изображения. Вы можете прикреплять картинки, но для распознавания нужен vision-модель в Ollama.");
    }
  } catch (error) {
    modelName.textContent = "Ошибка загрузки";
    imageMode.textContent = "Недоступно";
    setWarning("Не удалось загрузить конфигурацию сервера.");
  }
}

async function handleFiles(fileList) {
  const files = Array.from(fileList).filter((file) => file.type.startsWith("image/"));
  const converted = await Promise.all(
    files.map(async (file) => ({
      name: file.name,
      type: file.type,
      data: await fileToDataUrl(file),
    }))
  );

  pendingImages.push(...converted);
  renderPendingImages();
}

async function sendMessage() {
  const content = messageInput.value.trim();
  if (!content && pendingImages.length === 0) {
    return;
  }

  setStatus("Отправка...");
  setWarning(!supportsImages && pendingImages.length ? "Картинки прикреплены, но текущая модель их не анализирует." : "");
  sendButton.disabled = true;

  const userMessage = {
    role: "user",
    content: content || "[Прикреплены изображения]",
    images: pendingImages.map((image) => ({ ...image })),
  };

  messages.push(userMessage);
  saveChatHistory();
  renderMessages();
  startThinkingIndicator();

  const payload = {
    messages: messages.filter((message) => !message.pending).map((message) => ({
      role: message.role,
      content: message.content,
      images: message.images || [],
    })),
  };

  messageInput.value = "";
  pendingImages = [];
  renderPendingImages();

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.details || data.error || "Unknown error");
    }

    if (data.imageWarning) {
      setWarning(data.imageWarning);
    }

    const pendingIndex = messages.findIndex((message) => message.pending);
    const assistantMessage = {
      role: "assistant",
      content: data.message?.content || "Пустой ответ от модели.",
      images: [],
    };

    if (pendingIndex >= 0) {
      messages[pendingIndex] = assistantMessage;
    } else {
      messages.push(assistantMessage);
    }
    saveChatHistory();
    renderMessages();
    setStatus("Готов");
  } catch (error) {
    const pendingIndex = messages.findIndex((message) => message.pending);
    const errorMessage = {
      role: "assistant",
      content: `Ошибка: ${error.message}`,
      images: [],
    };

    if (pendingIndex >= 0) {
      messages[pendingIndex] = errorMessage;
    } else {
      messages.push(errorMessage);
    }
    saveChatHistory();
    renderMessages();
    setStatus("Ошибка");
  } finally {
    sendButton.disabled = false;
  }
}

imageInput.addEventListener("change", async (event) => {
  if (!event.target.files?.length) {
    return;
  }

  try {
    await handleFiles(event.target.files);
  } finally {
    imageInput.value = "";
  }
});

sendButton.addEventListener("click", sendMessage);

clearChatButton.addEventListener("click", () => {
  messages = [];
  pendingImages = [];
  messageInput.value = "";
  localStorage.removeItem(CHAT_STORAGE_KEY);
  renderMessages();
  renderPendingImages();
  setStatus("Готов");
  setWarning(!supportsImages ? "Текущая модель не умеет анализировать изображения. Вы можете прикреплять картинки, но для распознавания нужен vision-модель в Ollama." : "");
});

codeScaleInput.addEventListener("input", (event) => {
  const nextValue = event.target.value;
  applyCodeScale(nextValue);
  saveCodeScale(nextValue);
});

messageInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
});

if (!loadChatHistory()) {
  messages.push({
    role: "assistant",
    content: "Привет! Я подключен к локальному Ollama. Напишите сообщение или прикрепите изображения перед отправкой.",
    images: [],
  });
  saveChatHistory();
}

renderMessages();
renderPendingImages();
loadCodeScale();
loadConfig();
