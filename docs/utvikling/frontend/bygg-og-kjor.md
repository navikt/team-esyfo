# ▶️ Bygg og kjør lokalt

:::warning Forutsetninger
- Git og GitHub-konto med tilgang til Navikt.
- [GitHub CLI](https://cli.github.com/) (`gh`) for tilgang til GitHub Packages.
- Node.js og pnpm. Versjonene avhenger av appen du skal starte. Bruk [Mise](https://mise.jdx.dev/) til å bytte mellom versjonene når du jobber i ulike repoer.
- SSH-nøkkel for å kunne pushe til repoet.
:::

## 🚀 Kom i gang

Frontendrepoene angir versjonene av Node.js og pnpm i `.mise.toml`. Kjør `mise task` for å se oppgavene i repoet.

Klon repoet:

> **Merk:** Bytt ut `[repository-name]` med navnet på ditt repository.

```bash
git clone https://github.com/navikt/[repository-name]
cd [repository-name]
```

### Gi GitHub CLI lesetilgang til pakker

Logg inn med `gh auth login --hostname github.com` hvis du ikke allerede er innlogget. Gi deretter GitHub CLI lesetilgang til pakker. Godkjenn SSO for Navikt hvis GitHub ber om det.

```bash
gh auth refresh --hostname github.com --scopes read:packages
```

### Start appen

Start lokal utviklingsserver:

```bash
mise dev
```

Applikasjonen kjører nå på `http://localhost:3000`. Husk å sjekke `basePath` for appen din i repoet!
