import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Header from './components/Header';
import RequireAdmin from './components/RequireAdmin';
import AdminPage from './features/admin/AdminPage';
import LoginPage from './features/auth/LoginPage';
import RegisterPage from './features/auth/RegisterPage';
import DivePage from './features/dive/DivePage';
import OceansPage from './features/oceans/OceansPage';
import { useAppDispatch } from './store/hooks';
import { restoreSession } from './store/authSlice';
import { fetchOceans } from './store/oceansSlice';

export default function App() {
  const dispatch = useAppDispatch();

  useEffect(() => {
    dispatch(fetchOceans());
    dispatch(restoreSession());
  }, [dispatch]);

  return (
    <>
      <Header />
      <Routes>
        <Route path="/" element={<OceansPage />} />
        <Route path="/ocean/:slug" element={<DivePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route
          path="/admin"
          element={
            <RequireAdmin>
              <AdminPage />
            </RequireAdmin>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
