const $ = id => document.getElementById(id);
let latest = "";
function makeContent(){
 const topic = $("topic").value.trim();
 if(!topic){$("topic").focus();toast("Escreva o tema do seu vídeo primeiro.");return;}
 const format=$("format").value, platform=$("platform").value, duration=+$("duration").value, tone=$("tone").value;
 const intro = {
  "Curiosidades":`Você sabia que ${topic.toLowerCase()}? Hoje você vai descobrir algo que pode mudar a forma como enxerga esse assunto.`,
  "História":`Imagine descobrir a história por trás de ${topic.toLowerCase()}. Parece inacreditável, mas cada detalhe tem algo para revelar.`,
  "Motivacional":`Se você precisava de um motivo para não desistir, este vídeo é para você. Vamos falar sobre ${topic.toLowerCase()}.`,
  "Mistério":`Existe algo intrigante sobre ${topic.toLowerCase()}… e o detalhe mais surpreendente pode estar bem diante dos seus olhos.`,
  "Top 10":`Prepare-se: aqui vão os destaques sobre ${topic.toLowerCase()}. E fique até o final, porque o último merece atenção.`,
  "Tutorial":`Quer entender ${topic.toLowerCase()} sem complicação? Então acompanhe este passo a passo.`,
  "Quiz":`Teste seus conhecimentos! O tema de hoje é ${topic.toLowerCase()}. Será que você consegue acertar?`
 }[format];
 const seconds=duration, words=Math.round(seconds*2.25);
 const script=`[GANCHO — 0 a 5s]\n${intro}\n\n[DESENVOLVIMENTO — 5 a ${Math.round(seconds*.72)}s]\nPrimeiro, apresente o contexto de ${topic}. Explique o ponto principal com uma informação clara e fácil de visualizar.\n\nEm seguida, traga um segundo detalhe ou exemplo que aumente a curiosidade. Use frases curtas, imagens que reforcem a ideia e mantenha o ritmo.\n\n[FINAL — últimos segundos]\nAgora que você conhece melhor esse assunto, conta nos comentários: qual parte mais chamou sua atenção? Siga para ver mais conteúdos como este.\n\nDIREÇÃO: tom ${tone.toLowerCase()}, linguagem simples e ritmo dinâmico. Duração-alvo: ${seconds}s em ${platform}.`;
 const scenes=`CENA 1 — ABERTURA (0–5s)\nImagem: visual forte relacionado a “${topic}”.\nTexto na tela: “Você sabia disso?”\nNarração: ${intro}\n\nCENA 2 — CONTEXTO (5–${Math.round(seconds*.35)}s)\nImagem: plano geral, foto ou vídeo que apresente o tema.\nTexto na tela: “Entenda o assunto”\nNarração: apresente o contexto em uma frase.\n\nCENA 3 — DESCOBERTA (${Math.round(seconds*.35)}–${Math.round(seconds*.75)}s)\nImagem: detalhe, comparação ou exemplo visual.\nTexto na tela: destaque a informação mais interessante.\nNarração: explique o ponto principal e acrescente um exemplo.\n\nCENA 4 — ENCERRAMENTO (${Math.round(seconds*.75)}–${seconds}s)\nImagem: resumo visual e chamada para ação.\nTexto na tela: “Comente e siga para mais”.\nNarração: faça uma pergunta ao público e convide a acompanhar o perfil.`;
 const caption=`${topic}\n\nUm conteúdo rápido, direto e feito para despertar sua curiosidade. Assista até o final e compartilhe com alguém que também vai gostar!\n\n#${format.replace(/\s/g,"")} #${platform.replace(/\s/g,"")} #VideosCurtos #Conteudo #LABSAI`;
 $("script").textContent=script;$("scenes").textContent=scenes;$("caption").textContent=caption;
 latest=`LABS AI — ${topic}\nFormato: ${format} | Plataforma: ${platform} | Duração: ${seconds}s\n\nROTEIRO\n${script}\n\nCENAS / STORYBOARD\n${scenes}\n\nLEGENDA E HASHTAGS\n${caption}`;
 $("output").classList.remove("hidden");$("output").scrollIntoView({behavior:"smooth",block:"start"});
}
function toast(msg){$("toast").textContent=msg;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),1900)}
$("create").addEventListener("click",makeContent);
document.querySelectorAll("[data-copy]").forEach(btn=>btn.addEventListener("click",async()=>{const value=$(btn.dataset.copy).textContent;try{await navigator.clipboard.writeText(value);toast("Copiado!");}catch(e){toast("Selecione e copie o texto.");}}));
$("download").addEventListener("click",()=>{const blob=new Blob([latest],{type:"text/plain;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="labs-ai-roteiro.txt";a.click();URL.revokeObjectURL(url);});
