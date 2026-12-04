const $ = id => document.getElementById(id);
let latest = "";
let latestContent = null;

async function makeContent() {
  const topic = $("topic").value.trim();
  if (!topic) {
    $("topic").focus();
    toast("Escreva o tema do seu vídeo primeiro.");
    return;
  }

  const button = $("create");
  const originalLabel = button.innerHTML;
  button.disabled = true;
  button.innerHTML = "✦ Conectando à IA... <span>⌛</span>";
  $("output").classList.add("hidden");

  try {
    const response = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        topic,
        format: $("format").value,
        platform: $("platform").value,
        duration: Number($("duration").value),
        tone: $("tone").value
      })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || "Não foi possível gerar o conteúdo.");
    }

    $("script").textContent = data.script;
    $("scenes").textContent = data.scenes;
    $("caption").textContent = data.caption;
    renderImagePrompts(data.image_prompts || "");

    latestContent = { topic, script: data.script, scenes: data.scenes };
    $("reviewResult").classList.add("hidden");
    $("reviewResult").textContent = "";

    latest = `LABS AI — ${topic}
ROTEIRO
${data.script}

CENAS / STORYBOARD
${data.scenes}

PROMPTS DE IMAGEM
${data.image_prompts || "Não foram gerados prompts de imagem."}

LEGENDA E HASHTAGS
${data.caption}`;

    $("output").classList.remove("hidden");
    $("output").scrollIntoView({ behavior: "smooth", block: "start" });
    toast("Conteúdo criado com inteligência artificial!");
  } catch (error) {
    toast(error.message || "Erro ao conectar com a IA.");
  } finally {
    button.disabled = false;
    button.innerHTML = originalLabel;
  }
}

async function reviewContent() {
  if (!latestContent) {
    toast("Crie um conteúdo antes de pedir a revisão.");
    return;
  }
  const button = $("review");
  const original = button.textContent;
  button.disabled = true;
  button.textContent = "Conectando à IA para revisar... ⌛";
  const result = $("reviewResult");
  result.classList.remove("hidden");
  result.textContent = "Conectando ao modelo principal. Se houver uma falha temporária, o servidor tentará automaticamente o modelo alternativo. Isso pode levar alguns instantes...";
  try {
    const response = await fetch("/api/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...latestContent,
        duration: Number($("duration").value)
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Não foi possível revisar o conteúdo.");
    result.textContent = data.review;
    result.scrollIntoView({ behavior: "smooth", block: "nearest" });
    toast("Revisão concluída. Confira os pontos de atenção.");
  } catch (error) {
    result.textContent = error.message || "Erro ao revisar.";
    toast(result.textContent);
  } finally {
    button.disabled = false;
    button.textContent = original;
  }
}

function renderImagePrompts(raw) {
  const container = $("imagePrompts");
  container.replaceChildren();
  const prompts = String(raw || "")
    .split(/(?=Cena\s*\d+\s*:)/i)
    .map(item => item.trim())
    .filter(Boolean);

  if (!prompts.length) {
    const empty = document.createElement("p");
    empty.className = "image-help";
    empty.textContent = "Os prompts de imagem não vieram nesta resposta. Gere o conteúdo novamente.";
    container.appendChild(empty);
    return;
  }

  prompts.forEach((prompt, index) => {
    const card = document.createElement("div");
    card.className = "image-prompt";
    const text = document.createElement("p");
    text.textContent = prompt;
    const copy = document.createElement("button");
    copy.className = "small";
    copy.type = "button";
    copy.textContent = "Copiar prompt";
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(prompt.replace(/^Cena\s*\d+\s*:\s*/i, ""));
        toast("Prompt da cena " + (index + 1) + " copiado!");
      } catch {
        toast("Não foi possível copiar. Selecione o texto manualmente.");
      }
    });
    card.append(text, copy);
    container.appendChild(card);
  });
}

function toast(msg) {
  $("toast").textContent = msg;
  $("toast").classList.add("show");
  clearTimeout(window.__labsToastTimer);
  window.__labsToastTimer = setTimeout(() => $("toast").classList.remove("show"), 3200);
}

$("create").addEventListener("click", makeContent);
$("review").addEventListener("click", reviewContent);

document.querySelectorAll("[data-copy]").forEach(btn => btn.addEventListener("click", async () => {
  const value = $(btn.dataset.copy).textContent;
  try {
    await navigator.clipboard.writeText(value);
    toast("Copiado!");
  } catch (e) {
    toast("Selecione e copie o texto.");
  }
}));

$("download").addEventListener("click", () => {
  const blob = new Blob([latest], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "labs-ai-roteiro.txt";
  a.click();
  URL.revokeObjectURL(url);
});


// Registro do aplicativo instalável. As chamadas /api nunca são armazenadas em cache.
if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/service-worker.js").catch(() => {
      // O site continua funcionando normalmente se o registro falhar.
    });
  });
}

// O Chrome/Android oferece o convite nativo de instalação quando os requisitos são atendidos.
let deferredInstallPrompt = null;
const installButton = $("installApp");

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  deferredInstallPrompt = event;
  if (installButton) installButton.hidden = false;
});

if (installButton) {
  installButton.addEventListener("click", async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    installButton.hidden = true;
  });
}

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  if (installButton) installButton.hidden = true;
  toast("LABS AI instalado no dispositivo!");
});
