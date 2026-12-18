package com.orbitastra.backend.common.mail;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Sends one plain-text email.
 *
 * <p>With {@code app.mail.enabled=false} nothing is sent. The whole email is written to the server
 * log instead, so development needs no mail account and costs nothing.
 *
 * <p><b>It never throws when an email cannot be sent.</b> It returns false and the caller decides
 * what to tell the person. A mail server being down for a minute must not undo a sign-up.
 *
 * <p>Call it LAST, after every save. An email cannot be taken back if a save then fails.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class EmailSender {

    // Spring only makes a JavaMailSender when spring.mail.host is set, so it may be missing.
    private final ObjectProvider<JavaMailSender> mailSender;

    // True when emails really go out. False writes them to the log instead.
    @Value("${app.mail.enabled:false}")
    private boolean enabled;

    // The address emails come from. Example: "no-reply@orbitsphere.in"
    @Value("${app.mail.from:}")
    private String from;

    /** Checks the settings when the app starts, so a missing one is not found by the first person to sign up. */
    @PostConstruct
    void checkSettings() {
        if (!enabled) {
            log.warn("Email is switched off (app.mail.enabled=false). Emails, including 6-digit "
                    + "codes, are written to this log instead. Switch it on in production.");
            return;
        }
        if (mailSender.getIfAvailable() == null || from.isBlank()) {
            throw new IllegalStateException("app.mail.enabled is true, but spring.mail.host or "
                    + "app.mail.from is not set. Set both, or switch email off.");
        }
    }

    /** Whether emails really go out. False means they are only written to the log. */
    public boolean isEnabled() {
        return enabled;
    }

    /** Sends the email. True when the mail server took it, false when it was not sent. */
    public boolean send(String to, String subject, String text) {
        if (!enabled) {
            log.info("[send] Email is switched off, so this was NOT sent.\nTo: {}\nSubject: {}\n{}",
                    to, subject, text);
            return false;
        }

        SimpleMailMessage email = new SimpleMailMessage();
        email.setFrom(from);
        email.setTo(to);
        email.setSubject(subject);
        email.setText(text);

        try {
            mailSender.getObject().send(email);
            return true;
        } catch (MailException couldNotSend) {
            // The text is left out of this line on purpose: it may hold a code.
            log.error("[send] Could not send the email '{}'", subject, couldNotSend);
            return false;
        }
    }
}
