export type SupportedLanguage = 'en' | 'ru' | 'uk' | 'nl' | 'fr';

const emailTranslations: Record<
    SupportedLanguage,
    {
        verificationSubject: string;
        welcomeHeading: string;
        verificationInstructions: string;
        verificationLink: string;
        resetSubject: string;
        resetHeading: string;
        resetInstructions: string;
        resetLink: string;
    }
> = {
    en: {
        verificationSubject: 'Verify your email',
        welcomeHeading: 'Welcome!',
        verificationInstructions: 'Please verify your email address.',
        verificationLink: 'Verify email',
        resetSubject: 'Reset your password',
        resetHeading: 'Hello!',
        resetInstructions: 'Use the link below to reset your password.',
        resetLink: 'Reset password'
    },
    ru: {
        verificationSubject: 'Подтвердите адрес электронной почты',
        welcomeHeading: 'Добро пожаловать!',
        verificationInstructions: 'Подтвердите свой адрес электронной почты.',
        verificationLink: 'Подтвердить адрес',
        resetSubject: 'Сброс пароля',
        resetHeading: 'Здравствуйте!',
        resetInstructions: 'Перейдите по ссылке ниже, чтобы сбросить пароль.',
        resetLink: 'Сбросить пароль'
    },
    uk: {
        verificationSubject: 'Підтвердьте електронну адресу',
        welcomeHeading: 'Вітаємо!',
        verificationInstructions: 'Підтвердьте свою електронну адресу.',
        verificationLink: 'Підтвердити адресу',
        resetSubject: 'Скидання пароля',
        resetHeading: 'Вітаємо!',
        resetInstructions: 'Перейдіть за посиланням нижче, щоб скинути пароль.',
        resetLink: 'Скинути пароль'
    },
    nl: {
        verificationSubject: 'Bevestig je e-mailadres',
        welcomeHeading: 'Welkom!',
        verificationInstructions: 'Bevestig je e-mailadres.',
        verificationLink: 'E-mailadres bevestigen',
        resetSubject: 'Wachtwoord opnieuw instellen',
        resetHeading: 'Hallo!',
        resetInstructions:
            'Gebruik de onderstaande link om je wachtwoord opnieuw in te stellen.',
        resetLink: 'Wachtwoord opnieuw instellen'
    },
    fr: {
        verificationSubject: 'Vérifie ton adresse e-mail',
        welcomeHeading: 'Bienvenue !',
        verificationInstructions: 'Vérifie ton adresse e-mail.',
        verificationLink: 'Vérifier l’adresse e-mail',
        resetSubject: 'Réinitialise ton mot de passe',
        resetHeading: 'Bonjour !',
        resetInstructions:
            'Utilise le lien ci-dessous pour réinitialiser ton mot de passe.',
        resetLink: 'Réinitialiser le mot de passe'
    }
};

export function getEmailTranslations(language: unknown) {
    const supportedLanguage =
        typeof language === 'string' &&
        Object.hasOwn(emailTranslations, language)
            ? (language as SupportedLanguage)
            : 'en';

    return emailTranslations[supportedLanguage];
}

export function getSupportedLanguage(language: unknown): SupportedLanguage {
    return typeof language === 'string' &&
        Object.hasOwn(emailTranslations, language)
        ? (language as SupportedLanguage)
        : 'en';
}
