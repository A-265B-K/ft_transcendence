import type { FastifyInstance } from 'fastify';
import { createHash } from 'node:crypto';
import { registerUser } from '../security/auth/registration.js';
import { SignInUser } from '../security/auth/signin.js';
import { getCurrentUser } from '../security/session/session.js';
import { deleteSessionById } from '../security/repository/sessionRepository.js';
import { isValidEmail } from '../security/auth/validateEmail.js';
import { rateLimitKey } from './rateLimit.js';

type RegisterBody = {
    username: string;
    acceptedPrivacy: boolean;
    acceptedTerms: boolean;
    email: string;
    password: string;
    language?: string;
};

type SignInBody = {
    email: string;
    password: string;
};

export function registerAuthRoutes(fastify: FastifyInstance) {
    fastify.post<{ Body: RegisterBody }>(
        '/api/auth/register',
        {
            config: {
                rateLimit: {
                    max: 3,
                    timeWindow: '10 minutes',
                    keyGenerator: (request) =>
                        rateLimitKey(
                            request,
                            'auth.register',
                            (request.body as Partial<SignInBody> | undefined)
                                ?.email
                        ),
                    onExceeded: (request) => {
                        request.log.warn(
                            {
                                event: 'auth.register.rate_limited',
                                ip: request.ip
                            },
                            'Registration rate limit exceeded'
                        );
                    }
                }
            }
        },
        async (request, reply) => {
            const {
                username,
                email,
                password,
                acceptedPrivacy,
                acceptedTerms
            } = request.body ?? {};

            if (
                typeof username !== 'string' ||
                !username.trim() ||
                typeof password !== 'string' ||
                !password
            ) {
                return reply.code(400).send({ code: 'missingFields' });
            }
            const normalizedEmail =
                typeof email === 'string' ? email.trim() : email;
            if (!isValidEmail(normalizedEmail)) {
                return reply.code(400).send({ code: 'invalidEmailAddress' });
            }
            if (acceptedPrivacy !== true || acceptedTerms !== true) {
                return reply.code(400).send({
                    code:
                        acceptedPrivacy !== true
                            ? 'acceptPrivacyPolicy'
                            : 'acceptTerms'
                });
            }

            const result = await registerUser({
                username: username.trim(),
                email: normalizedEmail,
                password,
                ...(request.body?.language
                    ? { language: request.body.language }
                    : {})
            });

            return reply.code(result.statusCode).send({
                code: result.code,
                user: result.user
            });
        }
    );

    fastify.post<{ Body: SignInBody }>(
        '/api/auth/signin',
        {
            config: {
                rateLimit: {
                    max: 5,
                    timeWindow: '1 minute',
                    keyGenerator: (request) =>
                        rateLimitKey(
                            request,
                            'auth.login',
                            (request.body as Partial<SignInBody> | undefined)
                                ?.email
                        ),
                    onExceeded: (request) => {
                        request.log.warn(
                            {
                                event: 'auth.login.rate_limited',
                                ip: request.ip
                            },
                            'Login rate limit exceeded'
                        );
                    }
                }
            }
        },
        async (request, reply) => {
            const { email, password } = request.body ?? {};
            const normalizedEmail =
                typeof email === 'string' ? email.trim() : email;
            if (!isValidEmail(normalizedEmail)) {
                return reply.code(400).send({ code: 'invalidEmailAddress' });
            }
            if (typeof password !== 'string' || !password.trim()) {
                return reply.code(400).send({ code: 'missingFields' });
            }

            const result = await SignInUser({
                email: normalizedEmail,
                password
            });

            // Log the authentication result
            if (!result.ok) {
                if (result.statusCode === 401) {
                    request.log.warn(
                        {
                            event: 'auth.login.failed',
                            ip: request.ip,
                            reason: 'invalid_credentials'
                        },
                        'Login rejected'
                    );
                } else if (result.statusCode >= 500) {
                    request.log.error(
                        {
                            event: 'auth.login.error',
                            ip: request.ip,
                            statusCode: result.statusCode
                        },
                        'Login failed due to an internal error'
                    );
                }
            } else if (result.requireTwoFactor) {
                request.log.info(
                    {
                        event: 'auth.login.2fa_required',
                        ip: request.ip,
                        userId: result.user.id
                    },
                    'Password accepted; awaiting 2FA'
                );
            } else {
                request.log.info(
                    {
                        event: 'auth.login.success',
                        ip: request.ip,
                        userId: result.user.id
                    },
                    'Login successful'
                );
            }

            // Handle the authentication result and send the appropriate response
            if (!result.ok) {
                return reply.code(result.statusCode).send({
                    code: result.code
                });
            }
            if (result.requireTwoFactor) {
                reply.setCookie('temporary_auth', result.temporary_auth, {
                    httpOnly: true,
                    secure: true,
                    sameSite: 'strict',
                    maxAge: 60 * 5,
                    path: '/'
                });
                return reply.code(200).send({
                    code: result.code,
                    requireTwoFactor: true
                });
            }
            reply.setCookie('session_id', result.session_id, {
                httpOnly: true,
                secure: true,
                sameSite: 'strict',
                maxAge: 60 * 60 * 24,
                path: '/'
            });
            return reply.code(result.statusCode).send({
                code: result.code,
                requireTwoFactor: false,
                user: result.user
            });
        }
    );

    fastify.get('/api/auth/me', async (request, reply) => {
        const session_id = request.cookies.session_id;
        if (!session_id) {
            return reply.code(401).send({
                code: 'notLoggedIn'
            });
        }

        const session_id_hash = createHash('sha256')
            .update(session_id)
            .digest('hex');

        const user = await getCurrentUser(session_id_hash);
        if (!user) {
            return reply.code(401).send({
                code: 'invalidSession'
            });
        }

        return {
            user
        };
    });

    fastify.post('/api/auth/logout', async (request, reply) => {
        try {
            const session_id = request.cookies.session_id;

            if (session_id) {
                const session_id_hash = createHash('sha256')
                    .update(session_id)
                    .digest('hex');
                await deleteSessionById(session_id_hash);
            }
            reply.clearCookie('session_id', {
                httpOnly: true,
                secure: true,
                sameSite: 'strict',
                path: '/'
            });

            return {
                code: 'loggedOut'
            };
        } catch (error) {
            console.error('[logout] failed:', error);

            return reply.code(500).send({
                code: 'logoutFailed'
            });
        }
    });
}
