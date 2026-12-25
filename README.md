<div align="center">

# 🎧 KeyTrack

**Harmonic mixing intelligence for your Spotify crates.**

KeyTrack turns your Spotify library into a DJ's workspace — it reads the key, BPM, and energy of every track and lays them out so you can mix in key, dig through crates, and build sets, all in the browser.

![Version](https://img.shields.io/badge/version-1.26.0-1ED760.svg)
![License](https://img.shields.io/badge/license-MIT-green.svg)
![Frontend](https://img.shields.io/badge/frontend-React%20%2B%20MUI-61dafb.svg)
![Spotify](https://img.shields.io/badge/powered%20by-Spotify-1ED760.svg)

<!-- 🎬 HERO GIF: drop a short screen-recording at docs/screenshots/demo.gif (e.g. opening the library, anchoring a key, watching matches light up). It will render right here. -->
![KeyTrack in action](docs/screenshots/demo.gif)

</div>

---

## 💡 Why I built KeyTrack

This is a tool I began in 2019–2020 while I was still in college, to help me build sets for DJ gigs and shows. I always liked to save new music on Spotify through playlists, but when building setlists I found myself having to compile music and feed it into BPM/key detection or DJ software, which was very time consuming. KeyTrack started out as a fun side project to learn more about APIs and backends while doing something I loved.

I followed a Spotify Developer API tutorial on YouTube, then designed and created the very first few iterations of KeyTrack. Those early versions included the "Current Song" feature that could detect BPM and key for a song you were currently playing on Spotify, as well as pull your playlists and tracks and display their musical information on Material-UI surfaces. I built out the core of the search, filter, and backend server functionality between 2020 and 2025.

With the rise of AI and agentic coding, I was able to use Cursor in 2025 to build out a recommendations feature and redesign parts of the UI. And with Claude in 2026, I was able to do a full UI revamp and introduce a ton of new features I've always wanted to see.

It's a project I hold very dear to me, and I hope it's helpful to you! :)

Side note: Everything below here is written by Claude, with my guidance of course. 

---

## 🎚️ What KeyTrack can do

At its core, KeyTrack answers the question every DJ asks while digging: *"what mixes with this?"* It reads Spotify's audio analysis — and **computes its own for SoundCloud** — translating both into the language DJs actually use: Camelot keys, BPM, energy, even **chord loops**. Then it gives you the tools to find, organize, and sequence music harmonically, across **both libraries at once**. Here's the full picture.

---

### 🎹 Read any track's key, BPM & notation

KeyTrack detects the **musical key and tempo** of every track from Spotify's audio features, then lets you read keys in whichever system you think in. Flip any key column between **Musical** (C, A♭m…), **Camelot** (8B, 5A…), and **Open Key** notation on the fly — no mental conversion required.

The standalone **Key Calculator** is an interactive Camelot wheel: tap a key and instantly see it in all three notations alongside its harmonic neighbors. It works without even logging in.

![Key Calculator — interactive Camelot wheel](docs/screenshots/key-calculator.png)

---

### ☁️ Not just Spotify — SoundCloud, self-analyzed

Connect **SoundCloud** alongside Spotify and dig both libraries in one place. SoundCloud has no public audio-analysis API, so KeyTrack **computes the key and BPM itself** — a dedicated analysis service decodes each track, runs proper key + tempo detection, and caches the result so it's only ever analyzed once. Open a SoundCloud crate on its own, or **combine Spotify + SoundCloud into one crate** (a green→orange header marks the mix) and sequence across both as if they were a single library. Tempo read a little off on a tooly track? **Correct any BPM in a tap.**

---

### 🎼 Know the chords, not just the key

For SoundCloud tracks, KeyTrack goes a step past the key and detects the **repeating chord loop** — *the few chords of the song, in order* — so you've got the actual harmony for mashups, edits, and key changes. It shows in the Now Playing and behind a **♪ on each row**; busy, chord-less tracks simply don't show one.

![Chord-loop detection](docs/screenshots/chords.png)

---

### 🔥 Mix in key, at a glance

Every key in your library is **color-coded by its Camelot position**, so compatible tracks visually rhyme. **Anchor a track** and KeyTrack lights up every harmonic match — same key, ±1 on the wheel, and the relative major/minor — while dimming the clashes. **Filter a crate down to just the keys you want** with a tap-friendly Camelot wheel or piano picker, and pair it all with the per-track **energy meter** to build a flow that's both in key and on vibe.

![Harmonic highlighting in a crate](docs/screenshots/harmonic-mixing.png)

---

### 🗂️ Organize your crates the way you dig

Your playlists become a visual, cover-art **crate library** you can actually navigate. Switch between **Crates and Folders**, **sort / filter / search**, and tame big libraries with pagination. Make it yours with **tags, genres, favorites, hiding**, and **true folders**, and reach your **Liked Songs** as a crate of their own. Need to dig wide? **Tap crates to select them** (or *Select all*) and **open many at once** as a single combined view.

![Crate library — tiles, tabs and controls](docs/screenshots/library.png)

---

### 🧬 Understand a crate at a glance

Open **Crate DNA** to see a crate's character in seconds: its **key distribution** as Camelot bars, a **BPM histogram**, and a summary of track count, BPM range, dominant key, the major/minor split, and average energy, danceability, and valence. Sort and filter by **energy / vibe** or **release date** to zero in on exactly the right records.

![Crate DNA visualization](docs/screenshots/crate-dna.png)

---

### 💡 Get recommendations that actually mix

KeyTrack's **smart recommendations** don't just throw similar artists at you — they're **ranked by harmonic and BPM compatibility** to your anchored key (or seeded randomly when you're exploring), so suggestions are tracks you could genuinely drop next.

![Smart recommendations](docs/screenshots/recommendations.png)

---

### 🧰 Build and validate your set

The **Set Builder** lets you assemble an ordered set pulling from *any* of your playlists. As you sequence, KeyTrack **validates each key + BPM transition** and flags the rough cuts before you ever hear them. **Save, load, and rename** named sets so your prep carries between sessions.

![Set Builder with transition validation](docs/screenshots/set-builder.png)

---

### 🎵 Play it all, without leaving the page

Listen to **both sources in the browser** from the same bottom bar: Spotify tracks through the **Web Playback SDK**, and SoundCloud through its native **waveform player** (with its own volume control). A **slim Now Playing** is always in reach, showing the current track's key, BPM, and — for SoundCloud — its chord loop, **orange-badged** so you always know the source. The app also ships with a **light/dark theme**, a desktop sidebar that becomes a mobile hamburger drawer, animated crate loaders, and an in-app changelog.

![Players and Now Playing](docs/screenshots/playback.png)

---

### 🖼️ Dig through your artwork, not just your music

**Artwork Explorer** turns every cover in your library into a visual reference board — for when you're making art for your own release and want to see what the music you love actually *looks* like. Each playlist becomes an **album** of its covers, or flatten **every playlist at once** and browse the lot. Open any piece full-view to read its **colour palette and copy the hex codes straight out**.

Search it like you'd describe it. KeyTrack analyzes each cover's **colour and mood** — dark, neon, pastel, monochrome, minimal, high-contrast — right in your browser, for free. Add a Gemini key and it also reads **what's actually in the picture**, so you can search *"foggy neon city at night"*, filter by **genre**, or point at a cover you love and ask for **more like this**. Collect the keepers onto **mood boards**, one per release.

It costs nothing extra to run: covers come from the crate cache the library already keeps, and each unique cover is analyzed once and remembered.

---

### 🔎 Every artist you play, everything they've made

**DiscoSearch** gathers every artist credited on a track in your playlists — the Spotify playlists you own or collaborate on, your Liked Songs, and your SoundCloud playlists, likes and reposts — and lays them out **by genre**, biggest first, with your **favorites** pinned on top. Open one artist, or select a handful across genres, and you get a crate of their **whole discography from both platforms**: Spotify albums, singles and features, plus every SoundCloud upload — the VIPs, flips, bootlegs and edits that never reach streaming. Every track is tagged by type and checked against your library, so you can filter down to just what you don't have yet, and other producers' remixes and edits of the artist are one toggle away.

KeyTrack links each Spotify artist to their SoundCloud account on its own when the evidence is solid — **MusicBrainz**, **Wikidata**, a Spotify link on their SoundCloud profile, or the same recording in both of your libraries — and queues the rest for a quick yes or no. Star an artist and their releases from the last month lead the page. Artist names in any crate link straight to their discography.

Links, favorites and tags sync to your account; the artist index and discographies are cached on the device and refresh every time you open them.

---

### 🎛️ Turn a DJ set into a crate

**Set Search** turns a DJ set into a crate. Paste a YouTube link and click **Import**. KeyTrack checks the description and up to 300 top-level comments for a tracklist with at least five increasing timestamps and artist–title pairs. Among lists within one timestamp of the longest, it favors the one with more tracks. Review the match, switch sources if there are alternatives, or edit the text, then click **Import** to save. If no list turns up, the video link stays in **Paste tracklist**. You can also paste a tracklist without a video.

KeyTrack matches tracks on Spotify and SoundCloud. The crate keeps the order the set was played: every "w/" layer gets its own row under the track it was mixed with, repeat plays stay in, and IDs and tracks it can't find keep their place.

Set crates work like any other crate (search, key, BPM, year and energy filters, sorting, harmonic matches and playback) and add **Set order**, **Unique** for first plays only, and **Check** and **Not found** for the matches that need a look. Times, key changes between moments and stage notes show in the list, under a key-colored map of the whole set. Set crates live in their own tab, never mix with your Library or DiscoSearch crates, and sync to your account.

When a match is wrong or missing, click the track's **Check** or **Not found** tag, or **Change track** (⇄) on any track: keep the match, pick one of the runner-ups, paste the right track's Spotify or SoundCloud link, or remove the match. The change goes to every play of that track in the set.

When the set has a YouTube video, it plays inside the crate: pinned beside the list on wide screens and on top on phones. Click any time to jump the video there. **Follow** keeps the moment playing in view, lit up with its key on a Camelot wheel, and **Up next** shows what's coming with its keys. Playing a track pauses the video and starting the video pauses the player, and the video picks up where you left it on each device. A video that can't play outside YouTube opens there instead, at the time you click.

Set crates come in two looks: **Studio**, like the rest of KeyTrack, and **Deck**, a dark, compact crate like DJ software, with one tight line per track. Switch from the set's filters; KeyTrack remembers your pick on each device.

---

## 🤖 How this app was built

Any work that I did with Claude will have a `🤖 Generated with Claude Code` footer on its pull requests. All the features on this app from a product perspective are my own ideas or ideas that I have evolved from using similar DJ and music software, or pain points that I wanted to solve for myself as a DJ and artist.

---

## 🚀 Local development

There are two ways to run locally. **Option A** needs no Spotify credentials of
your own and is the quickest way to get a working login; **Option B** runs the
whole stack on your machine.

### Prerequisites
- **Node.js** v16+
- **Spotify Premium** (required by the Web Playback SDK)
- For Option B only: a **Spotify Developer** account

---

### Option A — frontend only, auth via the deployed backend (recommended)

The OAuth round-trip runs against the deployed Heroku backend using **its**
registered redirect URI, so you need **no `SPOTIFY_ID`/`SPOTIFY_SECRET` locally
and no extra redirect URI in the Spotify dashboard**. Only the final hop comes
back to your dev server.

```bash
cd client
cp .env.example .env.local  # then uncomment REACT_APP_BACKEND
npm install                 # first time only
npm start                   # serves on http://localhost:3000
```

`.env.local`:
```
REACT_APP_BACKEND=https://key-track2.herokuapp.com
```

The frontend asks the backend to return the tokens to its own origin
(`?return_to=http://localhost:3000`). The backend honours this only for origins
in the `RETURN_TARGETS` allowlist in [`local-server/index.js`](local-server/index.js)
— tokens ride on that redirect, so an arbitrary origin would be an open redirect
that leaks them. To use a different port or host, add it to that allowlist and
redeploy the backend.

> ℹ️ CRA only reads `.env.local` at startup — restart `npm start` after editing it.

DiscoSearch's lookups (SoundCloud accounts, MusicBrainz, Wikidata) go to the
same backend. To work on those routes without redeploying, also run
`local-server` (`cd local-server && npm start`; these routes need no
credentials of their own) and add `REACT_APP_DISCO_API=http://127.0.0.1:8888`
to `.env.local`. Sign-in still goes through the deployed backend.

---

### Option B — full stack locally

#### 1. Register a Spotify app
At the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard), create an app and add this **Redirect URI**:

```
http://127.0.0.1:8888/callback
```

> ⚠️ Spotify rejects `http://localhost` as an "insecure" redirect — use `127.0.0.1`.

Note your **Client ID** and **Client Secret**.

#### 2. Configure the backend
```bash
cd local-server
cp .env.example .env        # then fill in SPOTIFY_ID and SPOTIFY_SECRET
npm install                 # first time only
npm start                   # serves on http://127.0.0.1:8888
```

The server warns on startup and returns an explicit `spotify_not_configured`
error (instead of an opaque 401 later) if those two values are missing.

#### 3. Start the frontend
In a **new** terminal, with no `REACT_APP_BACKEND` set (the default targets
`http://127.0.0.1:8888`):
```bash
cd client
npm install                 # first time only
npm start                   # serves on http://localhost:3000
```

---

### Use it
1. Open `http://localhost:3000`
2. Click **Log in with Spotify** (the **Key Calculator** works without logging in)
3. Open your **Library**, dig through crates by key / BPM / energy, build sets, and play tracks in-browser
4. Open **Artwork Explorer** to browse your covers as a visual reference board
5. Open **DiscoSearch** to browse every artist in your playlists and open their full discographies (connect SoundCloud from the account menu to include it)
6. Open **Set Search** and import a YouTube link or paste a tracklist

---

### Optional — semantic artwork search

Artwork Explorer's colour/mood analysis runs free in the browser with no setup.
To also search covers by **content** ("foggy neon city at night") and use
find-similar, add a [Gemini API key](https://aistudio.google.com/apikey) to the
backend:

```bash
# local-server/.env
GEMINI_API_KEY=your_gemini_api_key
```

In production set it as a Heroku config var. The key stays server-side — it must
never reach the React bundle, which is world-readable. Each unique cover is
analyzed once and cached permanently, so the cost is one-time.

**Mind the rate limit.** Gemini's free tier allows **15 requests per minute**,
so a large library takes hours. The backend paces every call to stay under
`GEMINI_RPM` (default 15) rather than collecting 429s — raise it once billing is
enabled:

```bash
GEMINI_RPM=15    # free tier; raise to match your paid quota
```

---

## 🛠️ Tech stack

**Frontend** — React (Create React App), Material-UI v4, `spotify-web-api-js`, `react-spotify-web-playback`, Firebase / Firestore (saved sets, crate metadata, DiscoSearch artists, Set Search crates), deployed to **Netlify**.

**Backend** — Node.js + Express handling the Spotify OAuth flow, deployed to **Heroku** (auto-deploys on merge to `master`).

---

## 🌐 Deployment

**Frontend (Netlify)** — continuous deployment from `master` via [`client/netlify.toml`](client/netlify.toml). Manual deploy:
```bash
cd client && npm run build && netlify deploy --prod   # publish dir: ./build
```

**Backend (Heroku)** — auto-deploys when `master` updates. For production set `SPOTIFY_ID`, `SPOTIFY_SECRET`, and `NODE_ENV=production`, and register the production `https://<your-app>/callback` redirect URI in the Spotify dashboard.

**Set Search (optional)** — enable YouTube Data API v3 and restrict a standard API key to that API. Set `YOUTUBE_API_KEY` only in Heroku Config Vars or `local-server/.env`, never in the client. `GET /setsearch/youtube?v=<videoId>` uses at most four YouTube requests per lookup. Manual paste and the video player work without this key.

---

## 📄 License

MIT — see [`LICENSE`](local-server/LICENSE). Use it, fork it, mix with it.

## 👤 Author

**Tam Nguyen** · built with Spotify 🎵, Cursor ⚡, and Claude Code 🤖

---

<div align="center"><b>Happy mixing! 🎧✨</b></div>
