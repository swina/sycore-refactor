# AI Agent

The AI provider SY.CORE asks when you write a prompt — instead of the built-in generators. Everything works without it: AI is an option.

## Where it is

**APPS › System › AI Agent**.

<img src="../../public/help/guides/ai-agent/ai-agent-settings.webp" width="420"/>

## Setting it up

1. **Provider** — pick one. Its endpoint and default model are filled in.
2. **Model** — from the provider's list, or type another name in the field under it.
3. **Endpoint** — empty: the provider's own (shown greyed). Change it for a local or self-hosted server.
4. **API Key** — for the providers that need one.
5. **Test Connection** — *Connected* in green: ready. **Done** closes.

| Provider | Key | Default model |
|---|---|---|
| Zen | no | `opencode-zen` |
| OpenCode Go | no | — |
| OpenRouter | yes | `openai/gpt-4o-mini` |
| OpenAI | yes | `gpt-4o-mini` |
| Anthropic | yes | `claude-sonnet-4-20250514` |
| Google (Gemini) | yes | `gemini-2.0-flash-001` |
| Custom | optional | any OpenAI-compatible endpoint |

**Zen** and **OpenCode Go** need no key: pick one to try the AI features at once.

## Your key

The key is kept in your **personal profile**, encrypted with its password: nobody else using this computer can read or use it, and it is never in a [backup](./SYCORE_SESSION_MANAGER.md).

- **As a guest** the key works until you reload — the panel says so. To keep it, create a [personal profile](./SYCORE_PERSONAL_PROFILE.md) (footer › user icon).
- **Profile locked** in this tab: *Personal profile › Unlock* (your password), then enter the key again.

## Where AI is used

The **AI Prompt** button (✦) opens a prompt: describe what you want, SY.CORE asks the provider and writes the result.

| App | What it makes |
|---|---|
| **Chord Progressions** | progressions in the slots; **Song › Compose**: a whole song (key, style, form → slots, chain, drums, bass) |
| **Sequencer** | patterns |
| **Drum Machine** | drum patterns |
| **Sound Design** (S-1) | a sound from a description (**AI Generate**), sound types |

Your last prompt is kept: **Reuse this prompt** writes it again. Without a provider set up, the built-in generators (**GEN**, Song › Generate) do the same kind of work with no AI.

AI needs an internet connection; the panel warns you when you are offline.
