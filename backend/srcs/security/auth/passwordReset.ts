import { insertUserPasswordVerification } from '../repository/userRepository.js';
import { randomBytes, createHash } from 'node:crypto';
import { getEmailCredentials } from '../vault/client.js';
import nodemailer from 'nodemailer';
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

export async function passwordResetRequest(email: string, language?: unknown) {
    if (!email) {
        return {
            ok: false,
            statusCode: 400,
            code: 'missingFields'
        };
    }
    const password_verification_token = randomBytes(32).toString('hex');
    const password_verification_token_hash = createHash('sha256')
        .update(password_verification_token)
        .digest('hex');

    await insertUserPasswordVerification(
        email,
        password_verification_token_hash
    );

    const baseUrl = process.env.HOSTNAME;
    const supportedLanguage = getSupportedLanguage(language);
    const emailText = getEmailTranslations(supportedLanguage);
    const verificationUrl = `https://${baseUrl}:8443/reset-password?token=${password_verification_token}&language=${supportedLanguage}`;

    try {
        await emailTransporter.verify();
        await emailTransporter.sendMail({
            from: emailCredentials.username,
            to: email,
            subject: emailText.resetSubject,

            html: `
			<h2>${emailText.resetHeading}</h2>

			<p>${emailText.resetInstructions}</p>

			<p>
				<a href="${verificationUrl}">
					${emailText.resetLink}
				</a>
			</p>
		`
        });
        console.log('Email sent successfully!');
        return {
            ok: true,
            statusCode: 200,
            code: 'passwordResetEmailSent'
        };
    } catch (err) {
        console.error('Failed to send email:', err);
        return {
            ok: false,
            statusCode: 500,
            code: 'passwordResetEmailFailed'
        };
    }
}
