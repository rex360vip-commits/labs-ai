(() => {
  const byId = id => document.getElementById(id);
  let selectedImages = [];
  const status = message => { const el=byId("mediaStatus"); if(el) el.textContent=message; };
  const esc = value => String(value || "");
  const stopWords = new Set(["cinematic","wide","shot","style","documentary","photorealistic","scientific","visualization","central","composition","versatile","cropping","image","without","text","high","quality","dramatic","lighting","realistic","detailed","scene","visual","the","and","with","from","into","that","this","for","over","under","bright","glowing","massive","beautiful","estilo","cinematografico","documentario","mostrando","representando","destacando","formato","panoramico","enquadramento","central","lento","lenta","imagem","cena","uma","um","uns","umas","sob","sobre","com","para","por","que","dos","das","nos","nas","sem","mais","como","seu","sua","seus","suas","entre","atraves","antiga","antigo","luz","rede","invisivel","pessoa","silhueta","contemplando","imensidao","horizonte","espacial"]);
  const conceptMap = [
    {specific:true,pattern:/pegada.*lunar|lunar.*pegada|pegada(s)?.*lua|lunar footprint|moon footprint|footprint.*moon/i,query:"Apollo astronaut bootprint lunar soil NASA",aliases:["lunar footprint","bootprint","footprint on the moon","apollo bootprint","moon surface"]},
    {specific:true,pattern:/venus|vênus/i,query:"planet Venus NASA clouds",aliases:["venus","planet venus","venus clouds"]},
    {specific:true,pattern:/supernova(s)?|explosao estelar|stellar explosion/i,query:"supernova remnant NASA stellar explosion",aliases:["supernova","supernova remnant","stellar explosion"]},
    {specific:true,pattern:/sol massivo|sol iluminando|o sol|sun|solar illumination/i,query:"Sun NASA solar disk",aliases:["sun","solar disk","solar prominence","solar photosphere"]},
    {specific:true,pattern:/florestas?.*galaxia|floresta.*galaxia|forest.*galaxy/i,query:"forest galaxy comparison space",aliases:["forest","rainforest","galaxy","spiral galaxy"]},
    {pattern:/galaxias espirais|galaxia espiral|spiral galax/i,query:"spiral galaxy NASA astronomy",aliases:["spiral galaxy","spiral","galaxy","andromeda","whirlpool galaxy"]},
    {pattern:/transicao entre planetas|planetas distantes|planetas|planet/i,query:"planet solar system NASA space",aliases:["planet","mars","jupiter","saturn","solar system","exoplanet"]},
    {pattern:/ondas sonoras|onda sonora|sonora|acustic|sound wave|sonification/i,query:"sound waves space sonification waveform astronomy",aliases:["sound wave","sound","sonification","waveform","frequency","acoustic","pressure wave"]},
    {pattern:/nebulosa|nascimento.*estelar|colapso estelar|stellar nursery|star formation/i,query:"nebula star formation stellar nursery NASA",aliases:["nebula","star formation","stellar nursery","supernova","protostar","stellar"]},
    {pattern:/superficie marciana|marciana|marte|vulcao gigante|olympus mons/i,query:"Mars Olympus Mons volcano NASA",aliases:["mars","olympus mons","martian","volcano","mars surface"]},
    {pattern:/aglomerado de galaxias|aglomerados de galaxias|luz ancestral|galaxy cluster|lente gravitacional/i,query:"galaxy cluster deep field gravitational lensing NASA",aliases:["galaxy cluster","cluster of galaxies","deep field","gravitational lens","galaxies","cosmic"]},
    {pattern:/observatorio|astronom|telescopio|ceu estrelado/i,query:"astronomical observatory telescope stars",aliases:["observatory","telescope","astronomy","star field"]},
    {pattern:/materia escura|dark matter/i,query:"dark matter cosmic web scientific visualization",aliases:["dark matter","cosmic web","matter simulation"]},
    {pattern:/buraco negro|black hole/i,query:"black hole space astronomy",aliases:["black hole","event horizon","accretion disk"]},
    {pattern:/campo estelar|campo de estrelas|nebulosas coloridas|estrelas e nebulosas|star field|deep field/i,query:"NASA deep space star field colorful nebula",aliases:["star field","nebula","deep space","emission nebula","orion nebula"]},
    {pattern:/floresta|mata densa|vegetacao|forest|jungle/i,query:"aerial view dense green tropical forest",aliases:["forest","rainforest","tropical forest","jungle","woodland"]},
    {pattern:/astronauta|astronaut|flutuando no vacuo|traje espacial/i,query:"NASA astronaut spacewalk Earth",aliases:["astronaut","spacewalk","extravehicular activity","space suit"]},
    {pattern:/galaxias se afastando|expansao do universo|universo em expansao|expanding universe/i,query:"expanding universe galaxies cosmology visualization",aliases:["expanding universe","universe expansion","redshift","galaxy"]},
    {pattern:/silhueta|pessoa contemplando|horizonte espacial/i,query:"person silhouette looking at stars night sky",aliases:["silhouette","person","night sky","stars"]}
  ];
  function conceptsFor(sceneText) {
    let matched=conceptMap.filter(item=>item.pattern.test(sceneText));
    if(/\bsem\s+(ondas sonoras|ondas de som|sound waves)\b/.test(sceneText)) {
      matched=matched.filter(item=>!/ondas sonoras|onda sonora|sound wave|sonification/i.test(item.pattern.source));
    }
    const specific=matched.filter(item=>item.specific);
    return specific.length?specific:matched;
  }
  function normalize(value) {
    return String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  }
  function searchTerms(scene) {
    const raw=[scene.image_prompt,scene.visual].filter(Boolean).join(" ");
    const normalized=normalize(raw);
    const matched=conceptsFor(normalized);
    const mapped=matched.flatMap(item=>[
      item.query,
      ...item.aliases.filter(alias=>alias.length>8).slice(0,2)
    ]);
    const tokens=normalized.replace(/[^a-z0-9 ]/g," ").split(/\s+/)
      .filter(word=>word.length>4&&!stopWords.has(word));
    const unique=[...new Set(tokens)];
    const fallback=[];
    if(!matched.length&&unique.length>=2) fallback.push(unique.slice(0,5).join(" "));
    return [...new Set([...mapped,...fallback])].slice(0,8);
  }
  function relevanceScore(page,info,scene) {
    const meta=info.extmetadata||{};
    const plain=key=>String(meta[key]?.value||"").replace(/<[^>]*>/g," ").replace(/&amp;/g,"&").toLowerCase();
    const title=normalize(page.title);
    const objectName=normalize(plain("ObjectName"));
    const description=normalize(plain("ImageDescription"));
    const sceneText=normalize([scene.image_prompt,scene.visual].filter(Boolean).join(" "));
    const matched=conceptsFor(sceneText);
    let score=0;
    if(matched.length){
      for(const item of matched){
        for(const alias of item.aliases){
          const a=normalize(alias);
          if(a.length<4) continue;
          if(title.includes(a)) score+=6;
          if(objectName.includes(a)) score+=5;
          if(description.includes(a)) score+=2;
        }
      }
    }else{
      const terms=sceneText.replace(/[^a-z0-9 ]/g," ").split(/\s+/).filter(w=>w.length>5&&!stopWords.has(w));
      for(const term of new Set(terms)){
        if(title.includes(term)) score+=4;
        if(objectName.includes(term)) score+=3;
        if(description.includes(term)) score+=1;
      }
    }
    return score;
  }
  async function commonsSearch(query, scene, used) {
    const params=new URLSearchParams({
      action:"query",list:"search",srsearch:"filetype:bitmap "+query,
      srnamespace:"6",srlimit:"20",format:"json",origin:"*"
    });
    const response=await fetch("https://commons.wikimedia.org/w/api.php?"+params.toString(),{signal:AbortSignal.timeout(12000)});
    if(!response.ok) throw new Error("A busca de imagens não respondeu ("+response.status+").");
    const data=await response.json();
    const pages=data.query?.search||[];
    if(!pages.length) return null;
    const titles=pages.map(page=>page.title).join("|");
    const detailParams=new URLSearchParams({action:"query",titles,prop:"imageinfo",iiprop:"url|extmetadata",iiurlwidth:"1280",format:"json",origin:"*"});
    const detailResponse=await fetch("https://commons.wikimedia.org/w/api.php?"+detailParams.toString(),{signal:AbortSignal.timeout(12000)});
    if(!detailResponse.ok) throw new Error("Não foi possível carregar os detalhes das imagens.");
    const detail=await detailResponse.json();
    const candidates=Object.values(detail.query?.pages||{}).map(page=>{
      const info=page.imageinfo?.[0];if(!info)return null;
      const meta=info.extmetadata||{};
      const plain=key=>String(meta[key]?.value||"").replace(/<[^>]*>/g," ").replace(/&amp;/g,"&").trim();
      const url=info.thumburl||info.url;
      if(!url||!info.descriptionurl)return null;
      return {title:page.title,url,source:info.descriptionurl,license:plain("LicenseShortName")||"Consulte a página da imagem",artist:plain("Artist")||"Autor não informado",credit:plain("Credit"),score:relevanceScore(page,info,scene)};
    }).filter(item=>item&&!used.has(item.url)).sort((a,b)=>b.score-a.score);
    return candidates[0]||null;
  }
  async function findForScene(scene,used) {
    const queries=searchTerms(scene);
    for(const query of queries){
      try{
        const item=await commonsSearch(query,scene,used);
        const specific=conceptsFor(normalize([scene.image_prompt,scene.visual].filter(Boolean).join(" "))).some(concept=>concept.specific);
        if(item&&item.score>=(specific?5:3)){used.add(item.url);return item;}
      }catch(error){console.warn("Wikimedia search attempt failed",query,error);}
    }
    return null;
  }
  function renderMediaCards(plan) {
    const root=byId("mediaScenes"); root.replaceChildren();
    selectedImages=(plan.scenes||[]).map(()=>null);
    (plan.scenes||[]).forEach((scene,index)=>{
      const row=document.createElement("article");row.className="media-scene";
      const placeholder=document.createElement("div");placeholder.className="media-empty";placeholder.textContent="Aguardando busca";
      const info=document.createElement("div");
      const heading=document.createElement("p");heading.textContent="Cena "+(index+1)+" · "+esc(scene.timecode);
      const desc=document.createElement("p");desc.textContent=esc(scene.visual);
      const license=document.createElement("p");license.className="media-credit";license.textContent="Toque em Buscar imagens gratuitas.";
      info.append(heading,desc,license);row.append(placeholder,info);root.append(row);
    });
    byId("mediaStudio").classList.remove("hidden");
    byId("exportWebm").disabled=true;
    status("Pronto para buscar imagens para "+plan.scenes.length+" cenas.");
  }
  async function findImages() {
    const plan=typeof latestPlan!=="undefined"?latestPlan:window.latestPlan;
    if(!plan?.scenes?.length){status("Gere primeiro um plano de vídeo.");return;}
    const button=byId("findImages");button.disabled=true;button.textContent="Buscando imagens…";
    selectedImages=plan.scenes.map(()=>null);
    const used=new Set();let found=0,failed=0;
    const rows=[...byId("mediaScenes").children];
    status("Iniciando busca no Wikimedia Commons…");
    try{
      for(let i=0;i<plan.scenes.length;i++){
        status("Buscando imagem gratuita "+(i+1)+" de "+plan.scenes.length+"…");
        const item=await findForScene(plan.scenes[i],used);
        if(item){
          const loaded=await loadImage(item.url);
          if(!loaded){
            failed++;
            const credit=rows[i]?.querySelector(".media-credit");
            if(credit)credit.textContent="A imagem encontrada não carregou. Tente buscar novamente.";
            continue;
          }
          selectedImages[i]=item;found++;
          const row=rows[i];
          const img=document.createElement("img");img.src=item.url;img.alt=item.title;img.crossOrigin="anonymous";
          row.replaceChild(img,row.firstChild);
          const credit=row.querySelector(".media-credit");
          credit.textContent=item.license+" · "+item.artist;
          const link=document.createElement("a");link.href=item.source;link.target="_blank";link.rel="noopener noreferrer";link.textContent="Ver origem e licença";
          row.children[1].append(link);
          img.addEventListener("error",()=>{img.replaceWith(Object.assign(document.createElement("div"),{className:"media-empty",textContent:"Imagem indisponível"}));selectedImages[i]=null;byId("exportWebm").disabled=true;status("Uma imagem deixou de carregar. Busque novamente antes de exportar.");});
        }else{
          failed++;
          const credit=rows[i]?.querySelector(".media-credit");
          if(credit)credit.textContent="Nenhuma imagem encontrada. Tente outro tema ou confira a conexão.";
        }
      }
      const allFound=selectedImages.length===plan.scenes.length&&selectedImages.every(Boolean);
      byId("exportWebm").disabled=!allFound;
      status(found+" de "+plan.scenes.length+" imagens carregadas. "+(failed?failed+" cenas precisam de outra imagem. ":"")+(allFound?"Confira a licença e a origem antes de publicar.":"A exportação está bloqueada até todas as cenas terem imagens carregadas."));
      if(found===0) status("Não encontramos imagens. A busca foi concluída, mas o Commons não retornou resultados para os termos usados. Tente novamente mais tarde.");
    }catch(error){
      status("A busca foi interrompida: "+(error.message||"erro de conexão")+". Confira a internet e tente novamente.");
    }finally{
      button.disabled=false;button.textContent="Buscar imagens gratuitas";
    }
  }
  function speak() {
    const plan=typeof latestPlan!=="undefined"?latestPlan:window.latestPlan;
    if(!plan?.narration||!("speechSynthesis" in window)){status("A leitura de voz não está disponível neste navegador.");return;}
    speechSynthesis.cancel();
    const utterance=new SpeechSynthesisUtterance(plan.narration);
    utterance.lang="pt-BR";utterance.rate=0.96;
    utterance.onstart=()=>status("Lendo a narração em voz alta. Este áudio é apenas uma prévia e não entra no vídeo exportado.");
    utterance.onend=()=>status("Prévia da narração concluída.");
    utterance.onerror=()=>status("O navegador não conseguiu reproduzir a narração.");
    speechSynthesis.speak(utterance);
  }
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  function loadImage(url) {
    return new Promise(resolve=>{const img=new Image();let settled=false;const finish=value=>{if(settled)return;settled=true;clearTimeout(timer);resolve(value);};const timer=setTimeout(()=>finish(null),10000);img.crossOrigin="anonymous";img.onload=()=>finish(img);img.onerror=()=>finish(null);img.src=url;});
  }
  function drawCover(ctx,img,w,h) {
    if(!img){ctx.fillStyle="#101711";ctx.fillRect(0,0,w,h);return;}
    const scale=Math.max(w/img.width,h/img.height),sw=w/scale,sh=h/scale,sx=(img.width-sw)/2,sy=(img.height-sh)/2;
    ctx.drawImage(img,sx,sy,sw,sh,0,0,w,h);
  }
  function secondsFromTimecode(value) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    const match = String(value || "").match(/(\\d{1,2}):(\\d{2})(?::(\\d{2}))?/);
    if (!match) return null;
    return match[3] ? Number(match[1])*3600 + Number(match[2])*60 + Number(match[3]) : Number(match[1])*60 + Number(match[2]);
  }
  function sceneDurations(scenes) {
    const parsed = scenes.map(scene => {
      const start = Number.isFinite(Number(scene.start_seconds)) && scene.start_seconds !== "" ? Number(scene.start_seconds) : null;
      const end = Number.isFinite(Number(scene.end_seconds)) && scene.end_seconds !== "" ? Number(scene.end_seconds) : null;
      if (start !== null && end !== null && end > start) return end - start;
      const range = String(scene.timecode || "").match(/(\\d{1,2}:\\d{2}(?::\\d{2})?)\\s*[-–—]\\s*(\\d{1,2}:\\d{2}(?::\\d{2})?)/);
      if (range) {
        const a = secondsFromTimecode(range[1]), b = secondsFromTimecode(range[2]);
        if (a !== null && b !== null && b > a) return b-a;
      }
      return null;
    });
    if (parsed.every(value => value !== null)) return parsed;
    const requested = Number(byId("duration")?.value || 60);
    const total = Number.isFinite(requested) && requested > 0 ? requested : 60;
    const each = total / scenes.length;
    return scenes.map((_, index) => parsed[index] ?? each);
  }
  async function exportVideo() {
    const plan=typeof latestPlan!=="undefined"?latestPlan:window.latestPlan;
    if(!plan?.scenes?.length){status("Gere um plano antes de exportar.");return;}
    if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream){status("Este navegador não oferece gravação de vídeo compatível.");return;}
    const button=byId("exportWebm");button.disabled=true;
    let stream=null;
    try{
      const vertical=byId("mediaAspect")?.value==="vertical",width=vertical?720:1280,height=vertical?1280:720;
      const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext("2d");
      const images=await Promise.all(selectedImages.map(item=>item?loadImage(item.url):Promise.resolve(null)));
      if(images.some(image=>!image))throw new Error("Há cenas sem imagem carregada. Busque imagens válidas para todas as cenas antes de exportar.");
      const durations=sceneDurations(plan.scenes);
      const totalDuration=durations.reduce((sum,value)=>sum+value,0);
      const mime=["video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm"].find(type=>MediaRecorder.isTypeSupported(type));
      if(!mime)throw new Error("O navegador não oferece um formato WebM compatível.");
      stream=canvas.captureStream(24);
      const chunks=[],recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:2500000});
      const finished=new Promise((resolve,reject)=>{
        recorder.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data);};
        recorder.onerror=()=>reject(new Error("Falha ao gravar o vídeo."));
        recorder.onstop=()=>resolve(new Blob(chunks,{type:mime}));
      });
      const drawFrame=(scene,image,elapsed,duration)=>{
        ctx.clearRect(0,0,width,height);
        if(image){
          const zoom=1+Math.min(0.055,(elapsed/duration)*0.055);
          const scale=Math.max(width/image.width,height/image.height)*zoom;
          const sw=width/scale,sh=height/scale;
          const drift=Math.min(1,elapsed/duration);
          const sx=Math.max(0,Math.min(image.width-sw,(image.width-sw)*0.45*drift));
          const sy=Math.max(0,Math.min(image.height-sh,(image.height-sh)*0.35*drift));
          ctx.drawImage(image,sx,sy,sw,sh,0,0,width,height);
        }else{
          const gradient=ctx.createLinearGradient(0,0,width,height);
          gradient.addColorStop(0,"#172b36");gradient.addColorStop(1,"#080d18");
          ctx.fillStyle=gradient;ctx.fillRect(0,0,width,height);
          ctx.fillStyle="#ffffff";ctx.textAlign="center";ctx.textBaseline="middle";
          ctx.font="600 "+(vertical?30:36)+"px Arial";
          ctx.fillText("Imagem indisponível",width/2,height*0.48,width*0.82);
        }
        const fade=Math.min(1,elapsed/0.45);
        ctx.fillStyle="rgba(0,0,0,"+(0.52*fade)+")";ctx.fillRect(0,height*0.68,width,height*0.32);
        ctx.fillStyle="#ffffff";ctx.textAlign="center";ctx.textBaseline="middle";
        const title=esc(scene.on_screen_text||plan.title||"");
        let font=vertical?42:48;ctx.font="700 "+font+"px Arial";
        while(ctx.measureText(title).width>width*0.84&&font>22){font-=2;ctx.font="700 "+font+"px Arial";}
        ctx.fillText(title,width/2,height*0.79,width*0.84);
        ctx.font=(vertical?22:25)+"px Arial";ctx.fillStyle="#d9f4ad";
        ctx.fillText("LABS AI",width/2,height*0.91);
      };
      drawFrame(plan.scenes[0],images[0],0,durations[0]);
      recorder.start();
      for(let i=0;i<plan.scenes.length;i++){
        const scene=plan.scenes[i],duration=durations[i],started=performance.now();
        await new Promise(resolve=>{
          const tick=now=>{
            const elapsed=Math.min(duration,(now-started)/1000);
            drawFrame(scene,images[i],elapsed,duration);
            if(elapsed>=duration) resolve();
            else requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
        status("Montando cena "+(i+1)+" de "+plan.scenes.length+" · "+Math.round(((durations.slice(0,i+1).reduce((a,b)=>a+b,0))/totalDuration)*100)+"%…");
      }
      recorder.stop();
      const blob=await finished;
      stream.getTracks().forEach(track=>track.stop());stream=null;
      if(!blob||blob.size<1000)throw new Error("O arquivo de vídeo ficou vazio. Tente exportar novamente.");
      const url=URL.createObjectURL(blob),a=document.createElement("a");
      a.href=url;a.download="labs-ai-previa-"+(vertical?"vertical":"horizontal")+".webm";
      document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      status("Prévia WebM exportada com "+Math.round(totalDuration)+" segundos e "+plan.scenes.length+" cenas. A narração ainda não está incorporada.");
    }catch(error){
      status(error.message||"Não foi possível exportar neste navegador.");
    }finally{
      if(stream)stream.getTracks().forEach(track=>track.stop());
      button.disabled=false;
    }
  }
  document.addEventListener("DOMContentLoaded",()=>{
    byId("findImages")?.addEventListener("click",findImages);
    byId("speakNarration")?.addEventListener("click",speak);
    byId("stopNarration")?.addEventListener("click",()=>{if("speechSynthesis" in window)speechSynthesis.cancel();status("Leitura interrompida.");});
    byId("exportWebm")?.addEventListener("click",exportVideo);
    byId("generate")?.addEventListener("click",()=>setTimeout(()=>{const plan=typeof latestPlan!=="undefined"?latestPlan:window.latestPlan;if(plan?.scenes?.length)renderMediaCards(plan);},500));
  });
  const watch=()=>{const plan=typeof latestPlan!=="undefined"?latestPlan:window.latestPlan;if(plan?.scenes?.length&&byId("mediaStudio").classList.contains("hidden"))renderMediaCards(plan);};
  setInterval(watch,800);
})();