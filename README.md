# AssistMe · Virtual Assistant

<div align="center">

![AssistMe Banner](https://img.shields.io/badge/AssistMe-blue?style=for-the-badge&logo=probot&logoColor=white)

**A virtual assistant featuring Advanced Voice Mode, Deep Research (Grokipedia), and Neural Speed Diagnostics.**

[![React](https://img.shields.io/badge/React-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)](https://vitejs.dev)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![Python](https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=white)](https://python.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-38B2AC?logo=tailwind-css&logoColor=white)](https://tailwindcss.com)
[![License](https://img.shields.io/badge/License-MIT-yellow)](LICENSE)

[Live Demo](https://mangeshraut712.github.io/AssistMe-VirtualAssistant/) • [Report Bug](https://github.com/mangeshraut712/AssistMe-VirtualAssistant/issues) • [Request Feature](https://github.com/mangeshraut712/AssistMe-VirtualAssistant/issues)

</div>

Start with the JSON formatter for a browser-only example. Set up the backend before trying provider-backed research.

[Interface](src) · [Backend](backend) · [Contribution guide](CONTRIBUTING.md)

## Screenshots

Framed captures of the live app (current UI).

<div align="center">

<img src="docs/screenshots/01-home.webp" alt="AssistMe chat home with sidebar and prompt cards" width="720" />

<img src="docs/screenshots/02-imagine.webp" alt="Imagine Studio with a digital art prompt" width="720" />

<img src="docs/screenshots/03-knowledge.webp" alt="Grokipedia Deep Research topic explorer" width="720" />

<img src="docs/screenshots/04-voice.webp" alt="Gemini Live Voice idle screen" width="720" />

</div>

---

## 🌟 Overview

**AssistMe** isn't just a chatbot; it's a comprehensive AI workspace designed for power users. Built on a modern **React + FastAPI** architecture, it integrates state-of-the-art LLMs (Gemini, Claude, GPT, Grok) with custom neural modules for specific tasks like deep research, image generation, and network diagnostics.

The latest update introduces a massively reorganized codebase, enterprise-grade architecture, and powerful new "applets" within the assistant.

---

## 🔥 Key Features

### 🧠 **Grokipedia (Deep Research)**
The contents list links to each article heading, including repeated titles and headings in different languages.
A revolutionary "Search & Synthesis" engine that generates comprehensive, wiki-style articles on any topic.
- **Deep Web Search:** Aggregates data from multiple sources.
- **AI Synthesis:** Generates deep-dive articles with citations.
- **Article status:** Standard mode generates text without web search. Deep Research lists returned sources when available. Interrupted or empty replies show an incomplete notice. Copy and Share become available only after a nonempty article finishes.

### 🎙️ **Advanced Voice Mode**
Downloaded transcripts identify the mode that produced each reply. Switching modes keeps earlier replies attributed to their original source.
Real-time, natural conversation with aggressively optimized latency.
- **Live Integration:** Zero-latency turn-taking.
- **"Thinking" Filter:** Scrubbing of internal chain-of-thought for pure speech output.
- **Visual Feedback:** Dynamic audio visualizers synchronized to speech.

### 🎨 **Imagine Studio**
A complete generative art workstation built right into the chat.
- **Multi-Model Support:** Flux, DALL-E, Stable Diffusion.
- **Style Presets:** One-click styles for Anime, Digital Art, Photorealism, and 3D Render.
- **Smart Prompting:** Automatic prompt enhancement for better results.
- **Gallery:** Retry a failed preview without resubmitting the prompt. Download reports HTTP errors and non-image responses instead of saving them as PNG files.

### ⚡ **Speedtest Ultra**
A professional-grade network diagnostic tool.
- **Neural Diagnostics:** Analyzes connection quality for specific use cases (Gaming, 4K Streaming).
- **Granular Metrics:** Measures Jitter, Bufferbloat, and Packet Loss alongside speed.
- **Real-time Graphs:** Visualization of TCP stream stability.
- **Recent Tests** shows the latest three runs. Choose **View All** to see up to 100 runs saved in this browser, then **Show Less** to collapse the list.

### JSON formatter

Press **Ctrl+K** or **Command+K** to search chats without losing a JSON draft. In Grokipedia, the shortcut searches articles instead.

Open **JSON formatter** from the sidebar to validate, format, or minify JSON without an API key or backend. Input stays in the browser tab and is not saved. Formatting preserves large integers, duplicate keys, and string escapes.

### 🇮🇳 **Native Multilingual Support**
Writing Studio starts a new translation with the language selected in Settings. Choosing another target in Translator leaves the chat preference unchanged.

First-class support for Indian languages.
- **22+ Languages:** Hindi, Marathi, Tamil, Telugu, Gujarati, and more.
- **Script Handling:** Correct rendering of complex Indic scripts.
- **Cultural Nuance:** Localized context understanding.

### Document analysis

Export Word files as readable PDF or plain text before uploading. If extraction fails, the document endpoint returns an error without requesting a summary.

The upload panel shows a notice when analysis covers only the first 30,000 characters of extracted text. The document endpoint returns the full extracted text and reports the character counts in `coverage.included` and `coverage.total` alongside the summary.

---

## 🏗️ Architecture

AssistMe follows a clean, modular architecture designed for scalability.

```mermaid
graph TD
    User[User] --> Frontend[React + Vite Frontend]
    Frontend --> |REST/WS| Backend[FastAPI Backend]
    
    subgraph Frontend
        Components[UI Components]
        Services[Service Layer]
        Context[State Management]
    end
    
    subgraph Backend
        Router[API Router]
        ServiceLogic[Business Logic]
        Providers[LLM Integrations]
    end
    
    Backend --> OpenRouter[OpenRouter API]
    Backend --> Gemini[Google Gemini API]
    Backend --> Tavily[Tavily Search API]
```

### Directory Structure

| Directory | Purpose |
|-----------|---------|
| `src/components/features` | Standalone feature modules (Voice, Speedtest, Grokipedia) |
| `src/services` | Centralized API wrappers and data fetching logic |
| `src/context` | Global state management (Theme) |
| `backend/app/routes` | API endpoint definitions |
| `backend/app/providers` | LLM provider abstraction layer |

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** 24.15 or later in the 24.x series with npm
- **Python**
- **API Keys:** OpenRouter (Required), Google Gemini & Tavily (Recommended)

### Installation

1.  **Clone the repo**
    ```bash
    git clone https://github.com/mangeshraut712/AssistMe-VirtualAssistant.git
    cd AssistMe-VirtualAssistant
    ```

2.  **Install Frontend**
    ```bash
    npm install
    ```

3.  **Install Backend**
    ```bash
    cd backend
    python -m venv venv
    source venv/bin/activate  # Windows: venv\Scripts\activate
    pip install -r requirements.txt
    ```

### Configuration

Create a `.env` file in `backend/`:

```env
OPENROUTER_API_KEY=sk-or-v1-...
GOOGLE_API_KEY=AIzaSy...      # For Voice & Imagine
TAVILY_API_KEY=tvly-...       # For Grokipedia
```

### Running the App

**Development Mode (Concurrent):**
```bash
# In Root
npm run dev

# In Backend/
python -m uvicorn app.main:app --reload --port 8001
```

---

## 🌐 Hosting

The **Vite frontend** is deployed to **free GitHub Pages** from GitHub Actions (`Deploy GitHub Pages` workflow). Production URL:

https://mangeshraut712.github.io/AssistMe-VirtualAssistant/

The old Vercel site (`https://assist-me-virtual-assistant.vercel.app/`) is paused/blocked and is no longer the production host. The repository does not overwrite third-party deployment statuses. If the Vercel GitHub App still posts a failing check, an administrator must disconnect it and update any required-status rule in GitHub repository settings.

GitHub Pages is **static only**. It does not run FastAPI, Node serverless functions, or environment secrets.

### Backend (not on Pages)

API features (chat, TTS, images, auth) require a separate process:

- **Local / self-host:** FastAPI in `backend/` (`uvicorn app.main:app --port 8001`). See `backend/README.md`.
- **Former Vercel serverless:** files under `api/` were for Vercel and are **not** served by GitHub Pages. See `api/README.md`.

Point the frontend at a backend URL you control (for example via env / settings) if you host the API elsewhere. There is no paid hosting in this setup.

---

## 🛠️ Tech Stack

### Frontend
- **Framework:** React, Vite
- **Styling:** Tailwind CSS
- **Animation:** Framer Motion
- **Icons:** Lucide React
- **State:** React Context + Hooks

### Backend
- **Framework:** FastAPI
- **Server:** Uvicorn (ASGI)
- **Validation:** Pydantic
- **Network:** httpx, aiohttp

---

## 🤝 Contributing

We welcome contributions! Please see our [CONTRIBUTING.md](CONTRIBUTING.md) for details on how to get started, our code of conduct, and submission guidelines.

1.  Fork the Project
2.  Create your Feature Branch (`git checkout -b feature/AmazingFeature`)
3.  Commit your Changes (`git commit -m 'Add some AmazingFeature'`)
4.  Push to the Branch (`git push origin feature/AmazingFeature`)
5.  Open a Pull Request

---

## 📄 License

Distributed under the MIT License. See `LICENSE` for more information.

---

<p align="center">
  <strong>Built with ❤️ by Mangesh Raut</strong><br>
  <a href="https://github.com/mangeshraut712">GitHub Profile</a> • 
  <a href="https://mangeshraut712.github.io/AssistMe-VirtualAssistant/">Live Demo</a>
</p>

---

<!-- codex:project-diagram:start -->

## Project Diagram

```mermaid
flowchart LR
    A["Browser"] --> B["Frontend App"]
    B --> C["API / Serverless"]
    C --> D["Deploy"]
```

_High-level flow of the deployed web experience and supporting services._

<!-- codex:project-diagram:end -->

[Repository guide](REPOSITORY_GUIDE.md) · [Contributing](CONTRIBUTING.md) · [Agent instructions](AGENTS.md)
