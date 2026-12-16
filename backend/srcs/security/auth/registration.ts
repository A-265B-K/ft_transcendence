import bcrypt from 'bcrypt';
import { insertUser } from '../repository/userRepository.js';
import { randomBytes, createHash } from 'node:crypto';
import { getEmailCredentials } from '../vault/client.js';
import nodemailer from 'nodemailer';
import { validatePassword } from './validatePassword.js';
import {
    getEmailTranslations,
    getSupportedLanguage
} from './emailTemplates.js';

const emailCredentials = await getEmailCredentials();

export const emailTransporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: emailCredentials.username,
        pass: emailCredentials.password
    }
});

type registerPayload = {
    username: string;
    email: string;
    password: string;
    language?: string;
};
export async function registerUser(payload: registerPayload) {
    const { username, email, password, language = 'en' } = payload;
    if (!username || !email || !password) {
        return {
            ok: false,
            statusCode: 400,
            code: 'missingFields'
        };
    }
    if (typeof password !== 'string') {
        return { ok: false, statusCode: 400, code: 'invalidPassword' };
    }

    const check = validatePassword(password);
    if (check) {
        return {
            ok: false,
            statusCode: 400,
            code: check
        };
    }
    try {
        const passwordHash = await bcrypt.hash(password, 12);

        const verification_token = randomBytes(32).toString('hex');
        const supportedLanguage = getSupportedLanguage(language);
        const emailText = getEmailTranslations(supportedLanguage);
        const verification_token_hash = createHash('sha256')
            .update(verification_token)
            .digest('hex');
        const user = await insertUser(
            username,
            email,
            passwordHash,
            verification_token_hash
        );

        const baseUrl = process.env.HOSTNAME;
        const verificationUrl = `https://${baseUrl}:8443/verify-email?token=${verification_token}&language=${supportedLanguage}`;

        try {
            await emailTransporter.verify();
            console.log('SMTP server is ready');

            await emailTransporter.sendMail({
                from: emailCredentials.username,
                to: user.email,
                subject: emailText.verificationSubject,

                html: `
				<h2>${emailText.welcomeHeading}</h2>

				<p>${emailText.verificationInstructions}</p>

				<p>
					<a href="${verificationUrl}">
						${emailText.verificationLink}
					</a>
				</p>
			`
            });
            console.log('Email sent successfully!');
        } catch (err) {
            console.error('Failed to send email:', err);
        }
        return {
            ok: true,
            statusCode: 201,
            code: 'accountCreated',
            user
        };
    } catch (error) {
        if (
            error &&
            typeof error === 'object' &&
            'code' in error &&
            error.code === '23505'
        ) {
            return {
                ok: false,
                statusCode: 409,
                code: 'accountAlreadyExists'
            };
        }
        console.error('[auth.registerUser] failed:', error);
        return {
            ok: false,
            statusCode: 500,
            code: 'registrationFailed'
        };
    }
}
