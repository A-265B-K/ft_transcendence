import type { FastifyInstance } from 'fastify';
import { randomBytes, createHash } from 'node:crypto';
import bcrypt from 'bcrypt';
import {
    getCurrentUser,
    getCurrentUserByTemporary2FA
} from '../security/session/session.js';
import {
    recordFailedTemporary2FAAttempt,
    consumeTemporary2FAAndCreateSession
} from '../security/repository/sessionRepository.js';
import { findUserByEmail } from '../security/repository/userRepository.js';
import {
    enableUser2FA,
    disableUser2FA,
    confirm2FASetup,
    verify2FALogin,
    get2FAstatus
} from '../security/2FA/twoFA.js';
import { rateLimitKey } from './rateLimit.js';

type TwoFAEnableBody = {
    password: string;
};

type TwoFAConfirmBody = {
    token: string;
};

type TwoFADisableBody = {
    password: string;
};

type TwoFALoginBody = {
    token: string;
};

export function registerTwoFactorRoutes(fastify: FastifyInstance) {
    fastify.get('/api/auth/2fa/status', async (request, reply) => {
        const session_id = request.cookies.session_id;
        if (!session_id) {
            return reply.code(401).send({
                ok: false,
                message: 'Not logged in'
            });
        }

        const session_id_hash = createHash('sha256')
            .update(session_id)
            .digest('hex');
        const user = await getCurrentUser(session_id_hash);
        if (!user) {
            return reply.code(401).send({
                ok: false,
                message: 'Invalid session'
            });
        }

        const result = await get2FAstatus(user.email);
        return reply.code(result.statusCode).send(result);
    });

    fastify.post<{ Body: TwoFAEnableBody }>(
        '/api/auth/2fa/setup',
        {
            config: {
                rateLimit: {
                    max: 5,
                    timeWindow: '15 minutes',
                    keyGenerator: (request) =>
                        rateLimitKey(
                            request,
                            'auth.2fa.setup',
                            request.cookies.session_id
                        ),
                    onExceeded: (request) => {
                        request.log.warn(
                            {
                                event: 'auth.2fa.setup.rate_limited',
                                ip: request.ip
                            },
                            '2FA setup rate limit exceeded'
                        );
                    }
                }
            }
        },
        async (request, reply) => {
            const session_id = request.cookies.session_id;
            if (!session_id) {
                return reply.code(401).send({
                    ok: false,
                    message: 'Not logged in'
                });
            }

            const session_id_hash = createHash('sha256')
                .update(session_id)
                .digest('hex');
            const currentUser = await getCurrentUser(session_id_hash);
            if (!currentUser) {
                return reply.code(401).send({
                    ok: false,
                    message: 'Invalid session'
                });
            }

            const { password } = request.body ?? {};
            if (typeof password !== 'string' || !password) {
                return reply.code(400).send({
                    ok: false,
                    message: 'Password is required'
                });
            }

            const user = await findUserByEmail(currentUser.email);
            if (
                !user ||
                !(await bcrypt.compare(password, user.password_hash))
            ) {
                return reply.code(401).send({
                    ok: false,
                    message: 'Invalid password'
                });
            }

            if (user.enabled_2fa) {
                return reply.code(409).send({
                    ok: false,
                    message: '2FA is already enabled'
                });
            }

            const result = await enableUser2FA(user.email);
            return reply
                .code(result.ok ? 200 : (result.statusCode ?? 500))
                .send(result);
        }
    );

    fastify.post<{ Body: TwoFAConfirmBody }>(
        '/api/auth/2fa/confirm',
        {
            config: {
                rateLimit: {
                    max: 5,
                    timeWindow: '5 minutes',
                    keyGenerator: (request) =>
                        rateLimitKey(
                            request,
                            'auth.2fa.confirm',
                            request.cookies.session_id
                        ),
                    onExceeded: (request) => {
                        request.log.warn(
                            {
                                event: 'auth.2fa.confirm.rate_limited',
                                ip: request.ip
                            },
                            '2FA confirmation rate limit exceeded'
                        );
                    }
                }
            }
        },
        async (request, reply) => {
            const session_id = request.cookies.session_id;
            if (!session_id) {
                return reply.code(401).send({
                    ok: false,
                    message: 'Not logged in'
                });
            }

            const session_id_hash = createHash('sha256')
                .update(session_id)
                .digest('hex');
            const user = await getCurrentUser(session_id_hash);
            if (!user) {
                return reply.code(401).send({
                    ok: false,
                    message: 'Invalid session'
                });
            }

            const token = request.body?.token;
            if (typeof token !== 'string' || !/^[0-9]{6}$/.test(token)) {
                return reply
                    .code(400)
                    .send({ ok: false, message: 'Enter a six-digit code' });
            }

            const result = await confirm2FASetup(user.email, token);
            return reply
                .code(result.ok ? 200 : (result.statusCode ?? 500))
                .send(result);
        }
    );

    fastify.post<{ Body: TwoFADisableBody }>(
        '/api/auth/2fa/disable',
        {
            config: {
                rateLimit: {
                    max: 5,
                    timeWindow: '15 minutes',
                    keyGenerator: (request) =>
                        rateLimitKey(
                            request,
                            'auth.2fa.disable',
                            request.cookies.session_id
                        ),
                    onExceeded: (request) => {
                        request.log.warn(
                            {
                                event: 'auth.2fa.disable.rate_limited',
                                ip: request.ip
                            },
                            '2FA disable rate limit exceeded'
                        );
                    }
                }
            }
        },
        async (request, reply) => {
            const session_id = request.cookies.session_id;

            if (!session_id) {
                return reply.code(401).send({
                    ok: false,
                    message: 'Not logged in'
                });
            }

            const session_id_hash = createHash('sha256')
                .update(session_id)
                .digest('hex');

            const user = await getCurrentUser(session_id_hash);

            if (!user) {
                return reply.code(401).send({
                    ok: false,
                    message: 'Invalid session'
                });
            }

            const { password } = request.body ?? {};
            if (typeof password !== 'string' || !password) {
                return reply.code(400).send({
                    ok: false,
                    message: 'Password is required'
                });
            }

            const authenticatedUser = await findUserByEmail(user.email);
            if (
                !authenticatedUser ||
                !(await bcrypt.compare(
                    password,
                    authenticatedUser.password_hash
                ))
            ) {
                return reply.code(401).send({
                    ok: false,
                    message: 'Invalid password'
                });
            }

            const result = await disableUser2FA(user.email);
            return reply
                .code(result.ok ? 200 : (result.statusCode ?? 500))
                .send(result);
        }
    );

    fastify.post<{ Body: TwoFALoginBody }>(
        '/api/auth/2fa/verify',
        {
            config: {
                rateLimit: {
                    max: 5,
                    timeWindow: '1 minute',
                    keyGenerator: (request) =>
                        rateLimitKey(
                            request,
                            'auth.2fa.verify',
                            request.cookies.temporary_auth
                        ),
                    onExceeded: (request) => {
                        request.log.warn(
                            {
                                event: 'auth.2fa.rate_limited',
                                ip: request.ip
                            },
                            '2FA verification rate limit exceeded'
                        );
                    }
                }
            }
        },
        async (request, reply) => {
            const temporary_auth = request.cookies.temporary_auth;

            if (!temporary_auth) {
                return reply.code(401).send({
                    ok: false,
                    message: '2FA authentication expired'
                });
            }

            const temporary_auth_hash = createHash('sha256')
                .update(temporary_auth)
                .digest('hex');
            const token = request.body?.token;
            if (typeof token !== 'string' || !/^[0-9]{6}$/.test(token)) {
                return reply
                    .code(400)
                    .send({ ok: false, message: 'Enter a six-digit code' });
            }
            const user =
                await getCurrentUserByTemporary2FA(temporary_auth_hash);
            if (!user) {
                return reply.code(401).send({
                    ok: false,
                    message: 'Invalid authentication state'
                });
            }

            const result = await verify2FALogin(user.email, token);
            if (!result.ok) {
                if (
                    result.statusCode === 401 &&
                    result.message === 'Invalid code'
                ) {
                    const attempts =
                        await recordFailedTemporary2FAAttempt(
                            temporary_auth_hash
                        );

                    if (attempts == null || attempts >= 5) {
                        if (attempts === 5) {
                            request.log.warn(
                                {
                                    event: 'auth.2fa.temporary_auth_locked',
                                    ip: request.ip,
                                    attempts
                                },
                                'Temporary 2FA authentication locked'
                            );
                        }
                        reply.clearCookie('temporary_auth', {
                            httpOnly: true,
                            secure: true,
                            sameSite: 'strict',
                            path: '/'
                        });

                        return reply.code(401).send({
                            ok: false,
                            message:
                                '2FA authentication expired. Please sign in again.'
                        });
                    }
                }

                return reply.code(result.statusCode).send({
                    ok: false,
                    message: result.message
                });
            }

            const session_id = randomBytes(32).toString('hex');
            const session_id_hash = createHash('sha256')
                .update(session_id)
                .digest('hex');
            const sessionCreated = await consumeTemporary2FAAndCreateSession(
                temporary_auth_hash,
                session_id_hash
            );

            if (!sessionCreated) {
                reply.clearCookie('temporary_auth', {
                    httpOnly: true,
                    secure: true,
                    sameSite: 'strict',
                    path: '/'
                });

                return reply.code(401).send({
                    ok: false,
                    message: '2FA authentication expired. Please sign in again.'
                });
            }

            reply.setCookie('session_id', session_id, {
                httpOnly: true,
                secure: true,
                sameSite: 'strict',
                maxAge: 60 * 60 * 24,
                path: '/'
            });

            reply.clearCookie('temporary_auth', {
                httpOnly: true,
                secure: true,
                sameSite: 'strict',
                path: '/'
            });

            return {
                ok: true,
                message: '2FA verified'
            };
        }
    );
}
