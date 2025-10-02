import React, { useState } from 'react';
import { authService } from '../services/authService';
import { User } from '../types';
import { GoogleIcon, Logo } from './common/icons';
import { useLocalization } from '../App';

interface SignUpProps {
  onSignUpSuccess: (user: User) => void;
  onSwitchToLogin: () => void;
}

const REQUIRED_REFERRAL_CODE = "kombrands10m";

export const SignUp: React.FC<SignUpProps> = ({ onSignUpSuccess, onSwitchToLogin }) => {
  const { t } = useLocalization();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (referralCode !== REQUIRED_REFERRAL_CODE) {
        setError(t('signup.error_referral'));
        return;
    }
    setError('');
    setIsLoading(true);
    try {
      const user = await authService.signUp(email, password, name);
      onSignUpSuccess(user);
    } catch (err: any) {
      setError(err.message === 'An account with this email already exists.' ? t('signup.error_exists') : t('signup.error_generic'));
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
          {t('signup.title')}
        </h2>
        <p className="text-center text-neutral-600 dark:text-neutral-400 mb-8">
          {t('signup.subtitle')}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-sm font-medium">{t('signup.nameLabel')}</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={`mt-1 ${inputClass}`}
              required
              placeholder="John Doe"
            />
          </div>
          <div>
            <label className="text-sm font-medium">{t('signup.emailLabel')}</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={`mt-1 ${inputClass}`}
              required
              placeholder="you@example.com"
            />
          </div>
          <div>
            <label className="text-sm font-medium">{t('signup.passwordLabel')}</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`mt-1 ${inputClass}`}
              required
              placeholder="••••••••"
            />
          </div>
           <div>
            <label className="text-sm font-medium">{t('signup.referralLabel')}</label>
            <input
              type="text"
              value={referralCode}
              onChange={(e) => setReferralCode(e.target.value)}
              className={`mt-1 ${inputClass}`}
              required
              placeholder={t('signup.referralPlaceholder')}
            />
          </div>
          
          {error && <p className="text-sm text-red-500">{error}</p>}

          <div>
            <button
              type="submit"
              disabled={isLoading}
              className="w-full mt-2 px-4 py-2.5 text-sm font-semibold text-white bg-primary-600 rounded-lg hover:bg-primary-700 disabled:opacity-50 transition-colors"
            >
              {isLoading ? t('signup.creating') : t('signup.signUpBtn')}
            </button>
          </div>
        </form>
        
        <p className="mt-8 text-center text-sm text-neutral-600 dark:text-neutral-400">
          {t('signup.haveAccount')}{' '}
          <button onClick={onSwitchToLogin} className="font-medium text-primary-600 hover:text-primary-500">
            {t('signup.loginLink')}
          </button>
        </p>
      </div>
    </div>
  );
};