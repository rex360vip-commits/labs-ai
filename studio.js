const $ = id => document.getElementById(id);
let latestPlan = null;
function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");clearTimeout(window.__studioToast);window.__studioToast=setTimeout(()=>el.classList.remove("show"),2800)}
function safeText(value){return String(value??"")}
function renderScenes(scenes){
  const root=$("scenes");root.replaceChildren();
  (Array.isArray(scenes)?scenes:[]).forEach((scene,index)=>{
    const card=document.createElement("article");card.className="scene";
    const title=document.createElement("h4");title.textContent="CENA "+(index+1)+" · "+safeText(scene.timecode);
    const add=(label,value)=>{const p=document.createElement("p");const strong=document.createElement("strong");strong.textContent=label+": ";p.append(strong,document.createTextNode(safeText(value)));card.appendChild(p)};
    card.appendChild(title);add("Visual",scene.visual);add("Prompt de imagem",scene.image_prompt);add("Texto na tela",scene.on_screen_text);add("Narração",scene.narration);
    root.appendChild(card);
  });
}
function makeSrt(plan){
  return (plan.scenes||[]).map((scene,index)=>{
    const start=Math.max(0,Number(scene.start_seconds)||index*5);const end=Math.max(start+1,Number(scene.end_seconds)||start+5);
    const stamp=s=>{const h=String(Math.floor(s/3600)).padStart(2,"0"),m=String(Math.floor(s%3600/60)).padStart(2,"0"),sec=String(Math.floor(s%60)).padStart(2,"0"),ms=String(Math.round((s%1)*1000)).padStart(3,"0");return h+":"+m+":"+sec+","+ms};
    return (index+1)+"\n"+stamp(start)+" --> "+stamp(end)+"\n"+safeText(scene.narration||scene.on_screen_text)+"\n";
  }).join("\n");
}
function fullText(plan){return "LABS AI — PLANO DE VÍDEO\n"+plan.title+"\n\nROTEIRO DE NARRAÇÃO\n"+plan.narration+"\n\nCENAS\n"+(plan.scenes||[]).map((s,i)=>"CENA "+(i+1)+" · "+s.timecode+"\nVisual: "+s.visual+"\nPrompt: "+s.image_prompt+"\nTexto na tela: "+s.on_screen_text+"\nNarração: "+s.narration).join("\n\n")+"\n\nLEGENDA\n"+plan.caption+"\n\nHASHTAGS\n"+(plan.hashtags||[]).join(" ")}
async function copyText(text){try{await navigator.clipboard.writeText(text);toast("Copiado!")}catch{toast("Não foi possível copiar automaticamente.")}}
$("generate").addEventListener("click",async()=>{
  const topic=$("topic").value.trim();if(topic.length<3){toast("Digite um tema com pelo menos 3 caracteres.");$("topic").focus();return}
  const button=$("generate");button.disabled=true;button.textContent="A IA está planejando as cenas…";
  try{
    const response=await fetch("/api/video-plan",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({topic,format:$("format").value,style:$("style").value,duration:Number($("duration").value),mode:$("mode").value})});
    const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||"Não foi possível criar o plano.");
    if(!data.plan||!Array.isArray(data.plan.scenes)||!data.plan.narration)throw new Error("A resposta da IA veio incompleta. Tente novamente.");
    latestPlan=data.plan;$("narration").textContent=data.plan.narration;$("caption").textContent=(data.plan.caption||"")+"\n\n"+(data.plan.hashtags||[]).join(" ");renderScenes(data.plan.scenes);$("results").classList.remove("hidden");$("results").scrollIntoView({behavior:"smooth"});toast("Plano de vídeo criado!");
  }catch(error){toast(error.message||"Erro ao conectar à IA.")}finally{button.disabled=false;button.textContent="✦ Criar plano de vídeo"}
});
document.querySelectorAll("[data-copy]").forEach(button=>button.addEventListener("click",()=>copyText($(button.dataset.copy).textContent)));
$("copyAll").addEventListener("click",()=>latestPlan&&copyText(fullText(latestPlan)));
function saveFile(name,content,type){const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$("download").addEventListener("click",()=>latestPlan&&saveFile("labs-ai-plano-de-video.txt",fullText(latestPlan),"text/plain;charset=utf-8"));
$("downloadSrt").addEventListener("click",()=>latestPlan&&saveFile("labs-ai-legendas.srt",makeSrt(latestPlan),"application/x-subrip;charset=utf-8"));
