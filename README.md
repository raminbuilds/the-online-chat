<img width="200" alt="TOC" src="https://github.com/user-attachments/assets/4d49f8c6-359b-4fd0-9ace-9b5ad4aea08d" />

# 🤝 The Online Chat (TOC)

***"Let's TOC about it!"***

- A simple, no-frills, room-code chat service made open source.
I created this project as a functional means of communication for my friends and me, as one of them only has a school-issued, restricted Chromebook, making him unable to chat with us via any service except email—which, as we all know, is not ideal for quick chats.

- Entirely self-hostable, this is a chat you can embed anywhere (Google Sites, a personal site, etc.). No accounts, no server of your own to run — it talks directly to a **free** Supabase project for storage and realtime delivery.
 
- **Live features:** private rooms via a 10-character code · auto-numbered nicknames that can't be impersonated (`Ramin` → `Ramin1` → `Ramin2`...) · GIF search via GIPHY · emoji shortcodes with a live preview (`:smile:`) · typing indicators · 12-hour timestamps on every message, set by the server · a word-filter censor · sound notifications with a volume control · "resume where you left off" and a recent-rooms list, saved locally in your browser.

> [!WARNING]
> **Disclaimer:** This web app is provided "as is" without warranties of any kind. The author is not responsible for user-generated content, misuse, or any loss of messages/data.

> [!NOTE]
> **Note on Development Process:** My main goal with The Online Chat was to practice end-to-end project architecture—connecting real-time backends, managing branches and version control in Git, getting familiar with basic cybersecurity best practices and protocols, and shipping a reliable web app. To focus on the overarching system design and integration rather than syntax, I used AI tools to generate the codebase while personally driving every architectural decision, platform and API integration, security filter, and round of live testing over many hours.


## ❓ How It Works

### 1) Create a Room
<img width="500" alt="scr1" src="https://github.com/user-attachments/assets/1a1a4ba0-c18c-4093-8b06-5caeb6930dc8" />
<br> <br>

### 2) Talk to Your Friends
<img width="500"  alt="scr2" src="https://github.com/user-attachments/assets/49e31a82-3ded-464a-876b-5b5692b9cb89" />
<br> <br>

### 3) Easily Rejoin Convos
<img width="500" alt="scr3" src="https://github.com/user-attachments/assets/8a5b67b1-8bed-4b94-b5db-7fe8095184e7" />
<br> <br>

### 4) Express yourself!
<img width="500" alt="scr4" src="https://github.com/user-attachments/assets/34970b95-453d-4877-887f-556e8bc990a9" />
<br>
<img width="500" alt="scr5" src="https://github.com/user-attachments/assets/d5b732c5-8f34-4415-a2b5-fce0e0c2088c" />
<br>
<img width="250" alt="scr6" src="https://github.com/user-attachments/assets/1e3b1513-8466-4965-a40d-a90498e44689" />


## 🚀 Get Started

> [!IMPORTANT]
> **This has to run as a hosted URL, not a pasted-in Google Sites "Embed code" block.** TOC is two files (`index.html` loads `badwords.js` as a separate script), and Embed Code has no server behind it to serve that second file from — `badwords.js` would just 404. A real host fixes that, and it also gives the page its own origin, which is what lets "resume where you left off" and the recent-rooms list actually save in the sandboxed, storage-blocking context Google Sites otherwise runs embeds in. **Deploy it (Vercel below is the easiest free option), then in Google Sites use Insert → Embed → By URL — not Embed Code — pointing at that hosted link.**

1. **Fork this repo.**

