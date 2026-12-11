// Command providercheck proves the sandbox integrations before the rest of the
// build depends on them. It never moves money unless -transfer-* flags are
// explicitly supplied, and never prints secrets.
package main

import (
	"bytes"
	"context"
	"encoding/base64"
	"errors"
	"flag"
	"fmt"
	"os"
	"strings"
	"time"

	"paysplit/api/internal/brevo"
	"paysplit/api/internal/config"
	"paysplit/api/internal/db"
	"paysplit/api/internal/dojah"
	"paysplit/api/internal/mailgun"
	"paysplit/api/internal/money"
	"paysplit/api/internal/monnify"
	"paysplit/api/internal/sendpulse"
	"paysplit/api/migrations"
)

const (
	pass = "PASS"
	fail = "FAIL"
	skip = "SKIP"
	warn = "WARN"
)

type result struct {
	name, status, detail string
}

type checker struct {
	results []result
	failed  bool
}

func (c *checker) add(name, status, detail string, args ...any) {
	if len(args) > 0 {
		detail = fmt.Sprintf(detail, args...)
	}
	c.results = append(c.results, result{name, status, detail})
	icon := map[string]string{pass: "✓", fail: "✗", skip: "–", warn: "!"}[status]
	fmt.Printf("%s %-28s %s\n", icon, name, detail)
	if status == fail {
		c.failed = true
	}
}

func main() {
	var (
		createReserved  = flag.Bool("create-reserved", false, "create a sandbox reserved account (uses a test BVN unless -reserve-bvn/-reserve-nin is set)")
		reserveBVN      = flag.String("reserve-bvn", "21212121212", "BVN used for reserved account creation")
		reserveNIN      = flag.String("reserve-nin", "", "NIN used instead of a BVN")
		reserveName     = flag.String("reserve-name", "PaySplit Probe", "customer name for the reserved account")
		reserveEmail    = flag.String("reserve-email", "", "customer email; generated when empty")
		nameEnquiry     = flag.String("name-enquiry", "", "bankCode:accountNumber to validate")
		transferBank    = flag.String("transfer-bank", "", "destination bank code (enables a real sandbox transfer)")
		transferAccount = flag.String("transfer-account", "", "destination account number")
		transferName    = flag.String("transfer-name", "", "destination account name from name enquiry")
		transferAmount  = flag.String("transfer-amount", "10", "transfer amount in naira")
		transferStatus  = flag.String("transfer-status", "", "transfer reference to query")
		transferAuth    = flag.String("transfer-authorize", "", "transfer reference to authorize with -transfer-otp")
		transferOTP     = flag.String("transfer-otp", "", "OTP for -transfer-authorize")
		transferResend  = flag.String("transfer-resend-otp", "", "transfer reference to resend an OTP for")
		dojahBVN        = flag.String("dojah-bvn", "", "BVN to validate with Dojah (defaults to the sandbox test BVN outside production)")
		dojahNIN        = flag.String("dojah-nin", "", "NIN to look up with Dojah")
		dojahLiveness   = flag.String("dojah-liveness", "", "path to an image or base64 file for a Dojah liveness check")
		sendTestEmail   = flag.String("send-test-email", "", "send a test email to this address")
		skipDB          = flag.Bool("skip-db", false, "skip database checks")
	)
	flag.Parse()

	cfg, err := config.Load()
	if err != nil {
		fmt.Fprintln(os.Stderr, "config:", err)
		os.Exit(1)
	}

	fmt.Printf("PaySplit provider check · %s · env=%s\n", time.Now().Format(time.RFC3339), cfg.Env)
	fmt.Println("Monnify:", strings.TrimPrefix(cfg.MonnifyBaseURL, "https://"), "contract", mask(cfg.MonnifyContractCode))
	fmt.Println("Dojah:", strings.TrimPrefix(cfg.DojahBaseURL, "https://"))
	fmt.Println()

	c := &checker{}
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()

	checkConfig(c, cfg)

	var monnifyClient *monnify.Client
	if !*skipDB {
		checkDatabase(ctx, c, cfg)
	}

	if cfg.MonnifyConfigured() {
		monnifyClient = monnify.New(cfg.MonnifyBaseURL, cfg.MonnifyAPIKey, cfg.MonnifySecretKey, cfg.MonnifyContractCode)
		if err := checkMonnify(ctx, c, monnifyClient); err != nil {
			c.add("monnify auth + banks", fail, "%v", err)
		}
		if *nameEnquiry != "" {
			checkNameEnquiry(ctx, c, monnifyClient, *nameEnquiry)
		}
		if *createReserved {
			checkReservedAccount(ctx, c, monnifyClient, *reserveBVN, *reserveNIN, *reserveName, *reserveEmail)
		}
		if *transferBank != "" || *transferAccount != "" {
			checkTransfer(ctx, c, monnifyClient, cfg, *transferBank, *transferAccount, *transferName, *transferAmount)
		}
		if *transferStatus != "" {
			checkTransferStatus(ctx, c, monnifyClient, *transferStatus)
		}
		if *transferResend != "" {
			if err := monnifyClient.ResendOTP(ctx, *transferResend); err != nil {
				c.add("monnify transfer resend OTP", fail, "%v", err)
			} else {
				c.add("monnify transfer resend OTP", pass, "new OTP requested for %s", *transferResend)
			}
		}
		if *transferAuth != "" && *transferOTP != "" {
			out, err := monnifyClient.AuthorizeTransfer(ctx, *transferAuth, *transferOTP)
			if err != nil {
				c.add("monnify transfer authorize", fail, "%v", err)
			} else {
				c.add("monnify transfer authorize", pass, "%s · %s", out.Status, out.Message)
			}
		}
	} else {
		c.add("monnify config", skip, "MONNIFY_API_KEY / SECRET_KEY / CONTRACT_CODE not fully set")
	}

	checkDojah(ctx, c, cfg, *dojahBVN, *dojahNIN, *dojahLiveness)
	switch {
	case cfg.SendPulseConfigured():
		checkSendPulse(ctx, c, cfg, *sendTestEmail)
	case cfg.MailgunConfigured():
		checkMailgun(ctx, c, cfg, *sendTestEmail)
	default:
		checkBrevo(ctx, c, cfg, *sendTestEmail)
	}
	checkWebhookSignature(c)

	fmt.Println()
	counts := map[string]int{}
	for _, r := range c.results {
		counts[r.status]++
	}
	fmt.Printf("summary: %d pass · %d warn · %d skip · %d fail\n", counts[pass], counts[warn], counts[skip], counts[fail])
	if c.failed {
		fmt.Println("exit: FAILED")
		os.Exit(1)
	}
	fmt.Println("exit: OK")
}

