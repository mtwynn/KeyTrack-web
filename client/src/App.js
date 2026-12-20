import React from 'react';
import Axios from 'axios';
import './App.css';

import Spotify from 'spotify-web-api-js';
import {
  AppBar,
  Avatar,
  Badge,
  Box,
  Button,
  Card,
  CardActionArea,
  Chip,
  CircularProgress,
  Container,
  CssBaseline,
  Divider,
  Drawer,
  Grid,
  Hidden,
  IconButton,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  MenuItem,
  Paper,
  Popover,
  Select,
  Slider,
  Switch,
  Toolbar,
  Typography,
} from '@material-ui/core';
import { ThemeProvider } from '@material-ui/core/styles';

import {
  Album,
  Brightness4,
  Brightness7,
  Build,
  Cloud,
  ExitToApp,
  GraphicEq,
  LibraryMusic,
  Menu as MenuIcon,
  MusicNote,
  PlaylistPlay,
  QueueMusic,
  Receipt,
  SettingsApplications,
  Star,
  Tune,
  VisibilityOff,
  PhotoLibrary,
  VolumeDown,
  VolumeOff,
  VolumeUp,
} from '@material-ui/icons';
import FadeIn from 'react-fade-in';

import changelog from './changelog.js';
import CurrentSong from './components/CurrentSong/CurrentSong';
import PLLibrary from './components/PLLibrary/PLLibrary';
import SetBuilder from './components/PLLibrary/SetBuilder';
import KeyCalculator from './utils/KeyCalculator';
import SpotifyPlayer, { ERROR_TYPE, STATUS, TYPE } from 'react-spotify-web-playback';
import SpotifyIcon from './components/SpotifyIcon';
import ArtworkExplorer from './components/ArtworkExplorer/ArtworkExplorer';
import DiscoSearch from './components/DiscoSearch/DiscoSearch';
import { DiscoProvider } from './components/DiscoSearch/DiscoContext';
import { DiscoCrateHost } from './components/DiscoSearch/DiscoCrate';
import { DiscoReviewHost } from './components/DiscoSearch/ReviewQueue';
import DiscoNavIcon from './components/DiscoSearch/DiscoNavIcon';
import SetSearch from './components/SetSearch/SetSearch';
import { SetSearchProvider } from './components/SetSearch/SetSearchContext';
import { repairArtworkCacheDamage } from './utils/artworkIndex';
import { spotifyRetry } from './utils/spotifyLimiter';
import { makeTokenSource } from './utils/spotifyToken';
import { scWidgetSrc, scTrackUrl, loadScWidgetApi } from './utils/soundcloudCrates';
import { ScAnalysisProvider } from './components/SoundCloud/ScAnalysis';
import { LOADER_STYLES } from './components/PLLibrary/LoaderArt';
import { makeAppTheme, THEME_STORAGE_KEY } from './theme';

// Utils
import {
  getHashParams,
  saveSpotifyHashParams,
  getSoundcloudParams,
  saveSoundcloudParams,
  clearSoundcloudParams,
} from './utils/utils';

const spotifyWebApi = new Spotify();

let isProduction = process.env.NODE_ENV === 'production';

// Backend base. Defaults to Heroku for a production build and the local Express
// server for `npm start`, but REACT_APP_BACKEND overrides it. Pointing a local
// dev server at the deployed backend lets you sign in with Spotify without
// holding your own SPOTIFY_ID/SPOTIFY_SECRET locally, and without registering a
// localhost redirect URI on the Spotify app — the OAuth round-trip still uses
// the backend's own registered callback; only the final hop comes back here.
const backendBase =
  process.env.REACT_APP_BACKEND ||
  (isProduction ? 'https://key-track2.herokuapp.com' : 'http://127.0.0.1:8888');

// Ask the backend to hand the tokens back to whichever origin actually started
// the sign-in, so a local dev server gets them at localhost:3000 instead of the
// deployed Netlify app. The backend only honours allowlisted origins.
const returnTo = encodeURIComponent(window.location.origin);

let spotifyLoginEndpoint = `${backendBase}/spotify/login?return_to=${returnTo}`;

let refreshTokenEndpoint = `${backendBase}/refresh_token`;

// Backend base for the SoundCloud OAuth + proxy routes.
let soundcloudBackend = backendBase;
let soundcloudLoginEndpoint = `${backendBase}/soundcloud/login?return_to=${returnTo}`;

// DiscoSearch's lookups (SoundCloud accounts, MusicBrainz, Wikidata). Defaults
// to the same backend; REACT_APP_DISCO_API lets a local dev server try new
// routes on a local backend while sign-in still goes through the deployed one.
const discoApi = process.env.REACT_APP_DISCO_API || backendBase;

// Refresh the access token this many ms before it actually expires, so API
// calls never hit a window where the token is dead.
const REFRESH_LEAD_MS = 5 * 60 * 1000;

// Persisted choice of crate-loading spinner ("crate loaders").
const LOADER_KEY = 'keytrack_loader_style';

// Brand wordmark with the "Key" in Spotify green.
const Wordmark = ({ variant, style }) => (
  <Typography variant={variant} style={{ fontWeight: 800, ...style }}>
    <span style={{ color: '#1ED760' }}>Key</span>Track
  </Typography>
);

// Stable style objects so the player isn't handed new props every render.
const PLAYER_WRAP_STYLE = {
  position: 'fixed',
  bottom: 0,
  left: 0,
  width: '100vw',
  zIndex: 9999,
};
const PLAYER_STYLES = {
  activeColor: '#1ED760',
  loaderColor: '#1ED760',
  sliderColor: '#1ED760',
};
// The SoundCloud bar sits on TOP of the (always-mounted) Spotify player.
const SC_PLAYER_WRAP_STYLE = { ...PLAYER_WRAP_STYLE, zIndex: 10000 };

// Blur whatever has focus before opening a focus-untrapped dialog (the ones
// with disableEnforceFocus: Key Calculator, Set Builder, Key-filter picker).
// Otherwise the trigger button keeps focus while MUI aria-hides #root around
// it, which Chrome flags: "Blocked aria-hidden on an element because its
// descendant retained focus." Blurring first moves focus to <body>, outside
// the aria-hidden subtree, so the warning never fires.
const blurActive = () => {
  const el = document.activeElement;
  if (el && typeof el.blur === 'function') el.blur();
};

// Memoized so the Spotify Web Playback player only re-renders (and never
// reconnects) when its own props change — not on every unrelated App re-render
// like opening a drawer or dialog. A new `generation` starts a new player.
const BottomPlayer = React.memo(({ token, getOAuthToken, callback, generation, uris, play }) => (
  <div id="kt-sp-player" style={PLAYER_WRAP_STYLE}>
    <SpotifyPlayer
      key={generation}
      token={token}
      getOAuthToken={getOAuthToken}
      callback={callback}
      uris={uris}
      styles={PLAYER_STYLES}
      play={play}
      showSaveIcon={true}
      magnifySliderOnHover={true}
    />
  </div>
));

