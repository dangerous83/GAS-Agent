# Cerevik Pro

A private AI workspace: chat, images, code and documents, behind one admin sign-in.

- **Chat, Image, Code and Document** modes above the message box
- **Code** opens HTML and SVG running in a panel beside the chat, with copy and download
- **Image** has shape, number and look options, using OpenAI or a free image service
- **Documents** download as PDF or Word
- **Roles** (Accountant, Tax, Finance, Legal, Developer and more), each with working calculators. Tax and payroll figures use 2025 Philippine rates: check them before relying on them.

## Put it online

The sign-in and the AI need a host that runs the functions in `api/`, such as Vercel. GitHub Pages can only show the design preview.

1. Import this repository at https://vercel.com/new. Leave the framework as *Other* and the build settings empty.
2. Under **Settings → Environment Variables**, add the values below, then redeploy.

| Variable | Needed | What it does |
|---|---|---|
| `ADMIN_PASSWORD` | Yes | Admin password, 12 or more characters. Nobody can sign in without it. |
| `ADMIN_USER` | No | User name (default `admin`) |
| `SESSION_SECRET` | Recommended | A long random string that signs the session cookie. Change it to sign out every device. |
| `OPENAI_API_KEY` | For GPT and OpenAI images | Models: `OPENAI_MODEL` (default `gpt-6.3-astra`), `OPENAI_IMAGE_MODEL` (default `gpt-image-2.6-sunburst`) |
| `ANTHROPIC_API_KEY` | For Claude | Model: `ANTHROPIC_MODEL` (default `claude-sonnet-5-6`) |
| `GEMINI_API_KEY`, `OPENROUTER_API_KEY` | No | Models: `GEMINI_MODEL` (default `gemini-4-hydrogen`, on the free tier), `OPENROUTER_MODEL` |
| `DISABLE_FREE_MODEL` | No | Set to `1` to turn off the free chat model used when no key is set |

Set a spending limit with each AI provider. Never put a key in this repository: it is public.

## Good to know

- Chats, projects and images are saved in the browser you use. They do not sync, and clearing browser data deletes them.
- Without `OPENAI_API_KEY`, image descriptions go to Pollinations, a free public service. Short clips always use it. Without any chat key, messages go there too.
- The sign-in protects chat, search and image making. The page design itself is public, like any website.

## Run it on your computer

```
ADMIN_PASSWORD="your-long-password" npm run dev
```

Then open http://localhost:3000.

## Files

- `index.html`: page markup
- `assets/cerevik.css`: brand colours, petal shapes, layout
- `assets/styles.css`, `assets/pro.css`: base styles
- `assets/app.js`: chat, images, code panel, sign-in, settings
- `assets/pro.js`: roles, calculators and the home page
- `assets/docs.js`: PDF and Word files
- `api/`: sign-in, chat, images and search
