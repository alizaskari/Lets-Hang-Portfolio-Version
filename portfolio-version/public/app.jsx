const { useState, useEffect } = React;

function App() {
  const [api,     setApi]     = useState({ status: "checking" });
  const [db,      setDb]      = useState({ status: "checking" });
  const [auth,    setAuth]    = useState({ status: "checking", user: null });
  const [details, setDetails] = useState("");
  const [genre, setGenre] = useState("");
  const [movies, setMovies] = useState([]);
  const [moviesLoading, setMoviesLoading] = useState(false);
  const [nowPlaying, setNowPlaying] = useState([]);
  const [nowPlayingLoading, setNowPlayingLoading] = useState(false);

  useEffect(() => {
    runChecks();
  }, []);

  async function runChecks() {
    setApi({ status: "checking" });
    setDb({ status: "checking" });
    setAuth({ status: "checking", user: null });
    setDetails("");

    try {
      const res  = await fetch("/up");
      const data = await res.json();
      setApi({ status: data.status === "up" ? "up" : "down" });
      setDetails(p => p + `API: ${JSON.stringify(data)}\n`);
    } catch (e) {
      setApi({ status: "down" });
      setDetails(p => p + `API error: ${e.message}\n`);
    }

    try {
      const res  = await fetch("/db-test");
      const data = await res.json();
      setDb({ status: data.ok ? "ok" : "failed" });
      setDetails(p => p + `DB: ${JSON.stringify(data)}\n`);
    } catch (e) {
      setDb({ status: "failed" });
      setDetails(p => p + `DB error: ${e.message}\n`);
    }

    try {
      const res = await fetch("/api/me", { credentials: "include" });
      if (!res.ok) {
        setAuth({ status: "logged out", user: null });
        setDetails(p => p + `AUTH: not logged in\n`);
        return;
      }
      const data = await res.json();
      setAuth({ status: data.loggedIn ? "logged in" : "logged out", user: data.user || null });
      setDetails(p => p + `AUTH: ${JSON.stringify(data)}\n`);
    } catch (e) {
      setAuth({ status: "error", user: null });
      setDetails(p => p + `AUTH error: ${e.message}\n`);
    }
  }

  function loginWithGoogle() {
    window.location.href = "/auth/google";
  }

  async function logout() {
    try {
      await fetch("/auth/logout", { method: "POST", credentials: "include" });
    } catch (e) {
      setDetails(p => p + `Logout error: ${e.message}\n`);
    }
    await runChecks();
  }

  // // For run_movie_rec_sys.sh button
  // const fetchMovies = async () => {
  //   setMoviesLoading(true);
  //   try {
  //     await fetch('/api/start-mv', { method: 'POST' });
  //     const res = await fetch('/api/movie-recs', {
  //       method: 'POST',
  //       headers: { 'Content-Type': 'application/json' },
  //       body: JSON.stringify({ genre }),  // genre from your state
  //     });
  //     const data = await res.json();
  //     setMovies(data);
  //   } finally {
  //     await fetch('/api/stop-mv', { method: 'POST' });
  //     setMoviesLoading(false);
  //   }
  // };
  
  // // For run_api_movie_rec_sys.sh button
  // const fetchNowPlaying = async () => {
  //   setNowPlayingLoading(true);
  //   try {
  //     await fetch('/api/start-api-mv', { method: 'POST' });
  //     await new Promise(resolve => setTimeout(resolve, 3000)); // wait 3s for Flask to start
  //     const res = await fetch('/api/now-playing-movie-recs', { method: 'POST' });
  //     const data = await res.json();
  //     setNowPlaying(data);
  //   } finally {
  //     await fetch('/api/stop-api-mv', { method: 'POST' });
  //     setNowPlayingLoading(false);
  //   }
  // };

  return (
    <Homepage
      api={api}
      db={db}
      auth={auth}
      details={details}
      onLogin={loginWithGoogle}
      onLogout={logout}
      onRefresh={runChecks}
      genre={genre}
      setGenre={setGenre}
      movies={movies}
      moviesLoading={moviesLoading}
      onFetchMovies={fetchMovies}
      nowPlaying={nowPlaying}
      nowPlayingLoading={nowPlayingLoading}
      onFetchNowPlaying={fetchNowPlaying}
    />
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);