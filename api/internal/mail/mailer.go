// Package mail renders and sends PaySplit's transactional email through Brevo.
// In development the code or link is also written to the log so the flow can
// be completed without an inbox; production never logs credentials.
package mail

import (
	"context"
	"errors"
	"fmt"
	"html"
	"log/slog"
	"strings"

	"paysplit/api/internal/brevo"
	"paysplit/api/internal/config"
	"paysplit/api/internal/mailgun"
	"paysplit/api/internal/sendpulse"
)

type Mailer struct {
	cfg       *config.Config
	log       *slog.Logger
	sendpulse *sendpulse.Client
	mailgun   *mailgun.Client
	brevo     *brevo.Client
}

func New(cfg *config.Config, log *slog.Logger) *Mailer {
	m := &Mailer{cfg: cfg, log: log}
	switch {
	case cfg.SendPulseConfigured():
		m.sendpulse = sendpulse.New(cfg.SendPulseBaseURL, cfg.SendPulseClientID, cfg.SendPulseClientSecret, cfg.SendPulseFromEmail, cfg.SendPulseFromName)
	case cfg.MailgunConfigured():
		m.mailgun = mailgun.New(cfg.MailgunBaseURL, cfg.MailgunDomain, cfg.MailgunAPIKey, cfg.MailgunFrom)
	case cfg.BrevoConfigured():
		m.brevo = brevo.New(cfg.BrevoAPIKey, cfg.BrevoSenderEmail, cfg.BrevoSenderName)
	}
	return m
}

func (m *Mailer) SendVerificationCode(ctx context.Context, to, firstName, code string) error {
	if !m.cfg.IsProduction() {
		m.log.Info("development verification code", "email", to, "code", code)
	}
	subject := "Your PaySplit verification code"
	text := fmt.Sprintf("Hi %s,\n\nYour PaySplit verification code is %s. It expires in 10 minutes.\n\nIf you did not create an account, you can ignore this email.", firstName, code)
	body := fmt.Sprintf(`
		<p style="margin:0 0 16px">Hi %s,</p>
		<p style="margin:0 0 24px">Use this code to verify your PaySplit email. It expires in 10 minutes.</p>
		<p style="margin:0 0 24px;font-size:32px;font-weight:700;letter-spacing:8px;color:#171918">%s</p>
		<p style="margin:0;color:#555653;font-size:13px">If you did not create an account, you can ignore this email.</p>`,
		html.EscapeString(firstName), html.EscapeString(code))
	return m.send(ctx, to, subject, text, body)
}

func (m *Mailer) SendPasswordReset(ctx context.Context, to, firstName, link string) error {
	if !m.cfg.IsProduction() {
		m.log.Info("development password reset link", "email", to, "link", link)
	}
	subject := "Reset your PaySplit password"
	text := fmt.Sprintf("Hi %s,\n\nReset your PaySplit password using this link: %s\n\nIt expires in 30 minutes. If you did not ask for this, ignore the email.", firstName, link)
	body := fmt.Sprintf(`
		<p style="margin:0 0 16px">Hi %s,</p>
		<p style="margin:0 0 24px">We received a request to reset your PaySplit password. This link expires in 30 minutes.</p>
		<p style="margin:0 0 24px"><a href="%s" style="display:inline-block;background:#33A7F5;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600">Reset password</a></p>
		<p style="margin:0;color:#555653;font-size:13px">If you did not ask for this, you can ignore this email.</p>`,
		html.EscapeString(firstName), html.EscapeString(link))
	return m.send(ctx, to, subject, text, body)
}

// SendNotification sends a generic transactional notification to a verified
// user, used by the salary and transfer notifications in Phase 6.
func (m *Mailer) SendNotification(ctx context.Context, to, firstName, subject, text string) error {
	if !m.cfg.IsProduction() {
		m.log.Info("development notification", "email", to, "subject", subject)
	}
	body := fmt.Sprintf(`
		<p style="margin:0 0 16px">Hi %s,</p>
		<p style="margin:0 0 24px">%s</p>
		<p style="margin:0;color:#555653;font-size:13px">You can change your notification preferences in PaySplit settings.</p>`,
		html.EscapeString(firstName), html.EscapeString(text))
	return m.send(ctx, to, subject, text, body)
}

func (m *Mailer) send(ctx context.Context, to, subject, text, body string) error {
	if m.sendpulse == nil && m.mailgun == nil && m.brevo == nil {
		if m.cfg.IsProduction() {
			return errors.New("no email provider is configured")
		}
		return nil
	}
	htmlBody := fmt.Sprintf(`<!doctype html><html><body style="margin:0;background:#F7F8FA;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;color:#171918">
		<div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #E4E4E4;border-radius:16px;padding:32px">
			<div style="font-size:20px;font-weight:800;margin-bottom:28px">Paysplit</div>
			%s
		</div>
	</body></html>`, body)

	var err error
	if m.sendpulse != nil {
		_, err = m.sendpulse.Send(ctx, sendpulse.Email{
			ToEmail: to,
			Subject: subject,
			HTML:    htmlBody,
			Text:    strings.TrimSpace(text),
		})
	} else if m.mailgun != nil {
		_, err = m.mailgun.Send(ctx, mailgun.Email{
			ToEmail: to,
			Subject: subject,
			HTML:    htmlBody,
			Text:    strings.TrimSpace(text),
		})
	} else {
		_, err = m.brevo.Send(ctx, brevo.Email{
			ToEmail: to,
			Subject: subject,
			HTML:    htmlBody,
			Text:    strings.TrimSpace(text),
		})
	}
	if err != nil {
		m.log.Error("send email failed", "to", to, "subject", subject, "error", err)
	}
	return err
}
