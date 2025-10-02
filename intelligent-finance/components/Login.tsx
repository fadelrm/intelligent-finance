import React, { useState } from 'react';
import { authService } from '../services/authService';
import { User } from '../types';
import { GoogleIcon, Logo } from './common/icons';
import { useLocalization } from '../App';

interface LoginProps {
  onLoginSuccess: (user: User) => void;
  onSwitchToSignUp: () => void;
}

export const Login: React.FC<LoginProps> = ({ onLoginSuccess, onSwitchToSignUp }) => {
  const { t } = useLocalization();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      const user = await authService.login(email, password);
      onLoginSuccess(user);
    } catch (err: any) {
      setError(t('login.error'));
    } finally {
      setIsLoading(false);
    }
  };

  const inputClass = "w-full bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-600 rounded-lg py-2 px-3 text-sm focus:ring-2 focus:ring-primary-500 transition-colors";

  return (
    <div className="min-h-screen w-screen bg-neutral-50 dark:bg-neutral-950 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="flex justify-center items-center mb-6">
            <Logo size={40} />
            <span className="ml-3 text-4xl font-bold text-neutral-800 dark:text-neutral-100">InFin</span>
        </div>
        <h2 className="text-center text-2xl font-bold text-neutral-900 dark:text-neutral-100 mb-2">
          {t('login.welcome')}
        </h2>
        <p className="text-center text-neutral-600 dark:text-neutral-400 mb-8">
          {t('login.subtitle')}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-sm font-medium">{t('login.emailLabel')}</label>
            <input
              type="text"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={`mt-1 ${inputClass}`}
              required
              placeholder={t('login.emailPlaceholder')}
            />
          </div>
          <div>
            <label className="text-sm font-medium">{t('login.passwordLabel')}</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`mt-1 ${inputClass}`}
              required
              placeholder="••••••••"
            />
          </div>
          
          {error && <p className="text-sm text-red-500">{error}</p>}

          <div>
            <button
              type="submit"
              disabled={isLoading}
              className="w-full mt-2 px-4 py-2.5 text-sm font-semibold text-white bg-primary-600 rounded-lg hover:bg-primary-700 disabled:opacity-50 transition-colors"
            >
              {isLoading ? t('login.loggingIn') : t('login.loginBtn')}
            </button>
          </div>
        </form>
        
        <p className="mt-8 text-center text-sm text-neutral-600 dark:text-neutral-400">
          {t('login.noAccount')}{' '}
          <button onClick={onSwitchToSignUp} className="font-medium text-primary-600 hover:text-primary-500">
            {t('login.signUpLink')}
          </button>
        </p>
      </div>
    </div>
  );
};