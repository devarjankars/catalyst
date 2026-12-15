
## Local AI email review

Install [Ollama](https://ollama.com/download) on the same machine as the Next.js dev server. Start the Ollama app, or run `ollama serve` if it is not already running, and download the local model:

```sh
ollama pull qwen2.5:3b
npm run dev
```

In the builder, choose **Export → Review email → Run AI copy review**. Local Ollama models require no Ollama account or API key. The builder uses its existing login. To use a different installed model, set `OLLAMA_REVIEW_MODEL` in `.env.local` and restart Next.js. The API calls Ollama on port 11434 on the dev server's own machine, so a hosted builder cannot reach Ollama running on your laptop. The hosted build offers the built-in review checks.
