# Using Fathom with Ollama

Ollama runs AI models on your own computer. It is optional and off by default.

## Set up
In Fathom on your computer (Chrome, Edge or Firefox), open Settings > Local AI (Ollama) > **Turn on**, then press **Turn on Ollama**.

- **Windows:** it downloads `Fathom-Ollama-Setup.cmd`. Open it and leave it running.
- **Mac and Linux:** it gives you one command to paste into Terminal.

The setup installs Ollama if you don't have it, adds this site to `OLLAMA_ORIGINS` (keeping any sites already there),
restarts Ollama if that changed, downloads a model, and opens Fathom connected. It picks `llama3.1:8b` on computers with
12 GB of memory or more, and `llama3.2:3b` on smaller ones. If the browser asks about local network access, choose Allow.

Safari blocks a secure site from calling a local address, and phones can't use the Ollama on your computer.

## What it does
- **Pack generator:** in the Custom Pack Builder, type a topic. Check the answers before playing.
- **AI judge:** checks answers that aren't on the list and holds the clock while it does. Accepted answers score 600m.
  It stays off in Daily, challenges, Language and multiplayer.

## Fill the answer banks
Needs Node 18 or later, run from the repo folder:

    node tools/ollama-expand.mjs --model llama3.1:8b --cat christmas --limit 5
    node tools/ollama-expand.mjs --model llama3.1:8b --cat christmas

New answers go to `bank_ollama_answers.js`. It saves after each prompt, resumes where it stopped, and skips any prompt that fails.
Models make mistakes, so read the file before publishing it.
