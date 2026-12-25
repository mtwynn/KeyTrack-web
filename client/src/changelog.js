const changelog = [
  {
    version: "1.33.1",
    date: "12/24/26",
    changes: [
      {
        type: "bugfix",
        desc: "When YouTube tracklists are within one timestamp of the longest list, Set Search now favors the one with more tracks, including layers mixed together. The source picker shows the track count for each list.",
      },
    ],
  },
  {
    version: "1.33.0",
    date: "12/24/26",
    changes: [
      {
        type: "feature",
        desc: "Import a set from a YouTube link. Set Search looks for a timestamped tracklist in the description and top comments. Review the tracks, switch sources or edit the list before importing. If it can't find a list, paste one without losing the video link.",
      },
    ],
  },
  {
    version: "1.32.0",
    date: "12/20/26",
    changes: [
      {
        type: "feature",
        desc: "Fix a set crate's matches by hand. Click a track's Check or Not found tag, or Change track (⇄) on any track, to keep the match, pick one of the runner-ups, paste the right track's Spotify or SoundCloud link, or remove a wrong match. The change goes to every play of that track in the set and saves to your account.",
      },
    ],
  },
  {
    version: "1.31.1",
    date: "12/20/26",
    changes: [
      {
        type: "bugfix",
        desc: "Set Search reads tracklists that put each time in brackets, like \"[00:00]\" or \"(00:00)\". The brackets used to stick to the track names on either side of each time, so most of those tracks came up Not found. Paste the tracklist again to get a clean crate.",
      },
      {
        type: "improvement",
        desc: "Stage notes written without brackets (\"SULLIVAN KING ON STAGE\") show as notes instead of joining the track name, and an artist's unnamed track (\"Crankdat - ID\") counts as an ID, with its artist, instead of being searched.",
      },
    ],
  },
  {
    version: "1.31.0",
    date: "12/20/26",
    changes: [
      {
        type: "feature",
        desc: "Set crates have a second look, Deck: a dark, compact crate like DJ software, with one tight line per track, square key chips and the time leading each moment. Switch between Studio and Deck from the set's filters (on phones, from the set's status line); your pick stays on this device. Everything works the same in both, and switching doesn't stop the video.",
      },
    ],
  },
  {
    version: "1.30.0",
    date: "12/20/26",
    changes: [
      {
        type: "feature",
        desc: "Set crates with a YouTube video now play it right in the crate: pinned beside the list on wide screens and on top on phones. Click any time in the set to jump the video there. Follow keeps the moment playing in view, lit up with its key on a Camelot wheel, and Up next shows the moments coming with their keys and key changes.",
      },
      {
        type: "improvement",
        desc: "One sound at a time: playing a track pauses the set's video (Resume video picks it back up), and starting the video pauses the Spotify or SoundCloud player. The video picks up where you left it on each device, and a video that can't play outside YouTube opens there at the time you click.",
      },
      {
        type: "bugfix",
        desc: "Set crates now show the key change into a moment after a SoundCloud track too.",
      },
    ],
  },
  {
    version: "1.29.2",
    date: "12/20/26",
    changes: [
      {
        type: "bugfix",
        desc: "The Spotify player no longer gets stuck on \"Authentication failed\" after KeyTrack sits open for a while or reopens with an old sign-in. It now gets a fresh token before connecting, and if Spotify still turns one down it reconnects on its own.",
      },
    ],
  },
  {
    version: "1.29.1",
    date: "12/19/26",
    changes: [
      {
        type: "bugfix",
        desc: "In light mode, a field's label no longer turns white and disappears while you type in it, as in Set Search's Paste tracklist and Rename dialogs.",
      },
    ],
  },
  {
    version: "1.29.0",
    date: "12/19/26",
    changes: [
      {
        type: "feature",
        desc: "Set Search: paste a DJ set's tracklist, with its YouTube link if it has one, and KeyTrack finds every track on Spotify or SoundCloud and saves the set as its own crate, in the order it was played. Every \"w/\" layer gets its own row under the track it was mixed with, repeat plays stay in, and IDs and tracks it can't find keep their place.",
      },
      {
        type: "feature",
        desc: "Set crates work like any crate (search, key, BPM, year and energy filters, sorting, harmonic matches and playback) plus Set order, Unique for first plays only, and Check and Not found for tracks that need a look. Times, key changes between moments, live edits and stage notes show in the list, under a key-colored map of the whole set.",
      },
      {
        type: "improvement",
        desc: "Matching keeps going while you use the rest of KeyTrack. If Spotify's limit is reached, the set pauses and Resume picks up where it stopped.",
      },
    ],
  },
  {
    version: "1.28.1",
    date: "12/16/26",
    changes: [
      {
        type: "improvement",
        desc: "DiscoSearch links artists once for your account: the review queue and what's been checked follow you to every device, so opening DiscoSearch on your phone doesn't start over.",
      },
      {
        type: "improvement",
        desc: "SoundCloud name search for unlinked artists keeps going where the last run stopped, 150 new artists at a time, and a long linking run picks up where it left off if the tab closes.",
      },
    ],
  },
  {
    version: "1.28.0",
    date: "12/16/26",
    changes: [
      {
        type: "feature",
        desc: "DiscoSearch: every artist credited in your playlists — the Spotify playlists you own or collaborate on, Liked Songs, and your SoundCloud playlists, likes and reposts — grouped by genre with your favorites on top. Search by name, genre or subgenre, and select artists across genres to open them together.",
      },
      {
        type: "feature",
        desc: "Open an artist for their whole discography from Spotify and SoundCloud in one crate: albums, singles and features plus every SoundCloud upload. Tracks are tagged Original, Remix, VIP, Flip, Bootleg, Edit, Extended or Mashup and checked against your library, and other producers' edits and bootlegs of the artist are one toggle away.",
      },
      {
        type: "feature",
        desc: "Spotify artists link to their SoundCloud accounts on their own when MusicBrainz, Wikidata, their SoundCloud profile or a recording in both libraries confirms it. Anything less certain waits in a quick review queue, and you can paste a profile, search SoundCloud, or mark an artist as not on SoundCloud.",
      },
      {
        type: "feature",
        desc: "Star artists to follow their new releases: the newest leads DiscoSearch, the rest line up in a timeline, and the sidebar shows how many are waiting.",
      },
      {
        type: "feature",
        desc: "Artist names in any crate open that artist's discography.",
      },
      {
        type: "improvement",
        desc: "SoundCloud analysis pauses at 90% of the day's stream allowance until you resume it, and DiscoSearch crates show how much of today's allowance is used.",
      },
      {
        type: "improvement",
        desc: "No more sideways scrolling on phones: crate tables fit the screen, pagination wraps onto a second line, and crate filters start collapsed on phones as intended.",
      },
      {
        type: "bugfix",
        desc: "Tracks added from Recommendations now show up in the open crate right away instead of after changing a filter.",
      },
    ],
  },
  {
    version: "1.27.0",
    date: "08/08/26",
    changes: [
      {
        type: "feature",
        desc: "Artwork Explorer: browse every cover in your library as a visual reference board. Each playlist opens as an album of its covers, or flatten every playlist into one view. Full-view shows the artwork large with its colour palette — click any swatch to copy the hex.",
      },
      {
        type: "feature",
        desc: "Covers are analyzed for colour and mood right in your browser, so you can filter by vibe — dark, neon, pastel, monochrome, minimal, high-contrast, warm, cool — and sort by brightness, hue or saturation.",
      },
      {
        type: "feature",
        desc: "Search your artwork by what's actually in it (\"foggy neon city at night\") and point at any cover to find visually similar ones. Also filter by genre, pulled from each artist.",
      },
      {
        type: "feature",
        desc: "Save covers to named mood boards to collect references for a specific release.",
      },
      {
        type: "improvement",
        desc: "One tile per album rather than per track, so a 12-track EP shows its cover once instead of twelve times, and an album saved to several playlists appears once in the flattened view.",
      },
    ],
  },
  {
    version: "1.26.0",
    date: "06/10/26",
    changes: [
      {
        type: "improvement",
        desc: "Trimmed the top bar: removed the duplicate Set Builder and dark-mode buttons (Sets lives in the nav, dark mode in the account menu) so the slim Now Playing control sits cleanly at the right next to your avatar.",
      },
    ],
  },
  {
    version: "1.25.0",
    date: "06/10/26",
    changes: [
      {
        type: "improvement",
        desc: "Home redesign: the two oversized hero cards are gone, replaced by a left sidebar (Library, Key Calculator, Sets, Favorites, Hidden crates) and a reworked top bar — the KeyTrack logo now sits on the left, with quick Set Builder (count badge), dark-mode, and account/avatar actions on the right.",
      },
      {
        type: "improvement",
        desc: "Crates now display as cover-art tiles in a responsive grid (the artwork is the card), with the Liked Songs crate as the first tile and a new Favorites view to pin starred crates.",
      },
      {
        type: "improvement",
        desc: "Polished the library controls: the search bar is now a clean floating rounded field (renamed 'Search Crates'), and the Sort / Filter dropdowns were restyled as icon buttons matching the Folders button.",
      },
      {
        type: "improvement",
        desc: "Crates and Folders are now a tab toggle at the top of the Library. The old 'Search all crates' button is gone — instead tap a crate to select it (or 'Select all') and hit 'Open (N)' to open them as one combined view; opening a big selection can be cancelled by clicking outside the loader.",
      },
      {
        type: "improvement",
        desc: "Each crate tile now has an 'Open' button (bottom-right) to dig into just that crate, while tapping anywhere else on the tile selects it; a 'Clear (N)' button next to 'Select all' deselects everything. On phones the sidebar nav moved into a tidy hamburger drawer instead of a cramped scrolling row.",
      },
      {
        type: "improvement",
        desc: "Now Playing moved out of the account drawer: it's a slim control with a refresh button in the top bar on desktop, and lives in the hamburger drawer on mobile. The account drawer no longer duplicates Sets / Hidden crates (those live in the nav).",
      },
      {
        type: "bugfix",
        desc: "The Key Calculator can now be closed on mobile — it opens full-screen there and previously had no close button (or backdrop) to dismiss it.",
      },
      {
        type: "improvement",
        desc: "Sleeker motion + breathing room: crate tiles stagger in when the library opens, the Crates/Folders content crossfades on tab switch, the select checkbox and favorite star pop when toggled, the 'Open (N)' count bumps as it changes, and folders expand/collapse more smoothly. The library controls also got more spacing, and each tile's track-count chip is pinned to a consistent height regardless of description length.",
      },
      {
        type: "bugfix",
        desc: "Crate descriptions no longer show raw HTML — Spotify's embedded tags/entities (e.g. <a href=\"spotify:genre:...\">) are now stripped and decoded into clean text.",
      },
    ],
  },
  {
    version: "1.24.0",
    date: "06/10/26",
    changes: [
      {
        type: "improvement",
        desc: "Library layout refresh: the crate library now uses the full page width and lays crates out in a responsive two-per-row grid on desktop instead of one sparse full-width row each, and the 'Sort crates by' / tag-genre filter controls were restyled as clean outlined dropdowns.",
      },
    ],
  },
  {
    version: "1.23.0",
    date: "06/10/26",
    changes: [
      {
        type: "feature",
        desc: "Sortable columns: click any of the Track, Artist, Key, BPM, Released, or Energy column headers to sort by it, and click again to flip between ascending and descending. The 'Sort by' dropdown and the header arrows stay in sync, and tracks missing key/BPM data always fall to the bottom.",
      },
    ],
  },
  {
    version: "1.22.0",
    date: "06/09/26",
    changes: [
      {
        type: "feature",
        desc: "Smarter recommendations: suggested tracks are now ranked by harmonic + BPM compatibility to a seed key. If you've anchored a track, suggestions mix around that exact key; otherwise a random seed track is chosen so each refresh explores a different corner of the crate. Each suggestion shows a colored Camelot chip and a '✓ mixes' badge when it's a clean transition from the seed.",
      },
    ],
  },
  {
    version: "1.21.0",
    date: "06/09/26",
    changes: [
      {
        type: "feature",
        desc: "Energy & vibe: a new Energy column (colored meter per track), sort by Energy / Danceability / Valence, an Energy filter (Chill / Medium / Hype), and average energy/dance/valence in the Crate DNA summary.",
      },
    ],
  },
  {
    version: "1.20.0",
    date: "06/09/26",
    changes: [
      {
        type: "feature",
        desc: "Crate DNA: a 'Show Crate DNA' panel in each playlist with the key distribution (Camelot bars), a BPM histogram, and a summary (track count, BPM range, dominant key, major/minor split) \u2014 a quick read on a crate's character.",
      },
    ],
  },
  {
    version: "1.19.0",
    date: "06/09/26",
    changes: [
      {
        type: "feature",
        desc: "Removed the manual chord-progression feature. Accurate chord detection isn't available for Spotify tracks (the API exposes no chords and the audio is DRM-protected), and the manual entry was unused \u2014 so the track-row chord editor is gone for a cleaner table.",
      },
    ],
  },
  {
    version: "1.18.0",
    date: "06/09/26",
    changes: [
      {
        type: "feature",
        desc: "Your Spotify Liked Songs now appear as a crate at the top of the library \u2014 open it to analyze keys/BPM, filter, sort, and add tracks to a set just like any playlist.",
      },
    ],
  },
  {
    version: "1.17.0",
    date: "06/09/26",
    changes: [
      {
        type: "feature",
        desc: "Select specific crates (checkbox on each) to scope the cross-search \u2014 the 'Search all crates' button becomes 'Search selected (N)' and only searches those. With none selected it still searches all (non-hidden) crates.",
      },
    ],
  },
  {
    version: "1.16.0",
    date: "06/09/26",
    changes: [
      {
        type: "feature",
        desc: "Each track now shows its release month/year, with a new 'Released' column. Sort a playlist by newest/oldest release, and filter by a release-year range.",
      },
    ],
  },
  {
    version: "1.15.0",
    date: "06/09/26",
    changes: [
      {
        type: "feature",
        desc: "Folders: organize your crates into your own folders. Toggle the Folders view to see collapsible folders plus an 'Unfiled' root for crates you haven't filed. Create, rename, and delete folders, and assign a crate to a folder from its organize menu.",
      },
    ],
  },
  {
    version: "1.14.0",
    date: "06/09/26",
    changes: [
      {
        type: "feature",
        desc: "Tag crates with your own labels and assign genres (multiple per crate), shown as chips on each crate. Filter the library by any tag or genre.",
      },
    ],
  },
  {
    version: "1.13.0",
    date: "06/09/26",
    changes: [
      {
        type: "feature",
        desc: "Favorite crates (★) to pin them to the top of your library, and Hide crates to tuck them away — hidden crates don't appear in the library or in 'Search all crates', and are managed from a new 'Hidden crates' item in the menu.",
      },
    ],
  },
  {
    version: "1.12.0",
    date: "06/09/26",
    changes: [
      {
        type: "feature",
        desc: "The crate library now sorts (by name, track count, or owner) and paginates, so large libraries render a page at a time instead of all at once.",
      },
    ],
  },
  {
    version: "1.11.0",
    date: "06/09/26",
    changes: [
      {
        type: "feature",
        desc: "Search all crates: load every playlist's tracks into one view and search/filter across your whole library by key, BPM, and text — then add any result straight to your set. (Loads with a progress indicator.)",
      },
    ],
  },
  {
    version: "1.10.0",
    date: "06/09/26",
    changes: [
      {
        type: "feature",
        desc: "Save, load, update, and delete your sets — name a set and it's stored to your account, so you can pick up a build later. Saved sets keep each track's key/BPM, so loading one doesn't need to refetch from Spotify.",
      },
    ],
  },
  {
    version: "1.9.0",
    date: "06/09/26",
    changes: [
      {
        type: "feature",
        desc: "The Set Builder now spans playlists — add tracks from any crate into one shared set and reach it from the menu (or the Set button in a playlist). Each track keeps its own key/BPM, so transitions still validate across playlists.",
      },
    ],
  },
  {
    version: "1.8.0",
    date: "06/09/26",
    changes: [
      {
        type: "feature",
        desc: "Set Builder: add tracks to an ordered set with the + on each row, then reorder them (drag on desktop, up/down on mobile). Each transition is checked for harmonic key compatibility and BPM jump, with clashes flagged.",
      },
      {
        type: "feature",
        desc: "Set Builder lets you set the BPM-jump threshold that counts as a rough transition, and shows a running count of clashes.",
      },
    ],
  },
  {
    version: "1.7.1",
    date: "06/09/26",
    changes: [
      {
        type: "bugfix",
        desc: "Performance: playlist rows are now memoized, so the big track table no longer re-renders when unrelated things change (e.g. opening a dialog) — the app feels snappier on large crates.",
      },
    ],
  },
  {
    version: "1.7.0",
    date: "06/09/26",
    changes: [
      {
        type: "feature",
        desc: "New key filter as a mobile-friendly bottom sheet: a piano for Musical notation (pick notes + Major/Minor), an interactive Camelot wheel for Camelot, and an Open-key wheel for Open — with the familiar Mixed In Key colors.",
      },
      {
        type: "feature",
        desc: "Added a 'Combined wheel' picker style (a setting) showing Camelot codes and musical keys together on one wheel.",
      },
      {
        type: "feature",
        desc: "Key selections now carry across notations — pick D Major on the piano and it stays selected as 10B on the wheel; switching notation no longer clears your filter.",
      },
      {
        type: "feature",
        desc: "Collapsed the Musical / Camelot / Open key columns into a single Key column whose notation follows the Notation selector, for a cleaner, less cluttered table.",
      },
      {
        type: "feature",
        desc: "Removed the redundant Quality filter — major/minor is now built into every key picker.",
      },
      {
        type: "bugfix",
        desc: "Opening a playlist crate now shows a clear 'Loading crate…' indicator (plus a spinner on the card you clicked), and never gets stuck if a request fails.",
      },
      {
        type: "bugfix",
        desc: "Opening the Playlist Library now shows a loading spinner on the tile while your playlists are fetched.",
      },
      {
        type: "feature",
        desc: "Revamped the Key Calculator into an interactive Camelot wheel — tap any key to see it in all three notations (Musical / Camelot / Open) at once, plus its harmonic matches.",
      },
    ],
  },
  {
    version: "1.6.0",
    date: "06/09/26",
    changes: [
      {
        type: "feature",
        desc: "Redesigned the app: a proper landing page with a clear 'Log in with Spotify' button and feature highlights, and a clean dashboard with action tiles once you're in.",
      },
      {
        type: "feature",
        desc: "Added a light/dark theme toggle (your choice is remembered).",
      },
      {
        type: "feature",
        desc: "Tucked the secondary controls into a slide-out menu (theme, changelog, logout) to keep the top bar clean on desktop and mobile.",
      },
      {
        type: "feature",
        desc: "Current Song is now a compact widget in the slide-out menu — quick to reach without taking over the screen.",
      },
      {
        type: "feature",
        desc: "The Key Calculator is now available without logging in; Current Song and Playlist Library are clearly gated behind Spotify login.",
      },
    ],
  },
  {
    version: "1.5.1",
    date: "06/09/26",
    changes: [
      {
        type: "bugfix",
        desc: "Fixed local-development Spotify login — Spotify now rejects http://localhost as an insecure redirect URI, so local auth uses the 127.0.0.1 loopback address.",
      },
      {
        type: "bugfix",
        desc: "Developer experience: the local backend now loads Spotify credentials from a gitignored .env file, so they no longer need to be passed on every start.",
      },
    ],
  },
  {
    version: "1.5.0",
    date: "06/09/26",
    changes: [
      {
        type: "feature",
        desc: "Harmonic mixing: click any track's key to highlight every harmonically compatible track in the playlist (same key, adjacent on the Camelot wheel, or relative major/minor) and dim the rest.",
      },
      {
        type: "feature",
        desc: "Color-coded keys — each key is now shown as a colored Camelot-wheel chip for faster at-a-glance scanning.",
      },
    ],
  },
  {
    version: "1.4.0",
    date: "06/09/26",
    changes: [
      {
        type: "feature",
        desc: "Removed the unfinished SoundCloud integration to streamline the app around Spotify.",
      },
      {
        type: "bugfix",
        desc: "Removed exposed SoundCloud API credentials that were hardcoded in the client bundle.",
      },
    ],
  },
  {
    version: "1.3.0",
    date: "06/09/26",
    changes: [
      {
        type: "feature",
        desc: "Spotify sessions now refresh automatically in the background — no more hourly 'session expired' interruptions or forced re-logins.",
      },
      {
        type: "bugfix",
        desc: "Wired up the previously-unused token refresh flow: access tokens renew ~5 minutes before expiry and on app load if stale, and the player keeps working seamlessly across refreshes.",
      },
    ],
  },
  {
    version: "1.2.0",
    date: "11/15/25",
    changes: [
      {
        type: "feature",
        desc: "Added persistent Spotify player at app level - player now remains visible and functional across playlist changes",
      },
      {
        type: "bugfix",
        desc: "Fixed 'Device not found' error when switching between playlists by moving player to app component level",
      },
      {
        type: "feature",
        desc: "Upgraded to React 18 and react-scripts 5 for improved performance and modern JavaScript support",
      },
    ],
  },
  {
    version: "1.1.0",
    date: "10/14/22",
    changes: [
      {
        type: "feature",
        desc: "Added search functionality to playlists library",
      },
      {
        type: "bugfix",
        desc: "Fixed handling undefined playlist image url when rendering playlist library",
      },
    ],
  },
  {
    version: "1.0.9",
    date: "03/10/22",
    changes: [
      {
        type: "feature",
        desc: "Added magnify slider on hover for Spotify Web player",
      },
      {
        type: "bugfix",
        desc: "Re-wrote logic to fetch all user playlists when fetching, not just the first 50",
      },
    ],
  },
  {
    version: "1.0.8",
    date: "01/14/22",
    changes: [
      {
        type: "feature",
        desc: "Added ability to save user-inputted chord progressions on Playlist songs",
      },
      {
        type: "bugfix",
        desc: "Fixed logout not behaving like a logout, and added session expiry dialog to make clear that session has expired",
      },
    ],
  },
  {
    version: "1.0.7",
    date: "12/15/21",
    changes: [
      {
        type: "feature",
        desc: "Added filtering by key, quality, and BPM to Playlist",
      },
      {
        type: "bugfix",
        desc: "Fixed positioning of changelog and version chips",
      },
    ],
  },
  {
    version: "1.0.6",
    date: "01/05/21",
    changes: [
      {
        type: "feature",
        desc: "Added version numbering and changelog.",
      },
    ],
  },
  {
    version: "1.0.5",
    date: "12/14/20",
    changes: [
      {
        type: "bugfix",
        desc: "Changed fullscreen display of playlist to stretch for XL (1920w) screens.",
      },
      {
        type: "bugfix",
        desc: "Fixed layout of player in relation to table.",
      },
      {
        type: "feature",
        desc: "Added Spotify web player so individual tracks can be played.",
      },
    ],
  },
  {
    version: "1.0.4",
    date: "10/25/20",
    changes: [
      {
        type: "bugfix",
        desc: "Fixed bug where null tracks in playlist would crash application.",
      },
    ],
  },
];

export default changelog;
