(() => {
  const byId = id => document.getElementById(id);
  let selectedImages = [];
  const status = message => { const el=byId("mediaStatus"); if(el) el.textContent=message; };
  const esc = value => String(value || "");
  const commonsSearch = async (query) => {
    const url = "https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch="+encodeURIComponent("filetype:bitmap "+query.slice(0,180))+"&gsrnamespace=6&gsrlimit=1&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1280&format=json&origin=*";
    const response = await fetch(url);
    if(!response.ok) throw new Error("A busca de imagens não respondeu.");
    const data = await response.json();
    const page = Object.values(data.query?.pages || {})[0];
    const info = page?.imageinfo?.[0];
    if(!info) return null;
    const meta=info.extmetadata||{};
    const plain = key => String(meta[key]?.value || "").replace(/<[^>]*>/g," ").replace(/&amp;/g,"&").trim();
    return {title:page.title, url:info.thumburl||info.url, source:info.descriptionurl, license:plain("LicenseShortName")||"Consulte a página da imagem", artist:plain("Artist")||"Autor não informado", credit:plain("Credit")};
  };
  function renderMediaCards(plan) {
    const root=byId("mediaScenes"); root.replaceChildren();
    selectedImages = (plan.scenes||[]).map(()=>null);
    (plan.scenes||[]).forEach((scene,index)=>{
      const row=document.createElement("article"); row.className="media-scene";
      const placeholder=document.createElement("div"); placeholder.className="media-empty"; placeholder.textContent="Sem imagem";
      const info=document.createElement("div");
      const heading=document.createElement("p"); heading.textContent="Cena "+(index+1)+" · "+esc(scene.timecode);
      const desc=document.createElement("p"); desc.textContent=esc(scene.visual);
      const license=document.createElement("p"); license.className="media-credit"; license.textContent="Imagem ainda não selecionada.";
      info.append(heading,desc,license); row.append(placeholder,info); root.append(row);
      row.dataset.index=String(index);
    });
    byId("mediaStudio").classList.remove("hidden");
    byId("exportWebm").disabled=true;
  }
  async function findImages() {
    if(!window.latestPlan && typeof latestPlan==="undefined") { status("Gere primeiro um plano de vídeo."); return; }
    const plan=typeof latestPlan!=="undefined"?latestPlan:window.latestPlan;
    if(!plan?.scenes?.length){status("Gere primeiro um plano de vídeo.");return;}
    const button=byId("findImages");button.disabled=true;
    selectedImages=plan.scenes.map(()=>null);
    let found=0;
    for(let i=0;i<plan.scenes.length;i++){
      status("Buscando imagem gratuita "+(i+1)+" de "+plan.scenes.length+"…");
      try {
        const item=await commonsSearch(plan.scenes[i].image_prompt || plan.scenes[i].visual);
        if(item){
          selectedImages[i]=item;found++;
          const row=byId("mediaScenes").children[i];
          const img=document.createElement("img");img.src=item.url;img.alt=item.title;img.crossOrigin="anonymous";
          row.replaceChild(img,row.firstChild);
          const credit=row.querySelector(".media-credit");
          credit.textContent=item.license+" · "+item.artist;
          const link=document.createElement("a");link.href=item.source;link.target="_blank";link.rel="noopener";link.textContent="Ver origem e licença";
          row.children[1].append(link);
          img.addEventListener("error",()=>{img.replaceWith(Object.assign(document.createElement("div"),{className:"media-empty",textContent:"Imagem indisponível"}));selectedImages[i]=null;});
        }
      } catch(error) { console.warn("Wikimedia search failed",error); }
    }
    button.disabled=false;
    byId("exportWebm").disabled=found===0;
    status(found+" de "+plan.scenes.length+" imagens encontradas. Confira a licença e a origem antes de publicar. A exportação será uma prévia WebM sem áudio.");
  }
  function speak() {
    const plan=typeof latestPlan!=="undefined"?latestPlan:window.latestPlan;
    if(!plan?.narration || !("speechSynthesis" in window)){status("A leitura de voz não está disponível neste navegador.");return;}
    speechSynthesis.cancel();
    const utterance=new SpeechSynthesisUtterance(plan.narration);
    utterance.lang="pt-BR"; utterance.rate=0.96;
    utterance.onstart=()=>status("Lendo a narração em voz alta. Este áudio é apenas uma prévia e não entra no vídeo exportado.");
    utterance.onend=()=>status("Prévia da narração concluída.");
    utterance.onerror=()=>status("O navegador não conseguiu reproduzir a narração.");
    speechSynthesis.speak(utterance);
  }
  const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
  function loadImage(url) {
    return new Promise(resolve=>{
      const img=new Image();img.crossOrigin="anonymous";img.onload=()=>resolve(img);img.onerror=()=>resolve(null);img.src=url;
    });
  }
  function drawCover(ctx,img,w,h) {
    if(!img){ctx.fillStyle="#101711";ctx.fillRect(0,0,w,h);return;}
    const scale=Math.max(w/img.width,h/img.height),sw=w/scale,sh=h/scale,sx=(img.width-sw)/2,sy=(img.height-sh)/2;
    ctx.drawImage(img,sx,sy,sw,sh,0,0,w,h);
  }
  async function exportVideo() {
    const plan=typeof latestPlan!=="undefined"?latestPlan:window.latestPlan;
    if(!plan?.scenes?.length){status("Gere um plano antes de exportar.");return;}
    if(!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream){status("Este navegador não oferece gravação de vídeo compatível.");return;}
    const button=byId("exportWebm");button.disabled=true;
    try {
      const vertical=byId("mediaAspect")?.value==="vertical";
      const width=vertical?720:1280,height=vertical?1280:720;
      const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext("2d");
      const images=await Promise.all(selectedImages.map(item=>item?loadImage(item.url):Promise.resolve(null)));
      const mime=["video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm"].find(type=>MediaRecorder.isTypeSupported(type));
      if(!mime) throw new Error("O navegador não oferece um formato WebM compatível.");
      const stream=canvas.captureStream(24),chunks=[];
      const recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:2500000});
      const finished=new Promise((resolve,reject)=>{recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};recorder.onerror=()=>reject(new Error("Falha ao gravar o vídeo."));recorder.onstop=()=>resolve(new Blob(chunks,{type:mime}));});
      recorder.start(500);
      const durations=plan.scenes.map(scene=>Math.max(3,Math.min(15,(Number(scene.end_seconds)||5)-(Number(scene.start_seconds)||0))));
      const total=durations.reduce((a,b)=>a+b,0);
      let elapsed=0;
      for(let i=0;i<plan.scenes.length;i++){
        const scene=plan.scenes[i],duration=durations[i],started=performance.now();
        while(performance.now()-started<duration*1000){
          drawCover(ctx,images[i],width,height);
          const fade=Math.min(1,(performance.now()-started)/350);
          ctx.fillStyle="rgba(0,0,0,"+(0.48*fade)+")";ctx.fillRect(0,height*0.68,width,height*0.32);
          ctx.fillStyle="#ffffff";ctx.textAlign="center";ctx.textBaseline="middle";
          const title=esc(scene.on_screen_text||plan.title);
          const maxWidth=width*0.84;let font=vertical?42:48;ctx.font="700 "+font+"px Arial";
          while(ctx.measureText(title).width>maxWidth&&font>22){font-=2;ctx.font="700 "+font+"px Arial";}
          ctx.fillText(title,width/2,height*0.79,maxWidth);
          ctx.font=(vertical?22:25)+"px Arial";ctx.fillStyle="#d9f4ad";
          ctx.fillText("LABS AI",width/2,height*0.91);
          await wait(40);
        }
        elapsed+=duration;status("Montando cena "+(i+1)+" de "+plan.scenes.length+"…");
      }
      recorder.stop();
      const blob=await finished;stream.getTracks().forEach(track=>track.stop());
      const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="labs-ai-previa-"+(vertical?"vertical":"horizontal")+".webm";a.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      status("Prévia WebM exportada. Duração aproximada: "+Math.round(total)+" segundos. Sem narração ou música incorporadas.");
    } catch(error){status(error.message||"Não foi possível exportar neste navegador.");}
    finally{button.disabled=false;}
  }
  document.addEventListener("DOMContentLoaded",()=>{
    byId("findImages")?.addEventListener("click",findImages);
    byId("speakNarration")?.addEventListener("click",speak);
    byId("stopNarration")?.addEventListener("click",()=>{speechSynthesis?.cancel();status("Leitura interrompida.");});
    byId("exportWebm")?.addEventListener("click",exportVideo);
    byId("generate")?.addEventListener("click",()=>setTimeout(()=>{
      const plan=typeof latestPlan!=="undefined"?latestPlan:window.latestPlan;
      if(plan?.scenes?.length)renderMediaCards(plan);
    },500));
  });
  const watch=()=>{const plan=typeof latestPlan!=="undefined"?latestPlan:window.latestPlan;if(plan?.scenes?.length&&byId("mediaStudio").classList.contains("hidden"))renderMediaCards(plan);};
  setInterval(watch,800);
})();