func checkConfig(c *checker, cfg *config.Config) {
	if cfg.DatabaseURL == "" {
		c.add("database config", fail, "DATABASE_URL is empty")
	} else {
		c.add("database config", pass, "DATABASE_URL is set")
	}
	if len(cfg.SessionSecret) >= 32 {
		c.add("session secret", pass, "SESSION_SECRET is at least 32 chars")
	} else if cfg.IsProduction() {
		c.add("session secret", fail, "SESSION_SECRET must be at least 32 chars in production")
	} else {
		c.add("session secret", warn, "SESSION_SECRET is short; generate one before auth work")
	}
}

func checkDatabase(ctx context.Context, c *checker, cfg *config.Config) {
	pool, err := db.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		c.add("database", fail, "%v", err)
		return
	}
	defer pool.Close()
	c.add("database", pass, "connected to Neon")

	applied, pending, err := db.MigrationStatus(ctx, pool, migrations.FS)
	if err != nil {
		c.add("migrations", fail, "%v", err)
		return
	}
	if len(pending) > 0 {
		c.add("migrations", fail, "%d pending; run `make migrate`", len(pending))
		return
	}
	c.add("migrations", pass, "%d applied, none pending", len(applied))

	var clearing int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM ledger_accounts WHERE type = 'provider_clearing'`).Scan(&clearing); err != nil {
		c.add("ledger seed", fail, "%v", err)
		return
	}
	if clearing != 1 {
		c.add("ledger seed", fail, "expected 1 clearing account, found %d", clearing)
		return
	}
	c.add("ledger seed", pass, "clearing account present")
}

func checkMonnify(ctx context.Context, c *checker, client *monnify.Client) error {
	banks, err := client.Banks(ctx)
	if err != nil {
		return err
	}
	if len(banks) == 0 {
		return errors.New("bank list was empty")
	}
	c.add("monnify auth + banks", pass, "%d banks returned", len(banks))
	return nil
}

func checkNameEnquiry(ctx context.Context, c *checker, client *monnify.Client, spec string) {
	parts := strings.SplitN(spec, ":", 2)
	if len(parts) != 2 || parts[0] == "" || parts[1] == "" {
		c.add("monnify name enquiry", fail, "expected bankCode:accountNumber")
		return
	}
	out, err := client.ValidateAccount(ctx, parts[1], parts[0])
	if err != nil {
		c.add("monnify name enquiry", fail, "%v", err)
		return
	}
	c.add("monnify name enquiry", pass, "%s · %s", out.BankName, out.AccountName)
}

func checkReservedAccount(ctx context.Context, c *checker, client *monnify.Client, bvn, nin, name, email string) {
	ref := fmt.Sprintf("paysplit-probe-%d", time.Now().UnixNano())
	if email == "" {
		email = ref + "@example.com"
	}
	acct, err := client.CreateReservedAccount(ctx, monnify.ReservedAccountRequest{
		AccountReference: ref,
		AccountName:      name,
		CustomerEmail:    email,
		CustomerName:     name,
		BVN:              bvn,
		NIN:              nin,
	})
	if err != nil {
		c.add("monnify reserved account", fail, "%v", err)
		return
	}
	var accounts []string
	for _, a := range acct.Accounts {
		accounts = append(accounts, fmt.Sprintf("%s %s", a.BankName, a.AccountNumber))
	}
	c.add("monnify reserved account", pass, "%s · %s", acct.Status, strings.Join(accounts, ", "))
}

func checkTransferStatus(ctx context.Context, c *checker, client *monnify.Client, reference string) {
	out, err := client.TransferStatus(ctx, reference)
	if err != nil {
		c.add("monnify transfer status", fail, "%v", err)
		return
	}
	c.add("monnify transfer status", pass, "%s · %s · %s", out.Status, out.TransactionDescription, out.Message)
}

func checkTransfer(ctx context.Context, c *checker, client *monnify.Client, cfg *config.Config, bank, account, name, amount string) {
	if bank == "" || account == "" {
		c.add("monnify transfer", fail, "both -transfer-bank and -transfer-account are required")
		return
	}
	if cfg.MonnifyWalletAccount == "" {
		c.add("monnify transfer", warn, "set MONNIFY_WALLET_ACCOUNT to prove transfers")
		return
	}
	kobo, err := money.ParseNaira(amount)
	if err != nil {
		c.add("monnify transfer", fail, "invalid -transfer-amount: %v", err)
		return
	}
	ref := fmt.Sprintf("paysplit-transfer-probe-%d", time.Now().UnixNano())
	if name == "" {
		name = "PaySplit Probe"
	}
	out, err := client.InitiateTransfer(ctx, monnify.TransferRequest{
		Amount:                   monnify.Money(kobo),
		Reference:                ref,
		Narration:                "PaySplit sandbox transfer probe",
		DestinationBankCode:      bank,
		DestinationAccountNumber: account,
		DestinationAccountName:   name,
		SourceAccountNumber:      cfg.MonnifyWalletAccount,
	})
	if err != nil {
		msg := err.Error()
		switch {
		case strings.Contains(msg, "not permitted"):
			c.add("monnify transfer", warn, "disbursements are not enabled on this Monnify account")
		case strings.Contains(msg, "Insufficient wallet balance"):
			c.add("monnify transfer", warn, "sandbox wallet has no balance")
		default:
			c.add("monnify transfer", fail, "%v", err)
		}
		return
	}
	switch out.Status {
	case "SUCCESS", "COMPLETED":
		c.add("monnify transfer", pass, "%s · ref %s", out.Status, out.Reference)
	case "PENDING_AUTHORIZATION":
		c.add("monnify transfer", warn, "OTP required; ask Monnify to waive MFA for automated payouts")
	default:
		c.add("monnify transfer", warn, "status %s", out.Status)
	}
}

func checkDojah(ctx context.Context, c *checker, cfg *config.Config, bvn, nin, livenessFile string) {
	if !cfg.DojahConfigured() {
		c.add("dojah kyc", skip, "set DOJAH_APP_ID and DOJAH_SECRET_KEY")
		return
	}
	client := dojah.New(cfg.DojahBaseURL, cfg.DojahAppID, cfg.DojahSecretKey, cfg.DojahPublicKey)
	if cfg.DojahWidgetConfigured() {
		c.add("dojah widget keys", pass, "app id and public key present")
	} else {
		c.add("dojah widget keys", warn, "DOJAH_PUBLIC_KEY is missing; the liveness widget needs it")
	}

	// Sandbox verification is free and deterministic, so prove the credentials
	// automatically outside production. In production only run when asked.
	useTestIdentity := false
	if bvn == "" && !cfg.IsProduction() {
		bvn = "22222222222"
		useTestIdentity = true
	}
	if bvn != "" {
		req := dojah.BVNRequest{BVN: bvn}
		if useTestIdentity {
			req.FirstName, req.LastName, req.DOB = "John", "Musa", "1997-05-16"
		}
		res, err := client.ValidateBVN(ctx, req)
		if err != nil {
			c.add("dojah bvn validate", fail, "%v", err)
		} else if res.Matched {
			c.add("dojah bvn validate", pass, "matched · %s", res.IdentifierMasked)
		} else {
			c.add("dojah bvn validate", warn, "credentials valid, BVN/name did not match · %s", res.IdentifierMasked)
		}
	} else {
		c.add("dojah bvn validate", skip, "pass -dojah-bvn to run a production check")
	}

	if nin != "" {
		res, err := client.LookupNIN(ctx, dojah.NINRequest{NIN: nin})
		if err != nil {
			c.add("dojah nin lookup", fail, "%v", err)
		} else {
			c.add("dojah nin lookup", pass, "%s · %s %s", res.IdentifierMasked, res.FirstName, res.LastName)
		}
	}

	if livenessFile != "" {
		image, err := loadImage(livenessFile)
		if err != nil {
			c.add("dojah liveness", fail, "%v", err)
		} else if res, err := client.CheckLiveness(ctx, image); err != nil {
			c.add("dojah liveness", fail, "%v", err)
		} else {
			c.add("dojah liveness", pass, "passed=%t · %.1f%% · face=%t", res.Passed, res.Probability, res.FaceDetected)
		}
	}
}

func loadImage(path string) (string, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return "", err
	}
	if bytes.HasPrefix(raw, []byte("\x89PNG")) || bytes.HasPrefix(raw, []byte{0xFF, 0xD8}) {
		return base64.StdEncoding.EncodeToString(raw), nil
	}
	value := strings.TrimSpace(string(raw))
	if i := strings.Index(value, "base64,"); i >= 0 {
		value = value[i+len("base64,"):]
	}
	return value, nil
}

func checkSendPulse(ctx context.Context, c *checker, cfg *config.Config, sendTo string) {
	client := sendpulse.New(cfg.SendPulseBaseURL, cfg.SendPulseClientID, cfg.SendPulseClientSecret, cfg.SendPulseFromEmail, cfg.SendPulseFromName)
	senders, err := client.Senders(ctx)
	if err != nil {
		c.add("sendpulse email", fail, "%v", err)
		return
	}
	found := false
	for _, sender := range senders {
		if strings.EqualFold(sender, cfg.SendPulseFromEmail) {
			found = true
		}
	}
	if !found {
		c.add("sendpulse sender", fail, "%s is not a verified sender; available: %s", cfg.SendPulseFromEmail, strings.Join(senders, ", "))
		return
	}
	c.add("sendpulse sender", pass, "%s is verified", cfg.SendPulseFromEmail)

	if sendTo == "" {
		c.add("sendpulse email", pass, "credentials valid; pass -send-test-email to send")
		return
	}
	id, err := client.Send(ctx, sendpulse.Email{
		ToEmail: sendTo,
		Subject: "PaySplit email check",
		HTML:    "<p>This is a PaySplit provider check.</p>",
		Text:    "This is a PaySplit provider check.",
	})
	if err != nil {
		c.add("sendpulse email", fail, "%v", err)
		return
	}
	c.add("sendpulse email", pass, "sent to %s (id %s)", sendTo, id)
}

func checkMailgun(ctx context.Context, c *checker, cfg *config.Config, sendTo string) {
	client := mailgun.New(cfg.MailgunBaseURL, cfg.MailgunDomain, cfg.MailgunAPIKey, cfg.MailgunFrom)
	domain, err := client.CheckDomain(ctx)
	if err != nil {
		c.add("mailgun domain", fail, "%v", err)
		return
	}
	if domain.State != "active" {
		c.add("mailgun domain", fail, "%s is %s; verify the DNS records", domain.Name, domain.State)
		return
	}
	note := domain.Type
	if domain.Type == "sandbox" {
		note = "sandbox · only authorised recipients can receive"
	}
	c.add("mailgun domain", pass, "%s · %s", domain.Name, note)
	if sendTo == "" {
		c.add("mailgun email", pass, "domain active; pass -send-test-email to send")
		return
	}
	id, err := client.Send(ctx, mailgun.Email{
		ToEmail: sendTo,
		Subject: "PaySplit email check",
		HTML:    "<p>This is a PaySplit provider check.</p>",
		Text:    "This is a PaySplit provider check.",
	})
	if err != nil {
		c.add("mailgun email", fail, "%v", err)
		return
	}
	c.add("mailgun email", pass, "sent to %s (id %s)", sendTo, id)
}

func checkBrevo(ctx context.Context, c *checker, cfg *config.Config, sendTo string) {
	if !cfg.BrevoConfigured() {
		c.add("brevo email", skip, "BREVO_API_KEY not set")
		return
	}
	client := brevo.New(cfg.BrevoAPIKey, cfg.BrevoSenderEmail, cfg.BrevoSenderName)
	email, err := client.Account(ctx)
	if err != nil {
		c.add("brevo email", fail, "%v", err)
		return
	}
	if sendTo == "" {
		c.add("brevo email", pass, "key valid for %s", email)
		return
	}
	id, err := client.Send(ctx, brevo.Email{
		ToEmail: sendTo,
		Subject: "PaySplit sandbox email check",
		HTML:    "<p>This is a PaySplit provider check.</p>",
		Text:    "This is a PaySplit provider check.",
	})
	if err != nil {
		c.add("brevo email", fail, "%v", err)
		return
	}
	c.add("brevo email", pass, "sent to %s (id %s)", sendTo, id)
}

func checkWebhookSignature(c *checker) {
	const (
		secret   = "31e093ec99d48c99502b2a72f4ffaefd"
		body     = `{"eventType":"SUCCESSFUL_TRANSACTION","eventData":{"transactionReference":"MNFY|20261118120000|000001","paymentReference":"order-1001","paidOn":"2026-11-18 12:00:00.0","amountPaid":5000.00,"settlementAmount":4925.00,"paymentStatus":"PAID","customer":{"email":"customer@example.com","name":"Ada Customer"}}}`
		expected = "5269d75e9a91bbc1b290d81409e2f454877c04f32074eb935f250fd128aa392800200f96f30e475de50e948abcec0d0df0d851195c9ac23e60e1d2877bebb8af"
	)
	if monnify.ComputeSignature(secret, []byte(body)) == expected {
		c.add("webhook signature", pass, "HMAC-SHA512 test vector matches")
	} else {
		c.add("webhook signature", fail, "HMAC-SHA512 test vector mismatch")
	}
}

func mask(s string) string {
	if s == "" {
		return "(empty)"
	}
	if len(s) <= 4 {
		return "****"
	}
	return "****" + s[len(s)-4:]
}
