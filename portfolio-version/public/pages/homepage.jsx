function Homepage({ api, db, auth, details, onLogin, onLogout, onRefresh,
                    genre, setGenre, movies, moviesLoading, onFetchMovies,
                    nowPlaying, nowPlayingLoading, onFetchNowPlaying }) {
  return (
    <>
      {/* nav */}
      <nav className="nav">
        <div className="nav-logo">Let's Hang</div>
      </nav>

      {/* hero */}
      <section className="hero">
        <div className="hero-video-wrap">
          <video className="hero-video" autoPlay muted loop playsInline>
            <source src="/assets/BonfireVideo.mp4" type="video/mp4" />
          </video>
        </div>
        <div className="hero-content">
          <h1 className="hero-title">Let's Hang<em>!</em></h1>
          <p className="hero-sub">Life is better with friends.</p>
        </div>
      </section>

      {/* movie recs section */}
      <section className="about-section">
        <div className="about-inner">
          <div className="about-text">
            <h2>Movie Recommendations</h2>

            {/* Genre-based recs */}
            <div style={{ display: "flex", gap: "8px", marginBottom: "12px" }}>
              <input
                value={genre}
                onChange={e => setGenre(e.target.value)}
                placeholder="Enter genre..."
              />
              <button
                className="btn-create"
                style={{ whiteSpace: "nowrap", flex: "none" }}
                onClick={onFetchMovies}
                disabled={moviesLoading}
              >
                {moviesLoading ? "Loading…" : "Get recs"}
              </button>
            </div>
            {movies?.movie_recs?.map((m, i) => (
              <div key={i}>{m.title} — {m.score}</div>
            ))}

            {/* Now playing recs */}
            <button
              className="btn-create"
              style={{ whiteSpace: "nowrap", flex: "none", marginTop: "12px" }}
              onClick={onFetchNowPlaying}
              disabled={nowPlayingLoading}
            >
              {nowPlayingLoading ? "Loading…" : "Get now playing recs"}
            </button>
            {nowPlaying?.movie_recs?.map((m, i) => (
              <div key={i}>{m.title} — {m.score}</div>
            ))}
          </div>
        </div>
      </section>

      {/* about section */}
      <section className="about-section" id="about">
        <div className="about-inner">
          <div className="about-text">
            <h2>About Us</h2>
            <p>
              Planning hangouts shouldn't be a group chat nightmare.
              Let's Hang makes it effortless to coordinate with your crew — 
              find a time, pick a place, and just show up.
            </p>
          </div>
        </div>
      </section>

      {/* footer */}
      <footer className="footer">
        <span className="footer-copy">
          Let's Hang · {new Date().getFullYear()}
        </span>
      </footer>
    </>
  );
}