
## Pre-export email review

Install [Ollama](https://ollama.com/download) on the machine running the Next.js server. Start the Ollama app or run `ollama serve`. Then pull the model and start the builder.

```sh
ollama pull qwen2.5:3b
npm run dev
```

These optional server-side settings go in `.env.local` for local development.

```dotenv
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=qwen2.5:3b
```

Open an emailer, choose **Export**, select the options to include, and click **Review before export**. The reviewer checks the prepared HTML for each selected option, then sends visible copy to the local Ollama service. Fix blocking findings in the editor and run the review again. Use **Confirm decorative** for a decorative image. The confirmation applies to the current export snapshot. Acknowledge any remaining copy suggestions before downloading the ZIP. Image download errors stop ZIP export and identify the affected image.

A deployed Next.js server needs its own connection to an Ollama service through `OLLAMA_BASE_URL`. The default loopback address refers to the machine running Next.js. Keep these settings server-side.
