import { collection, addDoc, setDoc, doc, getDoc, onSnapshot, query, orderBy, deleteDoc, where } from "firebase/firestore";
import { db, auth } from "./firebase.js";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "firebase/auth";

const { useState, useEffect, useRef, useCallback } = React;

const OMDB_API_KEY = "2bbd2794";
const OMDB_URL = `https://www.omdbapi.com/?apikey=${OMDB_API_KEY}`;

// Hook for debounce
function useDebounce(value, delay) {
  const [debouncedValue, setDebouncedValue] = useState(value);
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);
    return () => clearTimeout(handler);
  }, [value, delay]);
  return debouncedValue;
}

const NavBar = ({ currentView, setView, user, onSignOut }) => (
  <nav>
    <div className="logo" onClick={() => setView('home')}>🎬 Reelmark</div>
    <div className="nav-links">
      <a 
        className={`nav-link ${currentView === 'home' ? 'active' : ''}`} 
        onClick={() => setView('home')}
      >Home</a>
      <a 
        className={`nav-link ${currentView === 'watchlist' ? 'active' : ''}`} 
        onClick={() => setView('watchlist')}
      >My Watchlist</a>
    </div>
    {user && (
      <div className="user-actions">
        <span className="user-email">{user.email}</span>
        <button className="btn btn-secondary" onClick={onSignOut}>Sign Out</button>
      </div>
    )}
  </nav>
);

const SearchBar = ({ searchTerm, setSearchTerm }) => (
  <div className="search-container">
    <input 
      type="text" 
      className="search-input" 
      placeholder="Search for movies or TV shows..." 
      value={searchTerm}
      onChange={(e) => setSearchTerm(e.target.value)}
    />
  </div>
);

const AuthScreen = ({ onLogin, onSignup, authError }) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isCreating) {
      await onSignup(email, password);
    } else {
      await onLogin(email, password);
    }
  };

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <h2>{isCreating ? "Create an account" : "Sign in to Reelmark"}</h2>
        <p>Save your watchlist and reviews with a personal account.</p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <label>Email</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <label>Password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
          {authError && <div className="error">{authError}</div>}
          <button type="submit" className="btn">{isCreating ? "Create Account" : "Sign In"}</button>
        </form>
        <button className="btn btn-secondary auth-toggle" onClick={() => setIsCreating(!isCreating)}>
          {isCreating ? "Already have an account? Sign in" : "Create a new account"}
        </button>
      </div>
    </div>
  );
};

const MovieCard = ({ movie, onClick, actionButton, statusBadge }) => {
  return (
    <div className="movie-card" onClick={onClick}>
      <div className="poster-wrapper">
        {movie.Poster && movie.Poster !== "N/A" ? (
          <img src={movie.Poster} alt={movie.Title} className="poster-image" loading="lazy" />
        ) : (
          <div className="poster-placeholder">
            {movie.Title.substring(0, 2).toUpperCase()}
          </div>
        )}
        {statusBadge && (
          <div className={`status-badge ${statusBadge.toLowerCase()}`}>
            {statusBadge}
          </div>
        )}
      </div>
      <div className="card-info">
        <div>
          <h3 className="card-title">{movie.Title}</h3>
          <div className="card-meta">
            <span>{movie.Year}</span>
            <span className="badge">{movie.Type}</span>
          </div>
        </div>
        {actionButton && (
          <div onClick={(e) => e.stopPropagation()}>
            {actionButton}
          </div>
        )}
      </div>
    </div>
  );
};

