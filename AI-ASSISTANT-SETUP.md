# EASTC AI Assistant Setup

The AI assistant is implemented as a real chat UI (`ai-assistant.js`) that calls a Supabase Edge Function (`supabase/functions/ai-chat/index.ts`).

## 1) Deploy the Edge Function

From the project folder (with Supabase CLI installed and logged in):

```bash
supabase link --project-ref xumgtghlolwbjhuqhwai
supabase functions deploy ai-chat
```

## 2) Set the API key (server-side secret)

In Supabase Dashboard:
1. Open your project.
2. Go to **Project Settings** > **Edge Functions** > **Secrets**.
3. Add:
   - `AI_API_KEY` = your AI provider API key (required)

Optional secrets:
- `AI_API_URL` = chat completions endpoint (default: `https://api.openai.com/v1/chat/completions`)
- `AI_MODEL` = model name (default: `gpt-4o-mini`)

Example (CLI):

```bash
supabase secrets set AI_API_KEY=your_api_key_here
supabase secrets set AI_MODEL=gpt-4o-mini
```

## 3) Redeploy after setting secrets

```bash
supabase functions deploy ai-chat
```

## 4) Database (optional but recommended for logged-in chat history)

Run `database-setup.sql` in Supabase SQL Editor. It creates the `ai_chat_messages` table used to store chat history for logged-in users.

## Notes
- The API key is stored only in Supabase Edge Function secrets (server-side). It is never placed in frontend JavaScript.
- If the key is missing, the assistant shows a friendly configuration message.
- The assistant works for portal questions and academic subjects (Statistics, Mathematics, ICT, etc.) using the configured AI model.
