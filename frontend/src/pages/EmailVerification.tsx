import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import i18n from '../i18n';
import { translateServerMessage } from '../i18n/serverMessage';

const supportedLanguages = ['en', 'ru', 'uk', 'nl', 'fr'];

export default function EmailVerification() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { t } = useTranslation();
    const language = searchParams.get('language');

    useEffect(() => {
        if (language && supportedLanguages.includes(language)) {
            void i18n.changeLanguage(language);
            localStorage.setItem('language', language);
        }
    }, [language]);

    const message = translateServerMessage(
        { code: searchParams.get('code') },
        'emailVerificationFailed'
    );

    return (
        <div className="grid min-h-screen place-items-center bg-linear-to-b from-[#10212a] to-[#081016] p-6 text-[#f4f7fb]">
            <div className="w-full max-w-[460px] rounded-3xl border border-white/10 bg-[#081016]/85 p-[30px] text-center shadow-[0_20px_60px_rgba(0,0,0,0.35)] backdrop-blur-[14px]">
                <h1 className="mb-4 text-2xl font-bold">
                    {t('emailVerificationTitle')}
                </h1>
                <p role="status" className="mb-5 text-white/70">
                    {message}
                </p>
                <button
                    type="button"
                    onClick={() => navigate('/login')}
                    className="w-full rounded-xl bg-linear-to-br from-[#ffcf5c] to-[#ff9f43] px-3.5 py-3 font-bold text-[#10212a] transition hover:brightness-110"
                >
                    {t('backToLogin')}
                </button>
            </div>
        </div>
    );
}
