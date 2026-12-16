import i18n from './index';

type ServerMessage = {
    code?: unknown;
    params?: unknown;
};

export function translateServerMessage(
    payload: unknown,
    fallbackKey: string
): string {
    if (!payload || typeof payload !== 'object') {
        return i18n.t(fallbackKey);
    }

    const { code, params } = payload as ServerMessage;
    if (typeof code !== 'string' || !i18n.exists(code)) {
        return i18n.t(fallbackKey);
    }

    if (!params || typeof params !== 'object' || Array.isArray(params)) {
        return i18n.t(code);
    }

    return i18n.t(code, params as Record<string, string | number>);
}
