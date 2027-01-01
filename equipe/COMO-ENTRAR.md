# Como um jogo entra no site da Team Ross

A entrada (`/`) mostra as capas. Cada jogo cuida da própria tela, em `/nome-do-jogo/`, num projeto separado. Ninguém mexe no do outro.

| Jogo | Endereço | Projeto na Cloudflare | Quem cuida |
|---|---|---|---|
| Entrada e ChoccoFun | `/` e `/choccofun/` | `teamross` | este repositório |
| Ouro Truck | `/ouro-truck/` | `teamross-ouro-truck` | equipe do Ouro Truck |

## Para quem vai fazer a tela do Ouro Truck

1. Peça acesso ao dono da conta. Ele convida o seu e-mail em **Manage account > Members** na Cloudflare, ou cria um token só com permissão de Workers. Nunca mande senha nem token por mensagem, nem ponha no código.
2. Faça o site numa pasta `site/` com um `index.html`. Use só endereços relativos (`img/capa.webp`, não `/img/capa.webp`).
3. Ao lado dela, crie `wrangler.jsonc` (precisa do wrangler 4.148 ou mais novo):

```jsonc
{
  "name": "teamross-ouro-truck",
  "compatibility_date": "2026-12-01",
  "assets": { "directory": "site", "base_path": "/ouro-truck", "not_found_handling": "404-page" }
  // quando houver domínio: "routes": [{ "pattern": "DOMINIO/ouro-truck*", "zone_name": "DOMINIO" }]
}
```

4. Rode `npx wrangler deploy`. Nenhum arquivo pode passar de 25 MB.
5. Avise quando estiver no ar. Aqui, em `jogos.json`, o campo `pasta` do Ouro Truck recebe o endereço e a capa vira botão.

Sem domínio próprio, cada projeto fica num endereço `workers.dev` diferente, e o botão aponta para ele. Com domínio, tudo fica junto: `dominio/ouro-truck/`.

## Para este repositório

`node equipe/publica.cjs` monta `equipe/publicar` (com `--sem-pix`, sem o Pix). Depois, dentro de `equipe/`, `npx wrangler deploy`.
