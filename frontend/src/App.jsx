import { Link, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { clearSession, getStoredUser, getToken } from './api';
import { LogoMark } from './icons';
import AuthPage from './pages/AuthPage';
import BoardPage from './pages/BoardPage';
import JobPage from './pages/JobPage';

function RequireAuth({ children }) {
  if (!getToken()) return <Navigate to="/login" replace />;
  return children;
}

function Shell({ children }) {
  const navigate = useNavigate();
  const user = getStoredUser();

  const logout = () => {
    clearSession();
    navigate('/login');
  };

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="topbar">
        <Link className="brand" to="/">
          <LogoMark />
          <span>SmartHire</span>
        </Link>
        <div className="topbar-user">
          {user?.name && <span className="user-name">{user.name}</span>}
          <button type="button" className="btn btn-ghost" onClick={logout}>
            Log out
          </button>
        </div>
      </header>
      <main id="main">{children}</main>
    </>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route
        path="/"
        element={
          <RequireAuth>
            <Shell>
              <BoardPage />
            </Shell>
          </RequireAuth>
        }
      />
      <Route
        path="/jobs/new"
        element={
          <RequireAuth>
            <Shell>
              <JobPage />
            </Shell>
          </RequireAuth>
        }
      />
      <Route
        path="/jobs/:id"
        element={
          <RequireAuth>
            <Shell>
              <JobPage />
            </Shell>
          </RequireAuth>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