const Home = ({ user, setView, setMovieId }) => {
  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [recentMovies, setRecentMovies] = useState([]);
  const [loadingRecent, setLoadingRecent] = useState(false);

  useEffect(() => {
    const fetchRecentMovies = async () => {
      setLoadingRecent(true);
      try {
        const currentYear = new Date().getFullYear();
        const res = await fetch(`${OMDB_URL}&s=movie&y=${currentYear}&type=movie`);
        const data = await res.json();
        if (data.Response === "True") {
          const withPosters = data.Search.filter(m => m.Poster && m.Poster !== "N/A");
          setRecentMovies(withPosters.length > 0 ? withPosters.slice(0, 8) : data.Search.slice(0, 8));
        }
      } catch (err) {
        console.error("Failed to fetch recent movies", err);
      }
      setLoadingRecent(false);
    };
    fetchRecentMovies();
  }, []);

  useEffect(() => {
    if (debouncedSearchTerm.trim() === "") {
      setResults([]);
      return;
    }
    const fetchMovies = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`${OMDB_URL}&s=${encodeURIComponent(debouncedSearchTerm)}`);
        const data = await res.json();
        if (data.Response === "True") {
          setResults(data.Search);
        } else {
          setResults([]);
          setError(data.Error);
        }
      } catch (err) {
        setError("Failed to fetch results.");
      }
      setLoading(false);
    };
    fetchMovies();
  }, [debouncedSearchTerm]);

  const addToWatchlist = async (movie) => {
    if (!user) {
      alert("Please sign in to save movies to your watchlist.");
      return;
    }

    try {
      await setDoc(doc(db, "watchlist", `${user.uid}_${movie.imdbID}`), {
        ownerId: user.uid,
        imdbId: movie.imdbID,
        title: movie.Title,
        year: movie.Year,
        poster: movie.Poster,
        type: movie.Type,
        addedAt: new Date(),
        watched: false
      });
      alert(`Added ${movie.Title} to watchlist!`);
    } catch (e) {
      console.error("Error adding to watchlist: ", e);
      alert("Failed to add to watchlist.");
    }
  };

  return (
    <div>
      <SearchBar searchTerm={searchTerm} setSearchTerm={setSearchTerm} />
      
      {loading && <div className="loading">Searching...</div>}
      {error && debouncedSearchTerm && <div className="error">{error}</div>}
      
      {debouncedSearchTerm ? (
        <div className="poster-grid">
          {results.map(movie => (
            <MovieCard 
              key={movie.imdbID} 
              movie={movie} 
              onClick={() => {
                setMovieId(movie.imdbID);
                setView('detail');
              }}
              actionButton={
                <button className="btn" onClick={() => addToWatchlist(movie)}>
                  + Add to Watchlist
                </button>
              }
            />
          ))}
        </div>
      ) : (
        <div className="recent-movies-section">
          <h2 style={{ marginBottom: '20px' }}>Most Recent Movies</h2>
          {loadingRecent ? (
            <div className="loading">Loading recent movies...</div>
          ) : (
            <div className="poster-grid">
              {recentMovies.map(movie => (
                <MovieCard 
                  key={movie.imdbID} 
                  movie={movie} 
                  onClick={() => {
                    setMovieId(movie.imdbID);
                    setView('detail');
                  }}
                  actionButton={
                    <button className="btn" onClick={() => addToWatchlist(movie)}>
                      + Add to Watchlist
                    </button>
                  }
                />
              ))}
            </div>
          )}
        </div>
      )}
      {!loading && !error && results.length === 0 && debouncedSearchTerm && (
        <div className="empty-state">No results found for "{debouncedSearchTerm}"</div>
      )}
    </div>
  );
};

