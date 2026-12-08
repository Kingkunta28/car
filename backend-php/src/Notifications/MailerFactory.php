<?php

declare(strict_types=1);

namespace Mambo\Notifications;

use Mambo\Config\Env;

/** Resend when RESEND_API_KEY is set (the default for this site), otherwise Mailjet. */
final class MailerFactory
{
    public static function fromEnv(): Mailer
    {
        $transport = strtolower(trim(Env::get('MAIL_TRANSPORT')));
        if ($transport === 'mailjet') return MailjetMailer::fromEnv();
        if ($transport === 'resend' || Env::get('RESEND_API_KEY') !== '') return ResendMailer::fromEnv();
        return MailjetMailer::fromEnv();
    }
}
