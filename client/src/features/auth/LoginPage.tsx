import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { clearError, login } from '../../store/authSlice';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import AuthLayout from './AuthLayout';

export default function LoginPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { user, status, error } = useAppSelector((state) => state.auth);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => {
    dispatch(clearError());
  }, [dispatch]);

  useEffect(() => {
    if (user) navigate('/', { replace: true });
  }, [user, navigate]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    dispatch(login({ email, password }));
  };

  return (
    <AuthLayout
      eyebrow="Вхід"
      title="З поверненням на борт"
      lead="Увійдіть, щоб зберігати пройдені квізи й бали між зануреннями."
      onSubmit={handleSubmit}
      footer={
        <>
          Ще немає акаунта? <Link to="/register">Зареєструватися</Link>
        </>
      }
    >
      {error && <div className="alert">{error}</div>}

      <div className="field">
        <label htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </div>

      <div className="field">
        <label htmlFor="password">Пароль</label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </div>

      <button type="submit" className="btn auth__submit" disabled={status === 'loading'}>
        {status === 'loading' ? 'Входимо…' : 'Увійти'}
      </button>
    </AuthLayout>
  );
}
