export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Use POST para gerar conteúdo." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: "A IA ainda não está configurada. Adicione GEMINI_API_KEY nas variáveis da Vercel." });
  }

  const body = req.body || {};
  const topic = typeof body.topic === "string" ? body.topic.trim().slice(0, 500) : "";
  const format = typeof body.format === "string" ? body.format.slice(0, 40) : "Curiosidades";
  const platform = typeof body.platform === "string" ? body.platform.slice(0, 40) : "TikTok";
  const duration = [30, 45, 60].includes(Number(body.duration)) ? Number(body.duration) : 45;
  const tone = typeof body.tone === "string" ? body.tone.slice(0, 40) : "Envolvente";

  if (topic.length < 3) {
    return res.status(400).json({ error: "Digite um tema com pelo menos 3 caracteres." });
  }

  const prompt = `Você é roteirista e estrategista de vídeos curtos em português brasileiro.
Crie conteúdo ORIGINAL, específico e útil sobre o tema: "${topic}".
Formato: ${format}. Plataforma: ${platform}. Duração: ${duration} segundos. Estilo: ${tone}.

Regras:
- Não repita o tema como se fosse uma informação.
- Não use frases vazias como "apresente o contexto" ou "explique o ponto principal".
- Desenvolva fatos, exemplos ou etapas concretas que realmente respondam ao tema.
- PRIORIDADE MÁXIMA: precisão factual. Antes de responder, revise mentalmente cada número, data, nome, comparação e afirmação científica. Corrija qualquer erro antes de entregar.
- Faça uma checagem factual item por item, não apenas uma revisão geral. Para cada afirmação, pergunte: isso é fato bem estabelecido, estimativa, hipótese ou especulação?
- Só apresente como confirmado aquilo que é amplamente estabelecido. Não use palavras como "confirmado", "comprovado" ou "descoberto" quando a evidência for indireta, teórica, limitada ou controversa.
- Em ciência, não confunda simulação, previsão de modelos, experimento de laboratório e observação direta. Identifique corretamente o tipo de evidência quando isso for importante.
- Exemplo obrigatório de cuidado: a chamada "chuva de diamantes" em Júpiter e Saturno é uma hipótese apoiada por modelos e estudos, não uma chuva diretamente observada nesses planetas. Se mencionar o tema, use linguagem como "cientistas propõem" ou "modelos sugerem", nunca "confirmada".
- Em comparações de tamanho ou altura, compare medidas equivalentes e explique a referência de medição. Não misture altura a partir da base com altitude acima do nível do mar sem avisar.
- Se houver dúvida relevante sobre um fato, prefira retirar o item ou explicar a incerteza de forma simples. É melhor entregar menos curiosidades confiáveis do que várias afirmações sensacionalistas.
- Não invente fontes, estudos, instituições ou referências para dar aparência de credibilidade.
- Não invente fatos, datas, estatísticas, citações, estudos ou descobertas. Se não tiver segurança em um detalhe, retire-o ou deixe explícito que é uma hipótese/possibilidade.
- Em temas científicos, diferencie fatos confirmados de hipóteses. Não transforme possibilidades em certezas.
- Se o formato for curiosidades ou Top 10, apresente itens distintos e explique cada um; não repita a mesma ideia com palavras diferentes.
- Revise o português brasileiro: ortografia, concordância, pontuação e fluidez. Nunca junte palavras ou escreva números por extenso de forma incorreta.
- Prefira números em algarismos quando isso evitar erros de escrita ou facilitar a compreensão na narração.
- Faça uma última revisão comparando o roteiro com as cenas: a narração das cenas deve corresponder ao roteiro e os tempos devem ser coerentes com a duração solicitada.
- Se for tutorial, entregue passos práticos e em ordem.
- Se for história, conte com começo, desenvolvimento e conclusão, sem inventar fatos históricos.
- Comece com um gancho forte, mantenha ritmo natural e termine com uma chamada para ação que não pareça forçada.
- Escreva para narração em voz alta, com frases claras e compatíveis com a duração indicada.
- Crie de 3 a 5 cenas com tempo aproximado, imagem específica, texto na tela e narração correspondente.
- Faça uma legenda curta e hashtags relevantes, sem exagerar.
- Crie também 3 a 5 prompts de imagem, um para cada cena, na mesma ordem. Cada prompt deve descrever uma imagem vertical 9:16, visual cinematográfico detalhado, composição clara, iluminação profissional e sem palavras, letras, logotipos ou marcas d'água na imagem.
- Os prompts de imagem devem ser descrições visuais concretas e prontas para colar em um gerador de imagens. Podem ser em inglês para melhorar a compatibilidade com geradores, mas não incluam instruções para criar texto na imagem.
- Entregue os prompts em um único texto, um por linha, no formato "Cena 1: ...", "Cena 2: ...".
- Faça uma revisão final de qualidade antes de responder: confira fatos, números, português, coerência e se não há palavras truncadas.
- Responda SOMENTE com JSON válido, sem Markdown, com exatamente estas chaves: "script", "scenes", "caption", "image_prompts". Os quatro valores devem ser textos completos.`;

  const requestBody = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.65,
      maxOutputTokens: 2600,
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          script: { type: "STRING" },
          scenes: { type: "STRING" },
          caption: { type: "STRING" },
          image_prompts: { type: "STRING" }
        },
        required: ["script", "scenes", "caption", "image_prompts"]
      }
    }
  };

  async function callModel(model) {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(14000)
    });
    const data = await response.json().catch(() => ({}));
    return { response, data, model };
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
    const result = await callWithFallback("gemini-3.5-flash-lite", "gemini-3.8-flash");

    if (!result.response.ok) {
      const message = result.data?.error?.message || "O serviço de IA não conseguiu responder.";
      const status = result.response.status === 429 ? 429 : result.response.status === 503 ? 503 : 502;
      return res.status(status).json({
        error: status === 503
          ? "Os modelos de IA estão temporariamente ocupados. Tente novamente daqui a pouco."
          : message
      });
    }

    const generatedText = result.data?.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
    if (!generatedText) {
      return res.status(502).json({ error: "A IA retornou uma resposta vazia. Tente gerar novamente." });
    }

    let output;
    try {
      output = JSON.parse(generatedText);
    } catch {
      return res.status(502).json({ error: "A IA retornou um formato inesperado. Tente gerar novamente." });
    }

    if (!output.script || !output.scenes || !output.caption || !output.image_prompts) {
      return res.status(502).json({ error: "A resposta da IA veio incompleta. Tente gerar novamente." });
    }

    return res.status(200).json({
      script: String(output.script),
      scenes: String(output.scenes),
      caption: String(output.caption),
      image_prompts: String(output.image_prompts),
      model: result.model
    });
  } catch (error) {
    const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
    return res.status(500).json({
      error: timedOut ? "A IA demorou demais para responder. Tente novamente." : "Não foi possível conectar à IA. Confira sua internet e tente novamente."
    });
  }
}