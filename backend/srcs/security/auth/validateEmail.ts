export function isValidEmail(email: unknown): email is string {
    return (
        typeof email === 'string' &&
        email.length <= 254 &&
        /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i.test(
            email
        )
    );
}
