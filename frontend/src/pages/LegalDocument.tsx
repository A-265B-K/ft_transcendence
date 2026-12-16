import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from '../components/LanguageSwitcher';

type LegalDocumentKey = 'privacyDocument' | 'termsDocument';

type LegalSection = {
    title: string;
    listIntro: string;
    paragraphs: string[];
    items: string[];
};

type LegalDocumentContent = {
    title: string;
    lastUpdated: string;
    intro: string;
    sections: LegalSection[];
    closing: string[];
    backToApplication: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isStringArray(value: unknown): value is string[] {
    return (
        Array.isArray(value) && value.every((item) => typeof item === 'string')
    );
}

function isLegalSection(value: unknown): value is LegalSection {
    return (
        isRecord(value) &&
        typeof value.title === 'string' &&
        typeof value.listIntro === 'string' &&
        isStringArray(value.paragraphs) &&
        isStringArray(value.items)
    );
}

function isLegalDocumentContent(value: unknown): value is LegalDocumentContent {
    return (
        isRecord(value) &&
        typeof value.title === 'string' &&
        typeof value.lastUpdated === 'string' &&
        typeof value.intro === 'string' &&
        Array.isArray(value.sections) &&
        value.sections.every(isLegalSection) &&
        isStringArray(value.closing) &&
        typeof value.backToApplication === 'string'
    );
}

export default function LegalDocument({
    documentKey
}: {
    documentKey: LegalDocumentKey;
}) {
    const { i18n } = useTranslation();
    const language = i18n.resolvedLanguage ?? 'en';
    const content = i18n.getResource(language, 'translation', documentKey);

    useEffect(() => {
        window.document.documentElement.lang = language;
        if (isRecord(content) && typeof content.title === 'string') {
            window.document.title = content.title;
        }
    }, [content, language]);

    if (!isLegalDocumentContent(content)) {
        throw new Error(`Invalid legal document translations for ${language}`);
    }

    return (
        <div className="min-h-screen bg-linear-to-b from-[#10212a] to-[#081016] px-4 py-6 text-[#f4f7fb] sm:py-10">
            <main className="mx-auto w-full max-w-3xl rounded-3xl border border-white/10 bg-[#081016]/90 p-6 shadow-[0_20px_60px_rgba(0,0,0,0.35)] backdrop-blur-[14px] sm:p-9">
                <div className="mb-6 flex justify-end">
                    <LanguageSwitcher />
                </div>

                <h1 className="mb-3 text-3xl font-bold">{content.title}</h1>
                <p className="mb-6 text-sm text-white/55">
                    <strong>{content.lastUpdated}</strong>
                </p>

                {content.intro && (
                    <p className="mb-6 leading-relaxed text-white/75">
                        {content.intro}
                    </p>
                )}

                {content.sections.map((section) => (
                    <section key={section.title} className="mb-6">
                        <h2 className="mb-3 text-xl font-bold text-[#ffcf5c]">
                            {section.title}
                        </h2>
                        {section.paragraphs.map((paragraph) => (
                            <p
                                key={paragraph}
                                className="mb-3 leading-relaxed text-white/75"
                            >
                                {paragraph}
                            </p>
                        ))}
                        {section.listIntro && (
                            <p className="mb-2 leading-relaxed text-white/75">
                                {section.listIntro}
                            </p>
                        )}
                        {section.items.length > 0 && (
                            <ul className="list-disc space-y-2 pl-6 leading-relaxed text-white/75">
                                {section.items.map((item) => (
                                    <li key={item}>{item}</li>
                                ))}
                            </ul>
                        )}
                    </section>
                ))}

                {content.closing.map((paragraph) => (
                    <p
                        key={paragraph}
                        className="mb-6 leading-relaxed text-white/75"
                    >
                        {paragraph}
                    </p>
                ))}

                <a
                    href="/signup"
                    className="mt-4 inline-block font-semibold text-[#ffcf5c] underline hover:text-[#ff9f43]"
                >
                    {content.backToApplication}
                </a>
            </main>
        </div>
    );
}