2. **Set up Supabase** (free tier is enough):
   - Create a project at [supabase.com](https://supabase.com). On the creation screen, leave **Enable Data API** checked and **uncheck "Automatically expose new tables"** (see [Security](#-security) below for why).
   - Open **SQL Editor → New query**, paste the script below, and run it.

   <details>
   <summary><strong>Supabase SQL setup script</strong></summary>

   ```sql
   -- 1. Tables
   create table public.messages (
     id bigint generated always as identity primary key,
     nickname text not null check (char_length(nickname) <= 30),
     text text not null check (char_length(text) <= 500),
     created_at timestamptz not null default now(),
     room text not null check (char_length(room) >= 6 and char_length(room) <= 40)
   );

   create table public.room_names (
     room text not null,
     base_key text not null,
     name_key text not null,
     display_name text not null,
     secret text not null,
     claimed_at timestamptz not null default now(),
     primary key (room, name_key)
   );
   create index room_names_secret_idx on public.room_names (room, base_key, secret);

   -- 2. Lock both tables down completely; every access goes through the functions below
   alter table public.messages enable row level security;
   alter table public.room_names enable row level security;
   revoke all on public.messages from anon, authenticated;
   revoke all on public.room_names from anon, authenticated;

   -- 3. RPC functions
   create or replace function public.claim_name_auto(p_room text, p_base_name text, p_secret text)
   returns text
   language plpgsql security definer set search_path = '' as $$
   declare
     v_base_key text := lower(trim(p_base_name));
     v_candidate_key text;
     v_candidate_display text;
     v_existing_display text;
     v_n int := 0;
     v_count int;
   begin
     if p_room is null or char_length(p_room) < 6 then raise exception 'invalid room'; end if;
     if v_base_key = '' or char_length(v_base_key) > 30 then raise exception 'invalid name'; end if;
     if p_secret is null or char_length(p_secret) < 10 then raise exception 'invalid secret'; end if;

     delete from public.room_names where claimed_at < now() - interval '1 day';

     select display_name into v_existing_display
       from public.room_names
       where room = p_room and base_key = v_base_key and secret = p_secret
       limit 1;
     if v_existing_display is not null then
       update public.room_names set claimed_at = now()
         where room = p_room and base_key = v_base_key and secret = p_secret;
       return v_existing_display;
     end if;

     loop
       v_candidate_key := v_base_key || case when v_n = 0 then '' else v_n::text end;
       v_candidate_display := p_base_name || case when v_n = 0 then '' else v_n::text end;
       if char_length(v_candidate_key) > 30 then raise exception 'no name available'; end if;

       insert into public.room_names (room, base_key, name_key, display_name, secret)
       values (p_room, v_base_key, v_candidate_key, v_candidate_display, p_secret)
       on conflict (room, name_key) do nothing;
       get diagnostics v_count = row_count;
       exit when v_count = 1;

       v_n := v_n + 1;
       if v_n > 500 then raise exception 'no name available'; end if;
     end loop;

     return v_candidate_display;
   end;
   $$;

   create or replace function public.get_messages(p_room text)
   returns table (id bigint, nickname text, text text, created_at timestamptz)
   language sql security definer set search_path = '' as $$
     select t.id, t.nickname, t.text, t.created_at from (
       select m.id, m.nickname, m.text, m.created_at
       from public.messages m
       where m.room = p_room
       order by m.created_at desc, m.id desc
       limit 100
     ) t
     order by t.created_at asc, t.id asc;
   $$;

   create or replace function public.send_message(p_room text, p_nickname text, p_text text)
   returns table(id bigint, created_at timestamptz)
   language plpgsql security definer set search_path = '' as $$
   begin
     if p_room is null or char_length(p_room) < 6 then raise exception 'invalid room'; end if;
     delete from public.messages m where m.created_at < now() - interval '1 day';
     return query
       insert into public.messages as m (room, nickname, text)
       values (p_room, p_nickname, left(p_text, 500))
       returning m.id, m.created_at;
   end;
   $$;

   create or replace function public.clear_room(p_room text)
   returns void
   language sql security definer set search_path = '' as $$
     delete from public.messages where room = p_room;
   $$;

   -- 4. Grants (only these four entry points are reachable by the anon/public key)
   grant execute on function public.claim_name_auto(text, text, text) to anon, authenticated;
   grant execute on function public.get_messages(text) to anon, authenticated;
   grant execute on function public.send_message(text, text, text) to anon, authenticated;
   grant execute on function public.clear_room(text) to anon, authenticated;
   ```

   </details>

   - Grab your **Project URL** and **anon/publishable key** from **Project Settings → API**.

3. **Don't edit your keys into `index.html`.** The file ships with placeholders (`__SUPABASE_URL__`, `__SUPABASE_KEY__`, `__GIPHY_KEY__`) that get swapped for real values at *build time* by `build.js` — this is what lets the repo stay public with no secrets ever committed to it. Your keys instead live as environment variables on Vercel (next step). Keep `badwords.js` in the same folder as `index.html` — it's loaded as a plain `<script src="badwords.js">`.

4. **Deploy on Vercel:**
   - Go to [vercel.com](https://vercel.com), sign in with GitHub, and **Add New → Project**, then import your fork.
   - Vercel will auto-detect `package.json`'s `build` script. If it doesn't, set these manually under **Build & Output Settings**:
     - **Build Command:** `npm run build`
     - **Output Directory:** `dist`
   - Before deploying, go to **Settings → Environment Variables** and add these three (Production scope is enough):

     | Name | Value |
     |---|---|
     | `SUPABASE_URL` | your Supabase Project URL |
     | `SUPABASE_KEY` | your Supabase anon/publishable key |
     | `GIPHY_KEY` | your free GIPHY API key (leave blank to disable GIF search) |

   - Click **Deploy**. `build.js` runs automatically on every deploy, reads those three variables, and writes a `dist/index.html` with the real values baked in — the placeholders never touch your fork's actual source.
   - Vercel gives you a URL like `your-project.vercel.app`. Pushing to your fork afterward auto-redeploys it. If you ever change a key (GIPHY or Supabase), update it in Vercel's Environment Variables and hit **Redeploy** — no code change needed.

5. **Embed it in Google Sites:**
   - **Insert → Embed → By URL** (not *Embed code*) → paste your Vercel URL.
   - Resize the embed box to whatever fits your page.

## 🔒 Security

The anon/publishable key is **meant** to be public — anyone can read it from your page's source. That's fine *only* because of how the database is locked down:

- Both tables have Row-Level Security enabled and **no grants at all** to `anon`/`authenticated`. Nothing in Supabase's REST API can read or write them directly.
- The only access is through the four `security definer` functions in the SQL script above, each doing exactly one narrow thing, gated by a room code the caller has to already know.

If you add new tables later: Supabase's "Automatically expose new tables" setting (off by default in this setup) controls whether a new table is wide open to the anon key by default — check it's off, or lock the table the same way (RLS + no grants + access only through a function) before it holds anything sensitive.

> [!CAUTION]
> Never put your Supabase **`service_role`** (secret) key anywhere in this project — not in `index.html`, not as a Vercel environment variable. It bypasses everything above.

## 🗑️ Data Retention

> [!NOTE]
> Messages and reserved names both expire **24 hours** after they're created (`interval '1 day'` in the SQL above). A name nobody's using in a room becomes available again once its claim expires. The "resume where you left off" feature uses the same 24-hour window on the client — if you change one, change the other, or the page will try to resume sessions the server has already let someone else take.

## 🧹 Moderation

`badwords.js` holds the censor word list, merged from a short original list (plus `bumtard`, `goon`, `gooning`) and [`censor-text/profanity-list`](https://github.com/censor-text/profanity-list) (`en.txt`), released under the Unlicense (public domain) — that repo is archived, so this is a frozen snapshot, not a live feed. Five words from that source list — `gay`, `gays`, `lesbian`, `homo`, `queer` — are deliberately left out, since they're identity terms, not profanity or slurs.

> [!WARNING]
> The filter matches whole words and is **client-side only**. It can be bypassed by splitting letters (`f u c k`, `f.u.c.k`) or look-alike characters — it stops casual slip-ups, not a determined bad actor. There's no server-side enforcement and no human moderation layer (mute, ban, report) in this version. **Clear All Messages** is available to anyone in a room with no permission check, by design.

## 🛑 Some Problems That Arose

- **GIFs looked broken for landscape/small images.** The client originally assumed every GIF had a `giphy-downsized.gif` rendition and built the URL from that guess — GIPHY doesn't generate that size for every GIF, so the guess 404'd into GIPHY's own "not available" placeholder. Fixed by reading the actual existing filename straight out of GIPHY's API response for each GIF instead of guessing it.
- **Timestamps only showed up for your own messages.** They were originally generated client-side at send time, so nobody else's browser ever got that value. Fixed by having `send_message` and `get_messages` return `created_at` from the database itself, so every viewer — live or reloading history — sees the same server-set time.
- **The "is typing…" indicator sat behind the message input bar.** It was a normal inline element squeezed between the chat log and the input box, so the input bar could cover it. Fixed by making it a floating element anchored to the bottom of the message pane instead, so it's always visible above the input.
- **Sending a message failed outright with an "ambiguous column" error.** `send_message` returns a table shaped `(id, created_at)`, and inside PL/pgSQL those output columns become variables with those same names — so the function's own 24-hour cleanup line (`delete ... where created_at < ...`) collided with the `messages` table's `created_at` column and Postgres couldn't tell which one was meant. Fixed by aliasing the table in that delete (`delete from public.messages m where m.created_at < ...`) so the column reference is unambiguous.

## ✅ Credits
- GIF search uses the GIPHY API — "Powered by GIPHY" is shown in the GIF picker per their attribution requirement.
- Realtime chat and storage run on Supabase.
- This project is not affiliated with GIPHY, Supabase, or Google.

## ⚖️ License

Copyright (C) 2026 raminbuilds

This project is licensed under the GNU Affero General Public License v3.0 (AGPLv3). See the [LICENSE](LICENSE) file for details.

`badwords.js`'s upstream content (the merged profanity list, excluding the five identity words noted above) is public domain under the [Unlicense](https://github.com/censor-text/profanity-list).
