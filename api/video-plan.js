export default async function handler(req,res){
  if(req.method!=="POST"){res.setHeader("Allow","POST");return res.status(405).json({error:"Use POST para criar um plano."})}
  const apiKey=process.env.GEMINI_API_KEY;if(!apiKey)return res.status(503).json({error:"A IA não está configurada no servidor."});
  const body=req.body||{};const topic=typeof body.topic==="string"?body.topic.trim().slice(0,500):"";
  const format=["both","vertical","horizontal"].includes(body.format)?body.format:"both";
  const style=["mixed","faceless","documentary","animated"].includes(body.style)?body.style:"mixed";
  const duration=[30,45,60,90].includes(Number(body.duration))?Number(body.duration):45;
  if(topic.length<3)return res.status(400).json({error:"Digite um tema com pelo menos 3 caracteres."});
  const formats=format==="both"?"vertical 9:16 e horizontal 16:9":format==="vertical"?"vertical 9:16":"horizontal 16:9";
  const styles={mixed:"Escolha o estilo mais adequado para cada cena, alternando documentário, faceless, animação e cinematográfico quando fizer sentido.",faceless:"Não mostre apresentador; conte visualmente com ambientes, objetos, imagens e motion graphics.",documentary:"Documentário cinematográfico realista, com imagens de aparência natural e composição de filme.",animated:"Animação original, mantendo personagens e direção de arte consistentes entre cenas."};
  const prompt=`Você é diretor de criação, roteirista e editor de vídeos. Planeje um vídeo original em português brasileiro.
TEMA: ${topic}
FORMATO: ${formats}
DURAÇÃO TOTAL: ${duration} segundos
DIREÇÃO VISUAL: ${styles[style]}

Entregue um plano de produção completo, realista e pronto para revisão:
- roteiro de narração com duração compatível com o tempo pedido (aprox. 125 a 145 palavras/minuto; para vídeos curtos, frases naturais e concisas);
- entre 4 e 8 cenas, com tempos de início e fim em segundos, cobrindo a duração sem lacunas;
- cada cena precisa ter visual concreto, prompt de imagem detalhado e texto curto na tela;
- cada cena precisa conter o trecho exato da narração que corresponde a ela;
- prompts devem prever composições adaptáveis aos formatos solicitados. Quando ambos forem solicitados, descreva enquadramento central seguro para recorte vertical e horizontal;
- escolha estilos de cena coerentes com o tema e mantenha continuidade visual quando houver personagens;
- não invente fatos, estatísticas, datas, fontes ou citações. Se o tema exigir fatos, use apenas conhecimento bem estabelecido e sinalize incerteza no texto;
- crie legenda e hashtags adequadas;
- divida o roteiro em trechos curtos para legendas. Os tempos das cenas devem ser numéricos e cobrir o vídeo.

Retorne SOMENTE JSON válido neste formato:
{
 "title":"título curto",
 "narration":"roteiro completo",
 "caption":"legenda",
 "hashtags":["#tag1","#tag2"],
 "scenes":[
  {"start_seconds":0,"end_seconds":7,"timecode":"00:00–00:07","visual":"descrição concreta da cena","image_prompt":"prompt visual pronto para gerador de imagem, sem texto, logotipos ou marcas d'água","on_screen_text":"texto curto na tela","narration":"trecho correspondente da narração"}
 ]
}
Use exatamente as chaves indicadas e 4 a 8 cenas.`;
  const schema={type:"OBJECT",properties:{title:{type:"STRING"},narration:{type:"STRING"},caption:{type:"STRING"},hashtags:{type:"ARRAY",items:{type:"STRING"}},scenes:{type:"ARRAY",items:{type:"OBJECT",properties:{start_seconds:{type:"NUMBER"},end_seconds:{type:"NUMBER"},timecode:{type:"STRING"},visual:{type:"STRING"},image_prompt:{type:"STRING"},on_screen_text:{type:"STRING"},narration:{type:"STRING"}},required:["start_seconds","end_seconds","timecode","visual","image_prompt","on_screen_text","narration"]}}},required:["title","narration","caption","hashtags","scenes"]};
  async function call(model){
    const started=Date.now();
    console.info("[video-plan] Gemini request started", {model});
    try{
      const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent",{
        method:"POST",
        headers:{"Content-Type":"application/json","x-goog-api-key":apiKey},
        body:JSON.stringify({contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{temperature:0.55,maxOutputTokens:2600,responseMimeType:"application/json",responseSchema:schema}}),
        signal:AbortSignal.timeout(24000)
      });
      const data=await response.json().catch(()=>({}));
      console.info("[video-plan] Gemini response", {model,status:response.status,duration_ms:Date.now()-started});
      return {ok:response.ok,status:response.status,data,duration_ms:Date.now()-started};
    }catch(error){
      const timeout=error?.name==="TimeoutError"||error?.name==="AbortError";
      console.error("[video-plan] Gemini request failed", {model,kind:timeout?"timeout":"network",duration_ms:Date.now()-started,message:String(error?.message||error).slice(0,180)});
      return {ok:false,timeout,status:0,data:{},duration_ms:Date.now()-started};
    }
  }
  try{
    // Flash-Lite é a primeira opção para reduzir a latência; Flash fica como alternativa.
    let result=await call("gemini-3.5-flash-lite");
    if(!result.ok&&([408,425,429,500,502,503,504].includes(result.status)||result.timeout||result.status===0)){
      console.warn("[video-plan] Retrying with fallback model", {first_status:result.status,first_timeout:!!result.timeout});
      result=await call("gemini-3.8-flash");
    }
    if(!result.ok){
      if(result.timeout)return res.status(504).json({error:"A IA excedeu o tempo de resposta nas duas tentativas. Aguarde um pouco e tente novamente."});
      if(result.status===429)return res.status(429).json({error:"A IA atingiu temporariamente o limite de requisições. Aguarde um pouco antes de tentar novamente."});
      if(result.status===400||result.status===401||result.status===403){
        console.error("[video-plan] Gemini rejected request", {status:result.status,details:JSON.stringify(result.data?.error||{}).slice(0,500)});
        return res.status(502).json({error:"O serviço de IA recusou a solicitação. Verifique a chave e as permissões do Gemini no servidor."});
      }
      return res.status(502).json({error:"O serviço de IA está temporariamente indisponível. Tente novamente em instantes."});
    }
    const raw=result.data?.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("").trim();
    if(!raw)return res.status(502).json({error:"A IA retornou uma resposta vazia."});
    let plan;try{plan=JSON.parse(raw)}catch{return res.status(502).json({error:"A IA retornou um formato inesperado. Tente novamente."})}
    if(!plan.narration||!Array.isArray(plan.scenes)||plan.scenes.length<4||plan.scenes.length>8)return res.status(502).json({error:"O plano veio incompleto ou fora do limite de 4 a 8 cenas. Tente gerar novamente."});
    // Corrige tempos inconsistentes da IA: cenas contíguas e duração total igual à solicitada.
    const rawDurations=plan.scenes.map(scene=>{
      const start=Number(scene.start_seconds),end=Number(scene.end_seconds);
      return Number.isFinite(start)&&Number.isFinite(end)&&end>start?end-start:null;
    });
    const validDurations=rawDurations.every(value=>value!==null);
    const sourceTotal=validDurations?rawDurations.reduce((sum,value)=>sum+value,0):0;
    const durations=validDurations&&sourceTotal>0
      ?rawDurations.map(value=>value*duration/sourceTotal)
      :plan.scenes.map(()=>duration/plan.scenes.length);
    let cursor=0;
    plan.scenes=plan.scenes.map((scene,index)=>{
      const start=Math.round(cursor*100)/100;
      cursor+=durations[index];
      const end=index===plan.scenes.length-1?duration:Math.round(cursor*100)/100;
      const stamp=seconds=>{
        const minutes=Math.floor(seconds/60),remaining=Math.floor(seconds%60);
        return String(minutes).padStart(2,"0")+":"+String(remaining).padStart(2,"0");
      };
      return {...scene,start_seconds:start,end_seconds:end,timecode:stamp(start)+"–"+stamp(end)};
    });
    return res.status(200).json({plan});
  }catch(error){
    console.error("[video-plan] Unexpected handler error", {message:String(error?.message||error).slice(0,180)});
    return res.status(500).json({error:"Não foi possível concluir a geração. Tente novamente."});
  }
}
