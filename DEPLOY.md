# Mettere online il configuratore

Il configuratore va online come repository a sé, senza il resto della cartella Totem.
Contiene le pagine e un piccolo server che conserva le configurazioni sotto un codice.

## Cosa va online

| Va online | Resta fuori |
|---|---|
| `index.html`, `assets/`, `data/` (le pagine, circa 117 MB di immagini) | `_reference/` (copia del vecchio configuratore, 338 MB) |
| `server/` (server, generatore di chiave, esportazione) | `_tools/`, `_maschere/`, `_loghi/`, il PSD |
| `package.json`, `Dockerfile`, `.dockerignore`, `.env.example`, questo file | `storage/` (il database locale di prova), `.env` |

## 1. Preparare la repository da pubblicare

```powershell
node configuratore/_tools/make-dist.mjs
```

Lo script crea la cartella `totem-configurator` accanto alla cartella `Totem` (sul Desktop: `Desktop/totem-configurator`), che contiene solo ciò che va online, con il suo `README.md`. Un altro percorso si passa come primo argomento.
È una cartella indipendente da `Totem`: diventa la repository del configuratore e lo script conserva la sua cartella `.git`. Le foto non più usate dal catalogo restano fuori.

La cartella è già inizializzata come repository Git, con un primo commit locale (nessun push).

La prima volta:

```powershell
cd ../totem-configurator
git remote add origin https://github.com/<account>/totem-configurator.git
git push -u origin main
```

Agli aggiornamenti successivi si rilancia `make-dist.mjs`, poi da `totem-configurator/` si fanno `git add -A`, `git commit` e `git push`.

La repository su GitHub conviene **privata** finché il configuratore non è pubblico: contiene prezzi e fotografie.

Sconsigliato: `git subtree split` sulla cartella `configuratore`.
Porterebbe nella nuova repository anche la storia di `_reference/`.

## 2. Scegliere l'hosting

Il server richiede Node 22.13 o successivo (consigliato Node 24) e un **disco persistente** per il database.
Non usa pacchetti esterni.

- **Consigliato:** un servizio che esegue il `Dockerfile` con un volume montato su `/data`. Sono adatti Fly.io, Railway, Render con disco, oppure un VPS europeo (Hetzner, Infomaniak) con Docker e Caddy per l'HTTPS. Per il GDPR conviene una regione UE.
- **Solo hosting statico** (Netlify, Cloudflare Pages, GitHub Pages): si pubblicano `index.html`, `assets/` e `data/`.
  - Il configuratore funziona: link lunghi, bozza nel browser e PDF.
  - Mancano i codici e il salvataggio, perché sono servizi senza disco persistente.

## 3. La chiave di cifratura

Le configurazioni sono cifrate nel database con AES-256-GCM. La chiave non sta mai nel database né nella repository.

1. Genera la chiave:

   ```powershell
   node server/keygen.mjs
   ```

2. Inseriscila come segreto dell'hosting, nella variabile `TOTEM_DB_KEY`. Con Fly.io, ad esempio:

   ```powershell
   fly secrets set TOTEM_DB_KEY=...
   ```

3. Conservane una copia in un luogo sicuro, separato dai backup del database. Senza la chiave le configurazioni salvate sono illeggibili per chiunque, anche per l'atelier.
4. In produzione (`NODE_ENV=production`) il server non parte se la chiave manca.

Le altre impostazioni sono descritte in `.env.example`:

- `PORT`;
- `STORAGE_DIR`;
- `DRAFT_DAYS`;
- `TRUST_PROXY=1` dietro il proxy dell'hosting;
- `RENDER_ORIGIN`;
- `CONNECT_EXTRA`.

## 4. Avvio

```powershell
docker build -t totem-configurator .
docker run -p 8080:8080 -e TOTEM_DB_KEY=... -e TRUST_PROXY=1 -v totem-data:/data totem-configurator
```

In alternativa, senza Docker, imposta le variabili e lancia `npm start`. Il comando legge `.env` se il file esiste.

Il controllo di salute è `GET /api/health`.

## Come funzionano codici e salvataggi

