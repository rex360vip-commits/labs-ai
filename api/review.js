export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Use POST para revisar conteúdo." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: "A IA ainda não está configurada na Vercel." });
  }

  const body = req.body || {};
  const script = typeof body.script === "string" ? body.script.slice(0, 9000) : "";
  const scenes = typeof body.scenes === "string" ? body.scenes.slice(0, 12000) : "";
  const duration = [30, 45, 60].includes(Number(body.duration)) ? Number(body.duration) : 45;
  const topic = typeof body.topic === "string" ? body.topic.slice(0, 500) : "";

  // Busca referências públicas sem chave adicional. Os resultados são pistas,
  // não comprovação científica; a IA deve avaliar se cada trecho sustenta a afirmação.
  async function findPublicReferences(text) {
    const claims = String(text || "")
      .split(/(?<=[.!?])\s+/)
      .map(value => value.trim())
      .filter(value => value.length >= 55 && value.split(/\s+/).length >= 9)
      .slice(0, 5);

    const found = await Promise.all(claims.map(async claim => {
      try {
        const query = claim.replace(/^(primeir[ao]|segund[ao]|terceir[ao]|quart[ao]|quint[ao])\s*[:,-]?\s*/i, "").slice(0, 220);
        const params = new URLSearchParams({
          action: "query",
          generator: "search",
          gsrsearch: query,
          gsrnamespace: "0",
          gsrlimit: "2",
          prop: "extracts|info",
          exintro: "1",
          explaintext: "1",
          inprop: "url",
          format: "json",
          origin: "*"
        });
        const response = await fetch("https://pt.wikipedia.org/w/api.php?" + params.toString(), {
          signal: AbortSignal.timeout(4500)
        });
        if (!response.ok) return [];
        const data = await response.json();
        return Object.values(data?.query?.pages || {}).map(page => ({
          title: String(page.title || ""),
          extract: String(page.extract || "").slice(0, 900),
          url: String(page.fullurl || "")
        })).filter(page => page.title && page.extract.length > 60 && page.url);
      } catch {
        return [];
      }
    }));

    const unique = new Map();
    for (const page of found.flat()) {
      if (!unique.has(page.url)) unique.set(page.url, page);
    }
    return [...unique.values()].slice(0, 6);
  }

  if (script.length < 20 || scenes.length < 20) {
    return res.status(400).json({ error: "Gere um roteiro completo antes de pedir a revisão." });
  }

  const publicReferences = await findPublicReferences(script);
  const referencesText = publicReferences.length
    ? publicReferences.map((item, index) => String(index + 1) + ". " + item.title + "\n" + item.extract + "\nURL: " + item.url).join("\n\n")
    : "Nenhuma referência útil foi encontrada automaticamente. Não invente fontes nem diga que houve confirmação externa.";

  const prompt = `Você é um revisor rigoroso de roteiros curtos em português brasileiro. Faça uma AUDITORIA do conteúdo abaixo antes da publicação.
Tema: ${topic}
Duração escolhida: ${duration} segundos.

ROTEIRO:
${script}

CENAS:
${scenes}

REFERÊNCIAS PÚBLICAS ENCONTRADAS (WIKIPÉDIA; material terciário, pode ser incompleto ou não sustentar a afirmação):
${referencesText}

Verifique:
1. Afirmações científicas/históricas: se são fatos estabelecidos, estimativas, hipóteses ou especulações. Aponte afirmações apresentadas com certeza indevida. Não invente fontes nem alegue que a pesquisa confirmou uma afirmação sem suporte direto.
2. Números, datas, nomes próprios, comparações e superlativos ("maior", "primeiro", "único"): sinalize quando forem incertos, controversos ou dependentes de medição.
3. Consistência entre roteiro e cenas: narração deve corresponder ao roteiro e as cenas não devem acrescentar fatos novos duvidosos.
4. Duração: conte aproximadamente as palavras do roteiro e estime o tempo de narração a 130–150 palavras por minuto. Compare com ${duration} segundos. Informe se está curto, adequado ou longo.
5. Português: erros claros, frases confusas ou palavras difíceis de narrar.
6. PROMESSA E QUANTIDADE: confira o tema e o roteiro. Se o tema ou gancho promete um número específico (por exemplo, 5 curiosidades), conte os itens realmente apresentados no roteiro e confirme se todos são distintos. Não confunda frases de introdução com uma curiosidade. Informe claramente qualquer diferença.
7. AUDITORIA DAS PRÓPRIAS CORREÇÕES: antes de sugerir uma frase substituta, confira se ela corrige o problema identificado, se não contradiz o roteiro e se não introduz fatos novos sem base. Se sugerir um roteiro reescrito, confira item por item, numere os itens quando houver uma quantidade prometida e conte novamente para garantir que a quantidade está correta. Nunca diga que há 5 itens se só houver 4. Não invente curiosidades para completar uma lista; se não tiver segurança, peça verificação.
8. USO DAS FONTES: avalie se cada referência realmente sustenta a afirmação específica. A Wikipédia é apenas ponto de partida e pode estar incompleta ou desatualizada. Não chame uma afirmação de confirmada só porque encontrou uma página relacionada. Se a fonte não sustentar diretamente a afirmação, diga isso. Inclua os links exatos das páginas úteis ao lado dos pontos correspondentes. Se não houver fonte útil, informe que a consulta automática não encontrou suporte suficiente.
9. FIDELIDADE AO MATERIAL: baseie-se somente no tema, roteiro e cenas recebidos nesta solicitação. Não misture exemplos, roteiros anteriores ou informações de outras conversas.

Seja honesto: se não puder confirmar uma afirmação com conhecimento confiável, marque como "precisa de verificação" em vez de inventar uma correção. Não trate esta auditoria como checagem na web.
Responda em português brasileiro, de forma curta e prática, neste formato:
RESULTADO: APROVADO / APROVADO COM AJUSTES / PRECISA DE CORREÇÕES
DURAÇÃO: estimativa em segundos e avaliação em relação à duração escolhida
PONTOS DE ATENÇÃO: lista dos problemas encontrados; se não houver, diga isso
CORREÇÕES SUGERIDAS: frases prontas para substituir os trechos problemáticos
ANTES DE PUBLICAR: uma orientação final objetiva.`;

  const requestBody = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 1400 }
  };

  async function callModel(model) {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(18000)
    });
    const data = await response.json().catch(() => ({}));
    return { response, data };
  }

  // Retry apenas falhas transitórias. Erros de autenticação/entrada não melhoram trocando de modelo.
  function isRetryableStatus(status) {
    return [404, 408, 425, 429, 500, 502, 503, 504].includes(status);
  }

  function isRetryableNetworkError(error) {
    return error?.name === "TimeoutError" ||
      error?.name === "AbortError" ||
      error?.name === "TypeError";
  }

  async function callWithFallback(primaryModel, fallbackModel) {
    try {
      const first = await callModel(primaryModel);
      if (!isRetryableStatus(first.response.status)) {
        return { ...first, attempts: 1 };
      }
      const second = await callModel(fallbackModel);
      return { ...second, attempts: 2, fallbackReason: `HTTP ${first.response.status}` };
    } catch (error) {
      if (!isRetryableNetworkError(error)) throw error;
      const second = await callModel(fallbackModel);
      return { ...second, attempts: 2, fallbackReason: "falha temporária de conexão ou timeout" };
    }
  }

  try {
    // Faz no máximo uma tentativa principal e uma tentativa alternativa.
    const result = await callWithFallback("gemini-3.8-flash", "gemini-3.5-flash-lite");
    if (!result.response.ok) {
      return res.status(result.response.status === 429 ? 429 : 502).json({
        error: "Não foi possível concluir a revisão agora. Tente novamente em instantes."
      });
    }
    const review = result.data?.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
    if (!review) return res.status(502).json({ error: "A revisão veio vazia. Tente novamente." });
    return res.status(200).json({ review });
  } catch (error) {
    const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
    return res.status(500).json({
      error: timedOut ? "A revisão demorou demais. Tente novamente." : "Não foi possível conectar à IA para revisar."
    });
  }
}
