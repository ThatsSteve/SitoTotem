# Totem configurator

Il configuratore Model Year 2027 di Totem Automobili: GT Super e GT Electric, con prezzi, rendering dell'auto, abitacolo parte per parte, PDF della configurazione e codici per ritrovarla.

Questa repository è la versione pubblicabile. Contiene solo ciò che va online. Le fonti (foto originali, maschere, strumenti di costruzione) restano nella cartella di lavoro `Totem/configuratore`, da cui questa repository si rigenera.

## Cosa contiene

| Percorso | Contenuto |
|---|---|
| `index.html`, `assets/`, `data/` | Le pagine, le immagini, il catalogo |
| `server/server.mjs` | Il server: pagine e API dei codici di configurazione, senza dipendenze esterne |
| `server/keygen.mjs` | Genera la chiave di cifratura del database |
| `server/export.mjs` | Esporta in CSV le configurazioni salvate |
| `Dockerfile`, `.env.example` | Avvio sull'hosting |
| `DEPLOY.md` | Guida completa alla messa online, sicurezza e backup |

## Provarlo in locale

Serve Node 22.13 o successivo (consigliato Node 24).

```powershell
npm start
```

Si apre su `http://localhost:8080`. Senza `TOTEM_DB_KEY` il server crea una chiave di prova in `storage/`, che resta fuori dalla repository.

## Metterlo online

Vedi `DEPLOY.md`. In breve:

1. Genera la chiave con `node server/keygen.mjs`.
2. Impostala come segreto `TOTEM_DB_KEY` sull'hosting, e conservane una copia separata.
3. Avvia il `Dockerfile` con un disco persistente montato su `/data` e `TRUST_PROXY=1`.

## Aggiornarlo

Non si modifica qui. Si lavora in `Totem/configuratore`, poi si rigenera questa cartella:

```powershell
node Totem/configuratore/_tools/make-dist.mjs
```

Lo script sostituisce tutto tranne la cartella `.git`. Dopo, da qui: `git add -A`, `git commit`, `git push`.

## Diritti

Tutti i diritti riservati. Testi, fotografie, rendering e marchi appartengono a Totem Automobili. Il codice non è distribuito con licenza aperta.

*Totem Automobili Srl is not sponsored, associated, approved, endorsed nor, in any way, affiliated with Alfa Romeo & Stellantis SPA.*
