const $ = id => document.getElementById(id);
let latest = "";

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
  button.innerHTML = "✦ A IA está criando... <span>⌛</span>";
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

    latest = `LABS AI — ${topic}
ROTEIRO
${data.script}

CENAS / STORYBOARD
${data.scenes}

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

function toast(msg) {
  $("toast").textContent = msg;
  $("toast").classList.add("show");
  clearTimeout(window.__labsToastTimer);
  window.__labsToastTimer = setTimeout(() => $("toast").classList.remove("show"), 3200);
}

$("create").addEventListener("click", makeContent);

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