- **Bozza nel browser.** Mentre si configura, la configurazione resta nel browser del visitatore per 30 giorni. Chi torna trova "Continue where you left off".
- **Codice di bozza.** Quando si apre la review, la configurazione riceve un codice, ad esempio `K7M4-2QHX-9TRB`.
  - Il codice è una bozza sul server, valida 30 giorni dall'ultima modifica, poi viene cancellata.
  - Il link breve `?c=CODICE` la apre su qualunque dispositivo.
  - Solo il browser che ha creato la bozza può aggiornarla: ne conserva la chiave di modifica, e sul server ne resta solo l'impronta.
- **Save configuration.** Rende la configurazione definitiva: non scade più e non cambia più. Modifiche successive ricevono un codice nuovo.
- **Richiesta all'atelier.** Anche l'invio di una richiesta salva la configurazione, così l'atelier può riaprirla quando risponde.
- **Save PDF.** Il PDF si genera nel browser e si scarica subito. Riporta codice e link cliccabile.
- **Riapertura.** Dalla home, in "Open a saved configuration", si inserisce il codice o si incolla il link.

## Sicurezza

- **Nessun dato personale salvato.** Il database contiene solo le scelte (modello e configurazione), senza nomi, e-mail, indirizzi IP o cookie. La richiesta all'atelier parte per e-mail e non passa dal database.
- **Cifratura.** Ogni configurazione è cifrata con AES-256-GCM e un vettore casuale. Il codice è casuale: 12 caratteri, circa 60 bit, senza caratteri ambigui. I codici non si possono indovinare né enumerare.
- **Limiti per indirizzo**, tenuti solo in memoria: 40 scritture e 400 letture ogni 10 minuti.
- **Richieste accettate.** Corpo JSON fino a 16 KB, configurazione validata, scritture solo dalla pagina del configuratore (controllo dell'origine).
- **File serviti.** Solo `index.html`, `assets/` e `data/`. Tutto il resto risponde 404, compresi server, database e chiavi.
- **Intestazioni:**
  - Content-Security-Policy senza script esterni;
  - `frame-ancestors 'none'`;
  - `nosniff`;
  - Referrer-Policy;
  - Permissions-Policy;
  - HSTS in produzione.
- **Container.** Gira con l'utente `node`, non root. È scrivibile solo `/data`.
- **Dipendenze.** Nessuna dipendenza npm: nessun rischio di pacchetti compromessi.
- **Connessioni.** Ogni richiesta ha 20 secondi, le intestazioni 15: le connessioni lente o ferme si chiudono.
- **Arresto pulito.** Al riavvio dell'hosting (SIGTERM) le richieste in corso finiscono e il database si chiude in modo ordinato.
- **Cache.** Pagine, codice e dati si ricontrollano a ogni visita; immagini e caratteri valgono un giorno, poi si ricontrollano (ETag). Una foto sostituita con lo stesso nome arriva a tutti entro un giorno.
- **Controllo di salute.** `GET /api/health` interroga il database: risponde 503 se non è raggiungibile.

## Backup e storico

Il database è il file `/data/configurations.sqlite`. Per il backup basta copiarlo, insieme ai file `-wal` e `-shm` se presenti.

Lo storico delle configurazioni salvate, in CSV, si ottiene sul server con la stessa chiave:

```powershell
node server/export.mjs https://configurator.totemautomobili.com > configurazioni.csv
```

Con `--drafts` l'elenco comprende anche le bozze ancora attive.

## Prima di andare online

- Se nello Studio render sono cambiate maschere o trame, rilanciare `node configuratore/_tools/sync-studio.mjs` prima di `make-dist.mjs`.
- L'abitacolo parte per parte si disegna con WebGL2 (tutti i browser correnti). Dove manca, il configuratore funziona con l'abitacolo in una pelle sola.

- Dominio e HTTPS: per esempio `configurator.totemautomobili.com`.
- `CONFIG.site` e `CONFIG.enquiryEmail` in `assets/js/config.js`.
- Informativa privacy del sito. Va aggiornata con due punti:
  - la bozza nel browser per 30 giorni (memoria locale tecnica, senza cookie di profilazione);
  - le configurazioni conservate sotto codice, senza dati personali.
