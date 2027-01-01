// Abertura: fundo preto com o nome do jogo enquanto as primeiras pecas sao lidas do disco.
(async()=>{
  const l=document.getElementById('l'),g=document.getElementById('logo'),espera=t=>new Promise(r=>setTimeout(r,t));
  await Promise.race([g.decode().catch(()=>{}),espera(1500)]); requestAnimationFrame(()=>l.classList.add('on'));
  const le=u=>fetch(u).then(r=>r.arrayBuffer()).catch(()=>{});
  await Promise.all([espera(1900),Promise.race([espera(5000),Promise.all(['../index.html','../js/menu.js','../css/menu.css','../assets/menu/titulo.jpg','../assets/menu/corpo.webp','../assets/cenas/abertura.mp4'].map(le))])]);
  const v=await window.pc.video(); if(v&&!/^enabled/.test(v)) window.pc.semVideo();
  l.classList.add('off'); await espera(460); location.replace('../index.html'+location.search);
})();