// SoundCloud playback reuses the same bottom player-bar slot via SoundCloud's
// sanctioned Widget API: ONE persistent iframe (the CLASSIC compact player,
// whose full-width waveform is the play/pause/scrub/seek surface) driven
// imperatively by widget.load() when the track changes — no per-track iframe
// re-mount/reload. The only thing we add is a volume control (the widget has
// none): a speaker icon OVERLAID on the player's top-right cluster (we can't
// inject into the cross-origin iframe, but we can position over it), clear of
// the waveform + logo. Shown instead of the Spotify player while a SC track is
// active (one source plays at a time); no explicit close (see render).
const SC_VOLUME_KEY = 'keytrack_sc_volume';
const ScBottomPlayer = ({ track, pauseSignal, onPlay }) => {
  const iframeRef = React.useRef(null);
  const widgetRef = React.useRef(null);
  // The currently-loaded track URL, seeded to the mount track (which the iframe
  // `src` autoplays) so the swap effect doesn't reload it.
  const loadedUrlRef = React.useRef(scTrackUrl(track));
  // Stable initial iframe src so React never rewrites it (that would re-mount).
  const initialSrcRef = React.useRef(scWidgetSrc(track, { visual: false }));
  // Latest track/volume for use inside async widget callbacks (avoid stale closures).
  const trackRef = React.useRef(track);
  trackRef.current = track;
  const [volume, setVolume] = React.useState(() => {
    const v = parseInt(window.localStorage.getItem(SC_VOLUME_KEY), 10);
    return Number.isFinite(v) ? v : 80;
  });
  const volumeRef = React.useRef(volume);
  volumeRef.current = volume;
  const onPlayRef = React.useRef(onPlay);
  onPlayRef.current = onPlay;
  // Volume popover anchor (the speaker icon). Click → vertical slider above it.
  const [volAnchor, setVolAnchor] = React.useState(null);
  const VolIcon = volume === 0 ? VolumeOff : volume < 50 ? VolumeDown : VolumeUp;

  // Attach the Widget API to the iframe once. On READY, sync volume; if the
  // track changed before the widget was ready (rare race), load the latest.
  React.useEffect(() => {
    let cancelled = false;
    loadScWidgetApi()
      .then(() => {
        if (cancelled || !window.SC || !iframeRef.current) return;
        const w = window.SC.Widget(iframeRef.current);
        widgetRef.current = w;
        // Tell App it started (a set's video pauses).
        w.bind(window.SC.Widget.Events.PLAY, () => {
          if (onPlayRef.current) onPlayRef.current();
        });
        w.bind(window.SC.Widget.Events.READY, () => {
          w.setVolume(volumeRef.current);
          const current = scTrackUrl(trackRef.current);
          if (loadedUrlRef.current !== current) {
            loadedUrlRef.current = current;
            w.load(current, {
              auto_play: true,
              visual: false,
              show_comments: false,
              color: '#ff5500',
              callback: () => w.setVolume(volumeRef.current),
            });
          }
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      widgetRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pause when App asks (a set's video started playing); not on mount.
  const mountPause = React.useRef(pauseSignal);
  React.useEffect(() => {
    if (pauseSignal !== mountPause.current && widgetRef.current) widgetRef.current.pause();
  }, [pauseSignal]);

  // Swap tracks imperatively (no iframe re-mount) when the prop changes.
  React.useEffect(() => {
    const w = widgetRef.current;
    if (!w || !track) return;
    const url = scTrackUrl(track);
    if (loadedUrlRef.current === url) return;
    loadedUrlRef.current = url;
    w.load(url, {
      auto_play: true,
      visual: false,
      show_comments: false,
      color: '#ff5500',
      callback: () => w.setVolume(volumeRef.current),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track]);

  // Push volume changes to the widget + persist for next session.
  React.useEffect(() => {
    if (widgetRef.current) widgetRef.current.setVolume(volume);
    window.localStorage.setItem(SC_VOLUME_KEY, String(volume));
  }, [volume]);

  return (
    <div id="kt-sc-player" style={SC_PLAYER_WRAP_STYLE}>
      <div style={{ position: 'relative', backgroundColor: '#fff', lineHeight: 0 }}>
        <iframe
          ref={iframeRef}
          title="SoundCloud player"
          width="100%"
          height="120"
          scrolling="no"
          frameBorder="no"
          allow="autoplay"
          src={initialSrcRef.current}
          style={{ border: 0, display: 'block' }}
        />
        {/* We can't inject into the cross-origin player iframe, but we CAN
            overlay our own element on top of it. Sit the volume icon in the
            player's own top-right control cluster (by the like/download
            buttons) — clear of both the waveform scrub strip below and the
            SoundCloud logo above. Click pops a vertical slider above it. */}
        <IconButton
          onClick={(e) => setVolAnchor(e.currentTarget)}
          title="Volume"
          aria-label="volume"
          style={{
            position: 'absolute',
            top: 28,
            right: 65,
            width: 25,
            height: 22,
            padding: 0,
            backgroundColor: '#fff',
            border: '1px solid rgba(0,0,0,0.12)',
            borderRadius: 4,
            color: '#333',
          }}
        >
          <VolIcon style={{ fontSize: 16 }} />
        </IconButton>
        <Popover
          open={Boolean(volAnchor)}
          anchorEl={volAnchor}
          onClose={() => setVolAnchor(null)}
          anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
          transformOrigin={{ vertical: 'bottom', horizontal: 'center' }}
          disableScrollLock
          // Above the player bar (z 10000), else the slider's lower half hides
          // behind it and you can't drag volume down.
          style={{ zIndex: 11000 }}
          PaperProps={{
            style: {
              height: 120,
              padding: '12px 4px',
              display: 'flex',
              justifyContent: 'center',
              overflow: 'visible',
            },
          }}
        >
          <Slider
            orientation="vertical"
            value={volume}
            onChange={(e, v) => setVolume(v)}
            min={0}
            max={100}
            aria-label="SoundCloud volume"
            style={{ color: '#ff5500' }}
          />
        </Popover>
      </div>
    </div>
  );
};

class App extends React.Component {
  constructor(props) {
    super(props);

    // TODO move this to different component lifecycle
    const spotifyParams = getHashParams('spotify', isProduction);
    const soundcloudParams = getSoundcloudParams(isProduction);

    this.state = {
      // The live Spotify access token. Everything downstream reads this — the
      // Web Playback SDK, playlist/library fetches — so it is seeded straight
      // from the stored/returned credentials rather than being set only after
      // the /v1/me bootstrap below resolves.
      access_token: spotifyParams.access_token || '',
      // Measured height of whichever bottom player is visible (0 = none), so
      // overlays that sit above it (key-filter sheet, Key Calculator, analysis
      // indicator) clear it exactly — no magic numbers, no gap, no overlap.
      playerHeight: 0,
      openChangelog: false,
      showKeyCalculator: false,
      drawerOpen: false,
      navDrawerOpen: false,
      loadingPlaylists: false,
      showHiddenCrates: false,
      // Artwork Explorer: browse every cover in the library as a visual
      // reference board. Lazily mounted — it does real work on open.
      showArtwork: false,
      // DiscoSearch: every artist in your playlists and their discographies.
      showDisco: false,
      // Set Search: DJ sets turned into crates, in the order they were played.
      showSetSearch: false,
      // Library view filter driven by the "Favorites" sidebar item.
      favoritesOnly: false,
      // KeyTrack setting: hide likely DJ sets/mixes (>~6min) from SoundCloud
      // crate views. Persisted; default off.
      disableScSets:
        window.localStorage.getItem('keytrack_disable_sc_sets') === 'true',
      // Crate-loading spinner style (defaults to the CDJ).
      loaderStyle: window.localStorage.getItem(LOADER_KEY) || 'cdj',
      // App-level set so it spans playlists. Entries are { item, key }.
      set: [],
      setOpen: false,
      themeMode:
        window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark'
          ? 'dark'
          : 'light',
      spotify: {
        loggedIn: spotifyParams.access_token ? true : false,
        nowPlaying: {
          name: 'Nothing currently playing',
          image: null,
        },
        user_id: '',
        access_token: '',
        user_name: '',
        showPlaylists: false,
        pllibrary: null,
        showSessionExpiryDialog: false,
      },
      player: {
        uris: [],
        isPlaying: false,
      },
      // Bumped to start a new Spotify player after an authentication error.
      spotifyPlayerKey: 0,
      // Ticks each time Spotify or SoundCloud starts playing, so a set's
      // video pauses (one sound at a time).
      appAudioStarts: 0,
      // Ticks to pause the SoundCloud bar (a set's video started playing).
      scPauseSignal: 0,
      // The SoundCloud track currently in the bottom player bar (null = the
      // Spotify player owns the bar instead). One source plays at a time.
      scNowPlaying: null,
      // SoundCloud connection (separate source; tokens managed like Spotify's).
      soundcloud: {
        connected: !!soundcloudParams.access_token,
        access_token: soundcloudParams.access_token || '',
        refresh_token: soundcloudParams.refresh_token || '',
        expires_at: soundcloudParams.expires_at || null,
      },
    };

    this.connectSoundcloud = this.connectSoundcloud.bind(this);
    this.disconnectSoundcloud = this.disconnectSoundcloud.bind(this);
    this.refreshSoundcloudToken = this.refreshSoundcloudToken.bind(this);
    this.scheduleSoundcloudRefresh = this.scheduleSoundcloudRefresh.bind(this);
    this.toggleDisableScSets = this.toggleDisableScSets.bind(this);
    this.setLoaderStyle = this.setLoaderStyle.bind(this);
    this.getUserPlaylists = this.getUserPlaylists.bind(this);
    this.openKeyCalculator = this.openKeyCalculator.bind(this);
    this.toggleTheme = this.toggleTheme.bind(this);
    this.addToSet = this.addToSet.bind(this);
    this.removeFromSet = this.removeFromSet.bind(this);
    this.reorderSet = this.reorderSet.bind(this);
    this.clearSet = this.clearSet.bind(this);
    this.openSet = this.openSet.bind(this);
    this.loadSet = this.loadSet.bind(this);
    this.openHiddenCrates = this.openHiddenCrates.bind(this);
    this.exitHidden = this.exitHidden.bind(this);
    this.openLibrary = this.openLibrary.bind(this);
    this.openFavorites = this.openFavorites.bind(this);
    this.openArtworkExplorer = this.openArtworkExplorer.bind(this);
    this.openDiscoSearch = this.openDiscoSearch.bind(this);
    this.openSetSearch = this.openSetSearch.bind(this);
    this.updatePlayer = this.updatePlayer.bind(this);
    this.playSoundcloudTrack = this.playSoundcloudTrack.bind(this);
    this.refreshAccessToken = this.refreshAccessToken.bind(this);
    this.scheduleTokenRefresh = this.scheduleTokenRefresh.bind(this);
    this.spotifyPlayerToken = this.spotifyPlayerToken.bind(this);
    this.handleSpotifyPlayer = this.handleSpotifyPlayer.bind(this);
    this.pauseAppAudio = this.pauseAppAudio.bind(this);
    this.noteAppAudioStart = this.noteAppAudioStart.bind(this);
    this.spotifyPlaying = false;
    this.spotifyTokens = makeTokenSource({
      read: () => getHashParams('spotify', isProduction),
      refresh: () => this.requestAccessToken(),
    });
    this.playerRecoveries = 0;

    if (spotifyParams.access_token) {
      spotifyWebApi.setAccessToken(spotifyParams.access_token);

      // Bootstrap the user profile. The token is sent as an Authorization
      // header: Spotify no longer accepts `?access_token=`, so the old
      // query-string form always came back 401 and — because the failure was
      // swallowed below — left this.state.access_token unset, which handed the
      // Web Playback SDK and every playlist fetch an undefined token.
      Axios.get('https://api.spotify.com/v1/me', {
        headers: { Authorization: `Bearer ${spotifyParams.access_token}` },
      })
        .then((user) => {
          this.setState({
            user_id: user.data.id,
            user_name: user.data.display_name,
          });
        })
        // A stale token here is expected on reload; componentDidMount will
        // refresh it and re-bootstrap the user, so swallow the 401 quietly.
        .catch(() => {});
    } else {
      console.error(
        'Could not get a spotify access token. Received spotify params from server: ',
        spotifyParams
      );
    }
  }

  componentDidMount() {
    // Heal any crate-cache entries damaged by an earlier build before the
    // Library can read them. One pass, then it flags itself and never reruns.
    repairArtworkCacheDamage().then((n) => {
      if (n) console.info(`[keytrack] repaired ${n} cached crate(s)`);
    });
    if (this.state.spotify.loggedIn) {
      this.scheduleTokenRefresh();
    }
    // SoundCloud access tokens expire (~1h) and its refresh tokens are
    // single-use, so keep the session alive proactively instead of waiting for
    // a 401 (by which point a parallel-request 401 storm can burn the token).
    if (this.state.soundcloud.connected) {
      this.scheduleSoundcloudRefresh();
    }
    this.observePlayers();
  }

  componentWillUnmount() {
    clearTimeout(this.refreshTimer);
    clearTimeout(this.scRefreshTimer);
    if (this.playerRO) this.playerRO.disconnect();
  }

  componentDidUpdate(prevProps, prevState) {
    // Re-measure whenever the visible player changes (SC ↔ Spotify ↔ none).
    if (
      prevState.scNowPlaying !== this.state.scNowPlaying ||
      prevState.spotify.loggedIn !== this.state.spotify.loggedIn
    ) {
      this.observePlayers();
    }
  }

  // The bottom player bars are NOT a fixed height (Spotify is library-driven;
  // the SoundCloud iframe is 120px), so MEASURE whichever is visible and feed
  // its height to anything that must sit just above it. The ResizeObserver also
  // catches the Spotify bar growing as it finishes connecting.
  observePlayers() {
    if (typeof ResizeObserver !== 'undefined' && !this.playerRO) {
      this.playerRO = new ResizeObserver(() => this.measurePlayer());
    }
    if (this.playerRO) {
      this.playerRO.disconnect();
      ['kt-sc-player', 'kt-sp-player'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) this.playerRO.observe(el);
      });
    }
    this.measurePlayer();
  }

  measurePlayer() {
    const el = this.state.scNowPlaying
      ? document.getElementById('kt-sc-player')
      : this.state.spotify.loggedIn
      ? document.getElementById('kt-sp-player')
      : null;
    const h = el ? el.offsetHeight : 0;
    if (h !== this.state.playerHeight) this.setState({ playerHeight: h });
  }

  // Schedule a background token refresh shortly before the current token
  // expires. Re-arms itself after every refresh so the session stays alive
  // indefinitely without the user ever logging in again.
  scheduleTokenRefresh() {
    const params = getHashParams('spotify', isProduction);
    const expiresAt = params.expires_at;

    clearTimeout(this.refreshTimer);

    // No expiry recorded (e.g. a session from before this feature shipped) or
    // already within the lead window: refresh right now.
    if (!expiresAt || expiresAt - Date.now() <= REFRESH_LEAD_MS) {
      this.refreshAccessToken();
      return;
    }

    this.refreshTimer = setTimeout(
      this.refreshAccessToken,
      expiresAt - Date.now() - REFRESH_LEAD_MS
    );
  }

  // Exchange the stored refresh token for a fresh access token. Every refresh
  // goes through here, so the timer, a retry and the player never refresh at
  // once (Spotify may rotate the refresh token each time it's used).
  refreshAccessToken() {
    return this.spotifyTokens.refresh();
  }

  // The refresh itself: update the Spotify client, player, and persisted
  // credentials, then reschedule.
  async requestAccessToken() {
    const params = getHashParams('spotify', isProduction);
    if (!params.refresh_token) {
      return;
    }

    try {
      const { data } = await Axios.get(refreshTokenEndpoint, {
        params: { refresh_token: params.refresh_token },
      });

      const access_token = data.access_token;
      const expires_in = data.expires_in || 3600;
      const updated = {
        access_token,
        // Spotify may rotate the refresh token; keep the old one otherwise.
        refresh_token: data.refresh_token || params.refresh_token,
        expires_at: Date.now() + expires_in * 1000,
      };
      saveSpotifyHashParams(updated);
      this._refreshRetried = false;

      spotifyWebApi.setAccessToken(access_token);
      this.setState({ access_token, showSessionExpiryDialog: false });

      // Ensure the user is bootstrapped — covers the case where the initial
      // load happened with an already-expired token.
      if (!this.state.user_id) {
        const user = await Axios.get('https://api.spotify.com/v1/me', {
          headers: { Authorization: `Bearer ${access_token}` },
        });
        this.setState({
          user_id: user.data.id,
          user_name: user.data.display_name,
        });
      }

      this.scheduleTokenRefresh();
    } catch (error) {
      const status = error && error.response && error.response.status;
      const reason =
        error && error.response && error.response.data && error.response.data.error;

      // A *rejected* refresh token comes back as invalid_grant / 400 / 401.
      // Starting July 20, 2026 Spotify expires user refresh tokens after six
      // months, so this is the normal end-of-life path (also covers a revoked
      // token). Per Spotify's guidance we must DISCARD the dead token — clear it
      // so no reload reuses it — and send the user back through sign-in.
      const tokenRejected =
        reason === 'invalid_grant' || status === 400 || status === 401;
      if (tokenRejected) {
        saveSpotifyHashParams({ access_token: '', refresh_token: '' });
        this._refreshRetried = false;
        this.setState({ showSessionExpiryDialog: true });
        return;
      }

      // Otherwise it's transient (network blip, backend 5xx) and the token is
      // probably still valid. Don't force a re-login on a hiccup: retry once
      // shortly, and only fall back to the dialog if that retry also fails.
      console.error('Spotify token refresh failed', error);
      if (!this._refreshRetried) {
        this._refreshRetried = true;
        clearTimeout(this.refreshTimer);
        this.refreshTimer = setTimeout(this.refreshAccessToken, 30 * 1000);
      } else {
        this._refreshRetried = false;
        this.setState({ showSessionExpiryDialog: true });
      }
    }
  }

  // The Web Playback SDK asks for a token when it connects and again when its
  // token expires. Hand it one with time left, refreshed first if needed: the
  // token in state can already be expired (the page just opened, the laptop
  // slept), and Spotify answers that with "Authentication failed".
  spotifyPlayerToken(callback) {
    this.spotifyTokens
      .get()
      .catch(() => getHashParams('spotify', isProduction).access_token)
      .then(callback);
  }

  // After an authentication error the player stays dead, even once a new token
  // arrives, so get a fresh token and start a new player: at most twice in a
  // row, so a token Spotify keeps rejecting can't loop.
  handleSpotifyPlayer(state) {
    if (state.status === STATUS.READY) this.playerRecoveries = 0;
    // Keep the play flag in step with the player (its own buttons change it
    // too), and note when Spotify starts so a set's video can pause.
    if (state.type === TYPE.PLAYER) {
      const playing = !!state.isPlaying;
      if (playing && !this.spotifyPlaying) this.noteAppAudioStart();
      this.spotifyPlaying = playing;
      if (playing !== this.state.player.isPlaying) {
        this.setState((s) => ({ player: { ...s.player, isPlaying: playing } }));
      }
    }
    if (
      state.type !== TYPE.STATUS ||
      state.status !== STATUS.ERROR ||
      state.errorType !== ERROR_TYPE.AUTHENTICATION ||
      this.playerRecoveries >= 2
    ) {
      return;
    }
    this.playerRecoveries += 1;
    this.spotifyTokens
      .get(true)
      .catch(() => {})
      .then(() =>
        this.setState((s) => ({
          spotifyPlayerKey: s.spotifyPlayerKey + 1,
          // The old player stopped; don't start the new one mid-track.
          player: { ...s.player, isPlaying: false },
        }))
      );
  }

  // Silence KeyTrack's players: a set's video started playing.
  pauseAppAudio() {
    this.setState((s) => ({
      player: { ...s.player, isPlaying: false },
      scPauseSignal: s.scPauseSignal + 1,
    }));
  }

  noteAppAudioStart() {
    this.setState((s) => ({ appAudioStarts: s.appAudioStarts + 1 }));
  }

  async getUserPlaylists() {
    // Toggle closed if already open.
    if (this.state.showPlaylists) {
      this.setState({ showPlaylists: false });
      return;
    }

    this.setState({ loadingPlaylists: true });
    try {
      let allPlaylists = [];
      let offset = 50;
      let response = await spotifyWebApi.getUserPlaylists(this.state.user_id, {
        limit: 50,
        offset: 0,
      });
      allPlaylists = response.items;

      let next = response.next;
      while (next !== null) {
        let nextGroup = await spotifyWebApi.getUserPlaylists(
          this.state.user_id,
          {
            limit: 50,
            offset: offset,
          }
        );
        allPlaylists = allPlaylists.concat(nextGroup.items);
        next = nextGroup.next;
        offset += 50;
      }

      this.setState({
        showPlaylists: true,
        showHiddenCrates: false,
        favoritesOnly: false,
        pllibrary: allPlaylists,
      });
    } catch (error) {
      console.error('Failed to load playlists', error);
    } finally {
      this.setState({ loadingPlaylists: false });
    }
  }

  openKeyCalculator() {
    blurActive();
    this.setState({
      showKeyCalculator: !this.state.showKeyCalculator,
    });
  }

  // --- App-level set builder (spans playlists) ---
  addToSet(item, key) {
    this.setState((state) =>
      state.set.some((e) => e.item.track.id === item.track.id)
        ? null
        : { set: [...state.set, { item, key }] }
    );
  }

  removeFromSet(index) {
    this.setState((state) => ({
      set: state.set.filter((_, i) => i !== index),
    }));
  }

  reorderSet(from, to) {
    this.setState((state) => {
      if (to < 0 || to >= state.set.length) return null;
      const next = [...state.set];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return { set: next };
    });
  }

  clearSet() {
    this.setState({ set: [] });
  }

  openSet() {
    blurActive();
    this.setState({ setOpen: true });
  }

  // Replace the current set with a loaded saved set.
  loadSet(entries) {
    blurActive();
    this.setState({ set: entries, setOpen: true });
  }

  // Open the library showing only hidden crates (reached from the menu).
  async openHiddenCrates() {
    this.setState({ drawerOpen: false });
    if (!this.state.pllibrary) {
      await this.getUserPlaylists();
    }
    this.setState({
      showHiddenCrates: true,
      favoritesOnly: false,
      showArtwork: false,
      showDisco: false,
      showSetSearch: false,
    });
  }

  exitHidden() {
    this.setState({ showHiddenCrates: false });
  }

  // Sidebar "Artwork Explorer". Needs the playlist list, so it loads the
  // library first exactly like Favorites/Hidden do.
  async openArtworkExplorer() {
    this.setState({ drawerOpen: false, navDrawerOpen: false });
    if (!this.state.pllibrary) {
      await this.getUserPlaylists();
    }
    this.setState({
      showArtwork: true,
      showDisco: false,
      showSetSearch: false,
      showPlaylists: false,
      showHiddenCrates: false,
      favoritesOnly: false,
    });
  }

  // Sidebar "DiscoSearch". Builds its artist index from the playlist list, so
  // it loads the library first like Artwork Explorer does.
  async openDiscoSearch() {
    this.setState({ drawerOpen: false, navDrawerOpen: false });
    if (!this.state.pllibrary) {
      await this.getUserPlaylists();
    }
    this.setState({
      showDisco: true,
      showSetSearch: false,
      showArtwork: false,
      showPlaylists: false,
      showHiddenCrates: false,
      favoritesOnly: false,
    });
  }

  // Sidebar "Set Search". Its crates don't come from the library, so it opens
  // without loading it.
  openSetSearch() {
    this.setState({
      drawerOpen: false,
      navDrawerOpen: false,
      showSetSearch: true,
      showDisco: false,
      showArtwork: false,
      showPlaylists: false,
      showHiddenCrates: false,
      favoritesOnly: false,
    });
  }

  // --- SoundCloud connection ---
  // Kick off the OAuth round-trip. Because SoundCloud allows a single redirect
  // URI (registered to the backend), the handshake goes through the backend and
  // returns here with sc_* params, which getSoundcloudParams() picks up on load.
  connectSoundcloud() {
    window.location.href = soundcloudLoginEndpoint;
  }

  disconnectSoundcloud() {
    clearTimeout(this.scRefreshTimer);
    clearSoundcloudParams();
    this.setState({
      soundcloud: {
        connected: false,
        access_token: '',
        refresh_token: '',
        expires_at: null,
      },
    });
  }

  // Schedule a background SoundCloud token refresh shortly before the current
  // token expires, re-arming after each refresh so the session stays alive
  // without the user reconnecting (mirrors scheduleTokenRefresh for Spotify).
  // Reads from localStorage rather than state so it sees the freshly-saved
  // token right after a refresh, before setState has flushed.
  scheduleSoundcloudRefresh() {
    const params = getSoundcloudParams(isProduction);
    clearTimeout(this.scRefreshTimer);
    if (!params.refresh_token) return; // nothing to refresh with

    const expiresAt = params.expires_at;
    // No expiry recorded (older session) or already within the lead window:
    // refresh right now.
    if (!expiresAt || expiresAt - Date.now() <= REFRESH_LEAD_MS) {
      this.refreshSoundcloudToken();
      return;
    }
    this.scRefreshTimer = setTimeout(
      this.refreshSoundcloudToken,
      expiresAt - Date.now() - REFRESH_LEAD_MS
    );
  }

  // Exchange the (single-use) refresh token for a fresh access token, persist
  // the rotated refresh token, and return the new access token (or null).
  //
  // Single-flight: SoundCloud refresh tokens rotate — spending one invalidates
  // the previous, and reusing a spent token can invalidate the whole token
  // family (forcing a reconnect). The library load fires several requests in
  // parallel, so an expired access token makes them all 401 at once; without
  // this guard each would POST the SAME single-use refresh token and all but
  // one would fail. Concurrent callers share one in-flight refresh instead.
  refreshSoundcloudToken() {
    if (this.scRefreshPromise) return this.scRefreshPromise;
    this.scRefreshPromise = this.doRefreshSoundcloudToken().finally(() => {
      this.scRefreshPromise = null;
    });
    return this.scRefreshPromise;
  }

  async doRefreshSoundcloudToken() {
    const { refresh_token } = this.state.soundcloud;
    if (!refresh_token) return null;
    try {
      const res = await Axios.get(
        soundcloudBackend +
          '/soundcloud/refresh_token?refresh_token=' +
          encodeURIComponent(refresh_token)
      );
      const next = {
        access_token: res.data.access_token,
        refresh_token: res.data.refresh_token || refresh_token,
        expires_at: res.data.expires_in
          ? Date.now() + Number(res.data.expires_in) * 1000
          : null,
      };
      saveSoundcloudParams(next);
      this.setState({ soundcloud: { connected: true, ...next } });
      this.scheduleSoundcloudRefresh(); // re-arm before the new token expires
      return next.access_token;
    } catch (e) {
      console.error('SoundCloud token refresh failed', e);
      return null;
    }
  }

  // KeyTrack setting: hide likely DJ sets/mixes from SoundCloud crate views.
  toggleDisableScSets() {
    this.setState((s) => {
      const next = !s.disableScSets;
      window.localStorage.setItem(
        'keytrack_disable_sc_sets',
        next ? 'true' : 'false'
      );
      return { disableScSets: next };
    });
  }

  // Persist + apply the crate-loading spinner style.
  setLoaderStyle(key) {
    window.localStorage.setItem(LOADER_KEY, key);
    this.setState({ loaderStyle: key });
  }

  // Sidebar "Library": always lands on the full crate list (loading on first
  // open). Unlike the old toggle tile, navigating here never closes the view.
  async openLibrary() {
    this.setState({ drawerOpen: false });
    if (!this.state.pllibrary) {
      await this.getUserPlaylists();
    }
    this.setState({
      showPlaylists: true,
      favoritesOnly: false,
      showHiddenCrates: false,
      showArtwork: false,
      showDisco: false,
      showSetSearch: false,
    });
  }

  // Sidebar "Favorites": the library scoped to favorited crates.
  async openFavorites() {
    this.setState({ drawerOpen: false });
    if (!this.state.pllibrary) {
      await this.getUserPlaylists();
    }
    this.setState({
      showPlaylists: true,
      favoritesOnly: true,
      showHiddenCrates: false,
      showArtwork: false,
      showDisco: false,
      showSetSearch: false,
    });
  }

  toggleTheme() {
    const themeMode = this.state.themeMode === 'dark' ? 'light' : 'dark';
    window.localStorage.setItem(THEME_STORAGE_KEY, themeMode);
    this.setState({ themeMode });
  }

  updatePlayer(uris, isPlaying) {
    this.setState({
      player: {
        uris: uris,
        isPlaying: isPlaying,
      },
      // Playing a Spotify track hands the bottom bar back to the Spotify player.
      scNowPlaying: null,
    });
  }

  // Play a SoundCloud track in the shared bottom bar (swaps out the Spotify
  // player, which stops it — one source at a time). Also mark Spotify paused so
  // closing the SC player returns to a paused Spotify bar, not an auto-resume.
  playSoundcloudTrack(track) {
    this.setState((s) => ({
      scNowPlaying: track,
      player: { ...s.player, isPlaying: false },
    }));
  }

  handleCloseChangelog() {
    this.setState({
      openChangelog: false,
    });
  }

  handleCloseSessionExpiryDialog() {
    this.setState({
      showSessionExpiryDialog: false,
    });
  }

  handleLogout() {
    this.setState({
      spotify: {
        loggedIn: false,
        nowPlaying: {
          name: 'Nothing currently playing',
          image: null,
        },
        user_id: '',
        access_token: '',
        user_name: '',
        showPlaylists: false,
        pllibrary: null,
      },
      showKeyCalculator: false,
    });

    window.location.href = window.location.origin;
    localStorage.removeItem('spotify_hash_params');
  }

  // A small feature callout used on the landing hero.
  renderHighlight(icon, label, sub) {
    return (
      <Grid item xs={4}>
        {icon}
        <Typography variant="subtitle2" style={{ fontWeight: 700 }}>
          {label}
        </Typography>
        <Typography variant="caption" color="textSecondary">
          {sub}
        </Typography>
      </Grid>
    );
  }

  // An action tile in the logged-in dashboard.
  renderTile(icon, label, sub, onClick, active, always, loading) {
    return (
      <Grid item xs={12} sm={4}>
        <Card
          elevation={active ? 6 : 1}
          style={{
            height: '100%',
            border: active ? '2px solid #1ED760' : '2px solid transparent',
          }}
        >
          <CardActionArea
            onClick={onClick}
            disabled={loading}
            style={{ padding: '22px 12px', textAlign: 'center', height: '100%' }}
          >
            {loading ? (
              <CircularProgress size={40} style={{ color: '#1ED760' }} />
            ) : (
              icon
            )}
            <Typography
              variant="subtitle1"
              style={{ fontWeight: 700, marginTop: 6 }}
            >
              {loading ? 'Loading…' : label}
            </Typography>
            <Typography variant="caption" color="textSecondary">
              {sub}
            </Typography>
            {always && (
              <div>
                <Chip
                  size="small"
                  label="No login needed"
                  style={{ marginTop: 8 }}
                />
              </div>
            )}
          </CardActionArea>
        </Card>
      </Grid>
    );
  }

  renderFooter(version) {
    return (
      <Box style={{ textAlign: 'center', padding: '20px 0' }}>
        <Typography variant="overline" color="textSecondary">
          Powered by Spotify · Made by Tam Nguyen · {version}
        </Typography>
        <div>
          <Button
            size="small"
            color="primary"
            startIcon={<Receipt />}
            onClick={() => this.setState({ openChangelog: true })}
          >
            Changelog
          </Button>
        </div>
      </Box>
    );
  }

  // Logged-out landing: hero with value prop, login CTA, and the always-on
  // Key Calculator.
  renderLanding(themeToggle, version) {
    const iconStyle = { fontSize: 30, color: '#1ED760' };
    return (
      <>
        <div style={{ position: 'absolute', top: 12, right: 12 }}>
          {themeToggle}
        </div>
        <FadeIn transitionDuration={800}>
          <Container maxWidth="sm">
            <Box
              style={{
                minHeight: '86vh',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                gap: 22,
              }}
            >
              <Wordmark variant="h2" style={{ letterSpacing: '-1px' }} />
              <Typography
                variant="h6"
                color="textSecondary"
                style={{ maxWidth: 360 }}
              >
                Find keys &amp; BPMs, mix in harmony, and build your sets.
              </Typography>

              <Grid
                container
                spacing={2}
                style={{ maxWidth: 420, margin: '4px 0' }}
              >
                {this.renderHighlight(
                  <GraphicEq style={iconStyle} />,
                  'Harmonic mixing',
                  'Camelot-wheel matches'
                )}
                {this.renderHighlight(
                  <MusicNote style={iconStyle} />,
                  'Key & BPM',
                  'Instant track analysis'
                )}
                {this.renderHighlight(
                  <LibraryMusic style={iconStyle} />,
                  'Crate analysis',
                  'Sort & filter playlists'
                )}
              </Grid>

              <Button
                variant="contained"
                color="primary"
                size="large"
                startIcon={<SpotifyIcon />}
                style={{ borderRadius: 28, padding: '10px 28px', fontWeight: 700 }}
                onClick={() => {
                  window.location.href = spotifyLoginEndpoint;
                }}
              >
                Log in with Spotify
              </Button>
              <Button
                variant="outlined"
                size="large"
                style={{ borderRadius: 28 }}
                onClick={this.openKeyCalculator}
              >
                Open Key Calculator
              </Button>
              <Typography variant="caption" color="textSecondary">
                No account needed for the Key Calculator
              </Typography>
            </Box>
            {this.renderFooter(version)}
          </Container>
        </FadeIn>
      </>
    );
  }

  // Logged-in dashboard: a top bar (wordmark left + quick actions right) and a
  // left sidebar that navigates between Library, Key Calculator, Sets,
  // Favorites and Hidden crates. Account/Current Song still live in the drawer.
  renderHome(version) {
    const userInitial = this.state.user_name
      ? this.state.user_name.charAt(0).toUpperCase()
      : '?';

    const navItems = [
      {
        key: 'library',
        icon: <LibraryMusic />,
        label: 'Library',
        onClick: this.openLibrary,
        active:
          this.state.showPlaylists &&
          !this.state.favoritesOnly &&
          !this.state.showHiddenCrates,
      },
      {
        key: 'disco',
        icon: <DiscoNavIcon />,
        label: 'DiscoSearch',
        onClick: this.openDiscoSearch,
        active: this.state.showDisco,
      },
      {
        key: 'setsearch',
        icon: <PlaylistPlay />,
        label: 'Set Search',
        onClick: this.openSetSearch,
        active: this.state.showSetSearch,
      },
      {
        key: 'keycalc',
        icon: <Tune />,
        label: 'Key Calculator',
        onClick: this.openKeyCalculator,
        active: this.state.showKeyCalculator,
      },
      {
        key: 'sets',
        icon: <QueueMusic />,
        label: 'Sets',
        onClick: this.openSet,
        badge: this.state.set.length || null,
      },
      {
        key: 'favorites',
        icon: <Star />,
        label: 'Favorites',
        onClick: this.openFavorites,
        active: this.state.showPlaylists && this.state.favoritesOnly,
      },
      {
        key: 'hidden',
        icon: <VisibilityOff />,
        label: 'Hidden crates',
        onClick: this.openHiddenCrates,
        active: this.state.showHiddenCrates,
      },
      {
        key: 'artwork',
        icon: <PhotoLibrary />,
        label: 'Artwork Explorer',
        onClick: this.openArtworkExplorer,
        active: this.state.showArtwork,
      },
    ];

    // Shared between the persistent desktop sidebar and the mobile nav drawer.
    // `afterClick` lets the mobile drawer close itself once an item is tapped.
    const renderNavList = (afterClick) => (
      <List component="nav" style={{ padding: 4 }}>
        {navItems.map((it) => (
          <ListItem
            button
            key={it.key}
            selected={!!it.active}
            onClick={() => {
              it.onClick();
              if (afterClick) afterClick();
            }}
            style={{ borderRadius: 8, marginBottom: 2 }}
          >
            <ListItemIcon
              style={{ minWidth: 40, color: it.active ? '#1ED760' : 'inherit' }}
            >
              {it.badge ? (
                <Badge badgeContent={it.badge} color="primary">
                  {it.icon}
                </Badge>
              ) : (
                it.icon
              )}
            </ListItemIcon>
            <ListItemText
              primary={it.label}
              primaryTypographyProps={{
                style: { fontWeight: it.active ? 700 : 500 },
              }}
            />
          </ListItem>
        ))}
        <Divider style={{ margin: '8px 0' }} />
        <ListItem
          button
          onClick={() => {
            this.setState({ openChangelog: true });
            if (afterClick) afterClick();
          }}
          style={{ borderRadius: 8 }}
        >
          <ListItemIcon style={{ minWidth: 40 }}>
            <Receipt />
          </ListItemIcon>
          <ListItemText primary="Changelog" secondary={version} />
        </ListItem>
      </List>
    );

    return (
      <>
        <AppBar position="static" color="default" elevation={1}>
          <Toolbar>
            <Hidden mdUp>
              <IconButton
                edge="start"
                color="inherit"
                onClick={() => this.setState({ navDrawerOpen: true })}
                title="Menu"
                aria-label="open navigation"
                style={{ marginRight: 4 }}
              >
                <MenuIcon />
              </IconButton>
            </Hidden>
            <Wordmark variant="h6" />
            <Box style={{ flexGrow: 1 }} />
            <Hidden smDown>
              <CurrentSong
                token={this.state.access_token}
                scTrack={this.state.scNowPlaying}
                compact
              />
            </Hidden>
            <IconButton
              edge="end"
              onClick={() => this.setState({ drawerOpen: true })}
              title="Account"
              aria-label="account"
              style={{ marginLeft: 8 }}
            >
              <Avatar
                style={{
                  width: 32,
                  height: 32,
                  fontSize: 15,
                  backgroundColor: '#1ED760',
                  color: '#fff',
                }}
              >
                {userInitial}
              </Avatar>
            </IconButton>
          </Toolbar>
        </AppBar>

        <Box
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 16,
            maxWidth: 1500,
            margin: '0 auto',
            padding: '16px 16px 130px',
          }}
        >
          <Hidden smDown>
            <Paper
              variant="outlined"
              style={{
                width: 220,
                flex: 'none',
                borderRadius: 12,
                position: 'sticky',
                top: 16,
              }}
            >
              {renderNavList()}
            </Paper>
          </Hidden>

          {/* Mobile: nav lives in a slide-out drawer (hamburger in the bar). */}
          <Drawer
            anchor="left"
            open={this.state.navDrawerOpen}
            onClose={() => this.setState({ navDrawerOpen: false })}
          >
            <Box
              style={{
                width: 270,
                paddingTop: 8,
                // Clear the fixed bottom Spotify player so Now Playing isn't
                // hidden behind it on mobile.
                paddingBottom: 110,
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                overflowY: 'auto',
              }}
              role="presentation"
            >
              <Box style={{ padding: '4px 16px 8px' }}>
                <Wordmark variant="h6" />
              </Box>
              <Divider />
              {renderNavList(() => this.setState({ navDrawerOpen: false }))}
              <Box style={{ marginTop: 'auto' }}>
                <Divider />
                <Box style={{ padding: 16 }}>
                  <CurrentSong
                    token={this.state.access_token}
                    scTrack={this.state.scNowPlaying}
                  />
                </Box>
              </Box>
            </Box>
          </Drawer>

          <Box style={{ flex: 1, minWidth: 0 }}>
            {this.state.showSetSearch ? (
              <SetSearch
                token={this.state.access_token}
                userId={this.state.user_id}
                updatePlayer={this.updatePlayer}
                onPlaySoundcloud={this.playSoundcloudTrack}
                onAddToSet={this.addToSet}
                onOpenSet={this.openSet}
                setCount={this.state.set.length}
                bottomInset={this.state.playerHeight}
                onPauseAppAudio={this.pauseAppAudio}
                appAudioStarts={this.state.appAudioStarts}
              />
            ) : this.state.showDisco ? (
              <DiscoSearch bottomInset={this.state.playerHeight} />
            ) : this.state.showArtwork ? (
              <ArtworkExplorer
                spotifyWebApi={spotifyWebApi}
                spotifyRetry={spotifyRetry}
                playlists={this.state.pllibrary || []}
                backendBase={backendBase}
                onExit={() => this.setState({ showArtwork: false })}
              />
            ) : this.state.showPlaylists ? (
              <FadeIn transitionDuration={400}>
                <PLLibrary
                  token={this.state.access_token}
                  pllibrary={this.state.pllibrary}
                  userId={this.state.user_id}
                  updatePlayer={this.updatePlayer}
                  onAddToSet={this.addToSet}
                  onOpenSet={this.openSet}
                  setCount={this.state.set.length}
                  loaderStyle={this.state.loaderStyle}
                  showHidden={this.state.showHiddenCrates}
                  onExitHidden={this.exitHidden}
                  favoritesOnly={this.state.favoritesOnly}
                  soundcloud={this.state.soundcloud}
                  soundcloudBackend={soundcloudBackend}
                  onRefreshSoundcloud={this.refreshSoundcloudToken}
                  hideSets={this.state.disableScSets}
                  onPlaySoundcloud={this.playSoundcloudTrack}
                  bottomInset={this.state.playerHeight}
                />
              </FadeIn>
            ) : (
              <Box style={{ textAlign: 'center', padding: '72px 20px' }}>
                <LibraryMusic style={{ fontSize: 56, color: '#1ED760' }} />
                <Typography
                  variant="h6"
                  style={{ marginTop: 12, fontWeight: 700 }}
                >
                  Welcome to KeyTrack
                </Typography>
                <Typography
                  variant="body2"
                  color="textSecondary"
                  style={{ maxWidth: 440, margin: '8px auto 20px' }}
                >
                  Open your Library to analyze crates by key, BPM and energy — or
                  jump straight into the Key Calculator.
                </Typography>
                <Button
                  variant="contained"
                  color="primary"
                  startIcon={<LibraryMusic />}
                  onClick={this.openLibrary}
                  disabled={this.state.loadingPlaylists}
                  style={{
                    borderRadius: 24,
                    textTransform: 'none',
                    fontWeight: 700,
                    marginRight: 8,
                  }}
                >
                  {this.state.loadingPlaylists ? 'Loading…' : 'Open Library'}
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<Tune />}
                  onClick={this.openKeyCalculator}
                  style={{ borderRadius: 24, textTransform: 'none' }}
                >
                  Key Calculator
                </Button>
              </Box>
            )}
          </Box>
        </Box>
      </>
    );
  }

  // Right-side slide-out (hamburger) drawer. Holds the compact Current Song
  // widget plus the secondary controls (theme, changelog, logout) that would
  // otherwise clutter the top bar. Same on desktop and mobile.
  renderDrawer(isDark, version) {
    const close = () => this.setState({ drawerOpen: false });
    return (
      <Drawer anchor="right" open={this.state.drawerOpen} onClose={close}>
        <Box
          role="presentation"
          style={{
            width: 300,
            maxWidth: '85vw',
            padding: 16,
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <Box
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              marginBottom: 12,
            }}
          >
            <Avatar style={{ backgroundColor: '#1ED760' }}>
              {this.state.user_name
                ? this.state.user_name.charAt(0).toUpperCase()
                : '?'}
            </Avatar>
            <div>
              <Typography variant="subtitle2" style={{ fontWeight: 700 }}>
                {this.state.user_name || 'Spotify user'}
              </Typography>
              <Typography variant="caption" color="textSecondary">
                Connected to Spotify
              </Typography>
            </div>
          </Box>

          <Divider />

          <List>
            <ListItem
              button
              onClick={
                this.state.soundcloud.connected
                  ? this.disconnectSoundcloud
                  : this.connectSoundcloud
              }
            >
              <ListItemIcon>
                <Cloud style={{ color: '#ff5500' }} />
              </ListItemIcon>
              <ListItemText
                primary={
                  this.state.soundcloud.connected
                    ? 'SoundCloud connected'
                    : 'Connect SoundCloud'
                }
                secondary={
                  this.state.soundcloud.connected ? 'Tap to disconnect' : null
                }
              />
            </ListItem>
            {this.state.soundcloud.connected && (
              <>
                <ListSubheader disableSticky>KeyTrack settings</ListSubheader>
                <ListItem>
                  <ListItemIcon>
                    <GraphicEq />
                  </ListItemIcon>
                  <ListItemText
                    primary="Disable Sets (SoundCloud)"
                    secondary="Hide long DJ sets/mixes from crates"
                  />
                  <Switch
                    edge="end"
                    color="primary"
                    checked={this.state.disableScSets}
                    onChange={this.toggleDisableScSets}
                  />
                </ListItem>
              </>
            )}
            <ListItem>
              <ListItemIcon>
                <Album />
              </ListItemIcon>
              <ListItemText
                primary="Crate loaders"
                secondary="Loading spinner style"
              />
              <Select
                value={this.state.loaderStyle}
                onChange={(e) => this.setLoaderStyle(e.target.value)}
                disableUnderline
                MenuProps={{ getContentAnchorEl: null }}
                style={{ minWidth: 110 }}
              >
                {LOADER_STYLES.map((s) => (
                  <MenuItem key={s.key} value={s.key}>
                    {s.label}
                  </MenuItem>
                ))}
              </Select>
            </ListItem>
            <ListItem>
              <ListItemIcon>
                {isDark ? <Brightness7 /> : <Brightness4 />}
              </ListItemIcon>
              <ListItemText primary="Dark mode" />
              <Switch
                edge="end"
                color="primary"
                checked={isDark}
                onChange={this.toggleTheme}
              />
            </ListItem>
            <ListItem
              button
              onClick={() =>
                this.setState({ openChangelog: true, drawerOpen: false })
              }
            >
              <ListItemIcon>
                <Receipt />
              </ListItemIcon>
              <ListItemText primary="Changelog" secondary={version} />
            </ListItem>
          </List>

          <Divider />

          <List>
            <ListItem button onClick={this.handleLogout.bind(this)}>
              <ListItemIcon>
                <ExitToApp />
              </ListItemIcon>
              <ListItemText primary="Logout" />
            </ListItem>
          </List>

          <Box style={{ marginTop: 'auto', textAlign: 'center', paddingTop: 12 }}>
            <Typography variant="caption" color="textSecondary">
              Powered by Spotify · Made by Tam Nguyen
            </Typography>
          </Box>
        </Box>
      </Drawer>
    );
  }

  render() {
    const theme = makeAppTheme(this.state.themeMode);
    const isDark = this.state.themeMode === 'dark';
    const loggedIn = this.state.spotify.loggedIn;
    const version = 'v' + changelog[0].version;

    const themeToggle = (
      <IconButton
        onClick={this.toggleTheme}
        color="inherit"
        title="Toggle dark mode"
        aria-label="toggle theme"
      >
        {isDark ? <Brightness7 /> : <Brightness4 />}
      </IconButton>
    );

    return (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <div className="App">
          {/* One app-level SoundCloud analysis queue + floating progress
              indicator, so analysis keeps running after a crate is closed. */}
          <ScAnalysisProvider
            token={this.state.soundcloud.access_token}
            connected={this.state.soundcloud.connected}
            backend={soundcloudBackend}
            onRefreshToken={this.refreshSoundcloudToken}
            playerInset={this.state.playerHeight}
          >
          <DiscoProvider
            spotifyWebApi={spotifyWebApi}
            spotifyRetry={spotifyRetry}
            playlists={this.state.pllibrary}
            userId={this.state.user_id}
            soundcloud={this.state.soundcloud}
            discoApi={discoApi}
            onRefreshSoundcloud={this.refreshSoundcloudToken}
            hideSets={this.state.disableScSets}
          >
          <SetSearchProvider
            spotifyWebApi={spotifyWebApi}
            spotifyRetry={spotifyRetry}
            userId={this.state.user_id}
            soundcloud={this.state.soundcloud}
            discoApi={discoApi}
            onRefreshSoundcloud={this.refreshSoundcloudToken}
          >
          {loggedIn ? (
            <>
              {this.renderHome(version)}
              {this.renderDrawer(isDark, version)}
            </>
          ) : (
            this.renderLanding(themeToggle, version)
          )}

          {this.state.showKeyCalculator && (
            <KeyCalculator
              open={this.state.showKeyCalculator}
              onClose={this.openKeyCalculator}
              bottomInset={this.state.playerHeight}
            />
          )}

          <Dialog
            fullWidth={true}
            maxWidth="md"
            open={this.state.openChangelog}
            onClose={this.handleCloseChangelog.bind(this)}
          >
            <DialogTitle>Changelog</DialogTitle>
            <DialogContent>
              {changelog.map((entry) => {
                return (
                  <DialogContentText key={entry.version} component="div">
                    <div>
                      <Typography variant="h6">v{entry.version}</Typography>
                      <Typography variant="button" color="textSecondary">
                        {entry.date}
                      </Typography>
                    </div>
                    <List dense={true}>
                      {entry.changes.map((element, idx) => {
                        return (
                          <ListItem key={idx}>
                            <ListItemIcon>
                              {element.type === 'bugfix' ? (
                                <Build />
                              ) : (
                                <SettingsApplications />
                              )}
                            </ListItemIcon>
                            <ListItemText primary={element.desc} />
                          </ListItem>
                        );
                      })}
                    </List>
                  </DialogContentText>
                );
              })}
            </DialogContent>

            <DialogActions>
              <Button
                onClick={this.handleCloseChangelog.bind(this)}
                color="primary"
              >
                Close
              </Button>
            </DialogActions>
          </Dialog>

          <Dialog maxWidth="md" open={this.state.showSessionExpiryDialog}>
            <DialogTitle>Oops!</DialogTitle>
            <DialogContent>
              We couldn't automatically refresh your Spotify session. Please log
              in again to continue.
            </DialogContent>
            <DialogActions>
              <Button onClick={this.handleLogout.bind(this)} variant="outlined">
                Logout
              </Button>
              <Button
                onClick={() => {
                  window.location.href = spotifyLoginEndpoint;
                }}
                color="primary"
                variant="contained"
              >
                Login
              </Button>
            </DialogActions>
          </Dialog>

          {/* App-level set builder, reachable from any crate or the drawer */}
          <SetBuilder
            open={this.state.setOpen}
            onClose={() => this.setState({ setOpen: false })}
            set={this.state.set}
            onReorder={this.reorderSet}
            onRemove={this.removeFromSet}
            onClear={this.clearSet}
            userId={this.state.user_id}
            onLoadSet={this.loadSet}
            updatePlayer={this.updatePlayer}
            onPlaySoundcloud={this.playSoundcloudTrack}
          />

          {/* The Spotify player stays mounted at all times — unmounting it
              tears down its Web Playback device ("Device not found"). While a
              SoundCloud track plays we HIDE it (display:none keeps the device
              alive) so it no longer peeks out behind the shorter SC widget;
              only the SC bar shows. Spotify is already paused on SC play. */}
          {loggedIn && (
            <div style={{ display: this.state.scNowPlaying ? 'none' : 'block' }}>
              <BottomPlayer
                token={this.state.access_token}
                getOAuthToken={this.spotifyPlayerToken}
                callback={this.handleSpotifyPlayer}
                generation={this.state.spotifyPlayerKey}
                uris={this.state.player.uris}
                play={this.state.player.isPlaying}
              />
            </div>
          )}
          {this.state.scNowPlaying && (
            // No explicit close: playing a Spotify track clears scNowPlaying
            // (updatePlayer), and playing another SC track just swaps.
            <ScBottomPlayer
              track={this.state.scNowPlaying}
              pauseSignal={this.state.scPauseSignal}
              onPlay={this.noteAppAudioStart}
            />
          )}

          {/* DiscoSearch crates and the link review queue open over any view,
              including a Library crate (artist names link to them). */}
          {loggedIn && (
            <DiscoCrateHost
              token={this.state.access_token}
              userId={this.state.user_id}
              updatePlayer={this.updatePlayer}
              onPlaySoundcloud={this.playSoundcloudTrack}
              onAddToSet={this.addToSet}
              onOpenSet={this.openSet}
              setCount={this.state.set.length}
              bottomInset={this.state.playerHeight}
              hideSets={this.state.disableScSets}
            />
          )}
          {loggedIn && <DiscoReviewHost />}
          </SetSearchProvider>
          </DiscoProvider>
          </ScAnalysisProvider>
        </div>
      </ThemeProvider>
    );
  }
}

export default App;