const ReviewSection = ({ movie, currentUser }) => {
  const [reviews, setReviews] = useState([]);
  const [name, setName] = useState("");
  const [rating, setRating] = useState(10);
  const [watchedOn, setWatchedOn] = useState("");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const q = query(collection(db, "reviews"), orderBy("createdAt", "desc"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const allReviews = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      // Filter client-side since we didn't index imdbId in query
      const movieReviews = allReviews.filter(r => r.imdbId === movie.imdbID);
      setReviews(movieReviews);
    });
    return () => unsubscribe();
  }, [movie.imdbID]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name || !rating || !watchedOn || !comment) return;
    
    setSubmitting(true);
    try {
      await addDoc(collection(db, "reviews"), {
        imdbId: movie.imdbID,
        title: movie.Title,
        reviewerName: name,
        rating: Number(rating),
        watchedOn: watchedOn,
        comment: comment,
        createdAt: new Date()
      });
      
      // Update watchlist to watched = true for the current user
      if (currentUser) {
        const watchlistRef = doc(db, "watchlist", `${currentUser.uid}_${movie.imdbID}`);
        const watchlistSnap = await getDoc(watchlistRef);
        if (watchlistSnap.exists()) {
          await setDoc(watchlistRef, { watched: true }, { merge: true });
        }
      }

      setName("");
      setRating(10);
      setWatchedOn("");
      setComment("");
    } catch (err) {
      console.error("Error submitting review: ", err);
      alert("Failed to submit review.");
    }
    setSubmitting(false);
  };

  return (
    <div className="reviews-section">
      <h3>Leave a Review</h3>
      <form className="review-form" onSubmit={handleSubmit}>
        <div className="form-group">
          <label>Your Name</label>
          <input type="text" value={name} onChange={e => setName(e.target.value)} required />
        </div>
        <div className="form-group">
          <label>Rating ({rating}/10)</label>
          <div className="star-rating">
            {[1,2,3,4,5,6,7,8,9,10].map(star => (
              <span 
                key={star} 
                className={`star ${star <= rating ? 'filled' : ''}`}
                onClick={() => setRating(star)}
              >
                ★
              </span>
            ))}
          </div>
        </div>
        <div className="form-group">
          <label>Date Watched</label>
          <input type="date" value={watchedOn} onChange={e => setWatchedOn(e.target.value)} required />
        </div>
        <div className="form-group">
          <label>Comment</label>
          <textarea rows="4" value={comment} onChange={e => setComment(e.target.value)} required></textarea>
        </div>
        <button type="submit" className="btn" disabled={submitting}>
          {submitting ? "Submitting..." : "Submit Review"}
        </button>
      </form>

      <h3>Community Reviews</h3>
      {reviews.length === 0 ? (
        <p>No reviews yet. Be the first to review!</p>
      ) : (
        <div className="review-list">
          {reviews.map(review => (
            <div key={review.id} className="review-item">
              <div className="review-header">
                <span className="reviewer-name">{review.reviewerName}</span>
                <span className="review-date">{review.watchedOn}</span>
              </div>
              <div className="star-rating" style={{ marginBottom: '10px' }}>
                {[1,2,3,4,5,6,7,8,9,10].map(star => (
                  <span key={star} className={`star ${star <= review.rating ? 'filled' : ''}`}>★</span>
                ))}
              </div>
              <p className="review-comment">{review.comment}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const MovieDetail = ({ user, id, setView }) => {
  const [movie, setMovie] = useState(null);
  const [loading, setLoading] = useState(true);
  const [inWatchlist, setInWatchlist] = useState(false);

  useEffect(() => {
    const fetchDetail = async () => {
      setLoading(true);
      try {
        const res = await fetch(`${OMDB_URL}&i=${id}&plot=full`);
        const data = await res.json();
        setMovie(data);
      } catch (err) {
        console.error(err);
      }
      setLoading(false);
    };
    fetchDetail();

    // Check watchlist status for current user
    let unsubscribe = () => {};
    if (user) {
      unsubscribe = onSnapshot(doc(db, "watchlist", `${user.uid}_${id}`), (docSnap) => {
        setInWatchlist(docSnap.exists());
      });
    }
    return () => unsubscribe();
  }, [id]);

  const toggleWatchlist = async () => {
    if (!movie) return;
    try {
      if (!user) {
        alert("Please sign in to update your watchlist.");
        return;
      }

      const watchlistId = `${user.uid}_${movie.imdbID}`;
      if (inWatchlist) {
        await deleteDoc(doc(db, "watchlist", watchlistId));
      } else {
        await setDoc(doc(db, "watchlist", watchlistId), {
          ownerId: user.uid,
          imdbId: movie.imdbID,
          title: movie.Title,
          year: movie.Year,
          poster: movie.Poster,
          type: movie.Type,
          addedAt: new Date(),
          watched: false
        });
      }
    } catch (e) {
      console.error(e);
    }
  };

  if (loading) return <div className="loading">Loading details...</div>;
  if (!movie) return <div className="error">Movie not found.</div>;

  return (
    <div className="detail-container">
      <button className="btn btn-secondary" style={{ width: 'auto', marginBottom: '20px' }} onClick={() => setView('home')}>
        &larr; Back to Search
      </button>
      
      <div className="detail-view">
        <div className="detail-poster">
          {movie.Poster !== "N/A" ? (
            <img src={movie.Poster} alt={movie.Title} />
          ) : (
            <div className="poster-wrapper" style={{ borderRadius: 'var(--border-radius)' }}>
              <div className="poster-placeholder">{movie.Title.substring(0, 2).toUpperCase()}</div>
            </div>
          )}
          <button className="btn" onClick={toggleWatchlist} style={{ marginTop: '20px' }}>
            {inWatchlist ? "Remove from Watchlist" : "+ Add to Watchlist"}
          </button>
        </div>
        
        <div className="detail-info">
          <h1 className="detail-title">{movie.Title}</h1>
          <div className="detail-meta">
            <span>{movie.Year}</span>
            <span className="badge">{movie.Type}</span>
            <span>{movie.Runtime}</span>
            <span>★ {movie.imdbRating}</span>
          </div>
          <div className="detail-plot">{movie.Plot}</div>
          
          <div className="detail-specs">
            <p><span>Director:</span> {movie.Director}</p>
            <p><span>Cast:</span> {movie.Actors}</p>
            <p><span>Genre:</span> {movie.Genre}</p>
          </div>
        </div>
      </div>

      <ReviewSection movie={movie} currentUser={user} />
    </div>
  );
};

const Watchlist = ({ user, setView, setMovieId }) => {
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState('all'); // all, unwatched, watched
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, "watchlist"),
      where("ownerId", "==", user.uid),
      orderBy("addedAt", "desc")
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => doc.data());
      setItems(data);
      setLoading(false);
    });
    return () => unsubscribe();
  }, [user]);

  const removeFromWatchlist = async (imdbId) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, "watchlist", `${user.uid}_${imdbId}`));
    } catch (e) {
      console.error(e);
    }
  };

  const filteredItems = items.filter(item => {
    if (filter === 'watched') return item.watched;
    if (filter === 'unwatched') return !item.watched;
    return true;
  });

  if (loading) return <div className="loading">Loading your watchlist...</div>;

  return (
    <div>
      <h2>My Watchlist</h2>
      <div className="tabs" style={{ marginTop: '20px' }}>
        <button className={`tab ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>All</button>
        <button className={`tab ${filter === 'unwatched' ? 'active' : ''}`} onClick={() => setFilter('unwatched')}>Unwatched</button>
        <button className={`tab ${filter === 'watched' ? 'active' : ''}`} onClick={() => setFilter('watched')}>Watched</button>
      </div>

      {filteredItems.length === 0 ? (
        <div className="empty-state">
          No movies or shows found in this category.
        </div>
      ) : (
        <div className="poster-grid">
          {filteredItems.map(item => (
            <MovieCard 
              key={item.imdbId} 
              movie={{
                imdbID: item.imdbId,
                Title: item.title,
                Year: item.year,
                Poster: item.poster,
                Type: item.type
              }} 
              onClick={() => {
                setMovieId(item.imdbId);
                setView('detail');
              }}
              statusBadge={item.watched ? 'Watched' : 'Unwatched'}
              actionButton={
                <button className="btn btn-secondary" onClick={() => removeFromWatchlist(item.imdbId)}>
                  Remove
                </button>
              }
            />
          ))}
        </div>
      )}
    </div>
  );
};

const App = () => {
  const [currentView, setView] = useState("home");
  const [currentMovieId, setMovieId] = useState(null);
  const [user, setUser] = useState(null);
  const [authError, setAuthError] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (authenticatedUser) => {
      setUser(authenticatedUser);
      setAuthLoading(false);
    });
    return unsubscribe;
  }, []);

  const handleLogin = async (email, password) => {
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setAuthError(err.message || "Failed to sign in.");
    }
  };

  const handleSignup = async (email, password) => {
    setAuthError(null);
    try {
      await createUserWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setAuthError(err.message || "Failed to create account.");
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setView('home');
    } catch (err) {
      console.error("Sign out failed", err);
    }
  };

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [currentView, currentMovieId]);

  if (authLoading) {
    return <div className="loading">Authenticating...</div>;
  }

  if (!user) {
    return <AuthScreen onLogin={handleLogin} onSignup={handleSignup} authError={authError} />;
  }

  return (
    <div className="app-container">
      <NavBar currentView={currentView} setView={setView} user={user} onSignOut={handleSignOut} />
      <main>
        {currentView === 'home' && <Home user={user} setView={setView} setMovieId={setMovieId} />}
        {currentView === 'detail' && <MovieDetail user={user} id={currentMovieId} setView={setView} />}
        {currentView === 'watchlist' && <Watchlist user={user} setView={setView} setMovieId={setMovieId} />}
      </main>
    </div>
  );
};

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<App />);
