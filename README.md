# Fathom

A trivia game where the obvious answer is the wrong strategy. Every prompt has many correct answers, and the rarer yours is, the deeper your submarine dives.

**[Play it now](https://whittford-inc.github.io/fathom/)** · no install, no account

![Fathom's home screen: a pixel-art submarine on the surface of the ocean](docs/home.jpg)

## How it plays

- A dive is seven prompts. You get 3 seconds to read each one and 25 seconds to answer.
- Common answers sink you a little. The rarest answer to a prompt is worth the full 1,000 m, so a perfect dive reaches 7,000 m.
- A wrong answer can be retried until the timer runs out, and small typos are forgiven.
- After each answer you can open the full list of accepted answers, rarest first.

Rarity is an estimate built into the game, not measured from live players.

## Ways to play

| Mode | What it is |
|---|---|
| **Daily dive** | One set of prompts a day |
| **Solo** | Random, Medical, ENT, and Cyber & Tech dives |
| **Challenge** | Endless, timed (5, 10 or 15 minutes), Sudden Death and 10-Second Blitz |
| **Themed** | Christmas, Summer and Jurassic packs, plus a 1,500-prompt language dive in Spanish, French, German, Italian and Portuguese |
| **Multiplayer** | Live rooms, a TV mode for a shared screen, friend challenges, and pass and play |
| **Custom packs** | Write your own prompts, or draft them with a local AI model |

## Under the hood

- **Static site.** Plain JavaScript with no framework, build step or server of its own.
- **Installable.** A web app manifest and service worker let it be added to a home screen and cache its files.
- **Multiplayer without a backend.** Live rooms use a dependency-free MQTT client (`relay.js`) over free public brokers, with automatic failover and PeerJS as a fallback. Treat room codes as casual, not private.
- **Optional local AI.** [Ollama](OLLAMA.md) can generate packs and judge unlisted answers on your own computer. It is off by default.

## Run it locally

```sh
git clone https://github.com/Whittford-inc/fathom.git
cd fathom
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Code

| Path | Contents |
|---|---|
| `index.html` | Game loop, scoring, ocean rendering and core prompts |
| `bank_*.js` | Prompt and answer banks |
| `*_theme.js` | Seasonal and themed visuals |
| `multiplayer.js`, `relay.js` | Rooms, TV mode and the relay client |
| `custom_packs.js`, `ollama.js` | Pack builder and local AI |
| `tools/`, `setup/` | Answer-bank expansion script and Ollama setup |
