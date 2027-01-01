// TUDO O QUE MUDA NO SITE FICA AQUI. Enquanto um campo estiver vazio, o site mostra "em breve" sozinho.
window.CHOCCOFUN={
  windows:{
    link:'',      // endereco do instalador (.exe)
    arquivo:'',   // nome do arquivo, ex.: 'ChoccoFun-Instalador-0.12.0.exe'
    tamanho:'',   // ex.: '182 MB'
    versao:'',    // ex.: '0.12.0'
    sha256:''     // opcional: codigo para conferir o arquivo
  },
  android:{
    link:''       // pagina do jogo na Google Play
  },
  pix:{
    codigo:'',    // jeito 1: o "copia e cola" pronto do banco, sem valor fixo. Se tiver, vale ele
    chave:'',     // jeito 2: a chave; o site monta o codigo com nome e cidade
    nome:'',      // ate 25 letras
    cidade:'',    // ate 15 letras
    valores:[5,10,20,50]
  },
  ideias:{
    email:''      // se vazio, o botao de e-mail nao aparece
  }
};
