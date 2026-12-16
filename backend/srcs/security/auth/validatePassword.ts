export function validatePassword(password: string): string | null {
    if (new TextEncoder().encode(password).length > 72)
        return 'passwordTooLong';

    if (password.length < 8) return 'passwordTooShort';

    if (!/[A-Z]/.test(password)) return 'passwordNeedsUppercase';

    if (!/[a-z]/.test(password)) return 'passwordNeedsLowercase';

    if (!/[0-9]/.test(password)) return 'passwordNeedsNumber';

    if (!/[^A-Za-z0-9]/.test(password)) return 'passwordNeedsSpecialCharacter';

    return null;
}
