package com.orbitastra.backend.services.identity;

import java.time.Duration;
import java.time.Instant;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.orbitastra.backend.common.error.exception.ApiException;
import com.orbitastra.backend.common.mail.EmailSender;
import com.orbitastra.backend.common.text.TextHelper;
import com.orbitastra.backend.dto.identity.auth.request.SignUpRequest;
import com.orbitastra.backend.dto.identity.auth.response.SignUpResponse;
import com.orbitastra.backend.models.identity.OneTimeCode;
import com.orbitastra.backend.models.identity.UserAccount;
import com.orbitastra.backend.models.identity.enums.OneTimeCodePurpose;
import com.orbitastra.backend.models.identity.enums.UserAccountStatus;
import com.orbitastra.backend.repositories.identity.onetimecode.OneTimeCodeRepository;
import com.orbitastra.backend.repositories.identity.useraccount.UserAccountRepository;
import com.orbitastra.backend.services.identity.utils.AuthServiceUtils;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Sign up, sign in and everything around a person's login. The plan is in
 * {@code controllers/identity/README.md}.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {

    private static final Duration EMAIL_CODE_WORKS_FOR = Duration.ofMinutes(15);

    private final UserAccountRepository accounts;
    private final OneTimeCodeRepository codes;
    private final AuthServiceUtils utils;
    private final EmailSender emails;

    // Slow on purpose: it makes guessing passwords from a stolen database take very long.
    private final BCryptPasswordEncoder passwords = new BCryptPasswordEncoder();

    /**
     * Endpoint #1 — a school owner makes their own login.
     *
     * <p>The account starts PENDING_VERIFICATION, with no school, and a 6-digit code is emailed.
     *
     * <p><b>Signing up again before entering the code is allowed.</b> Nobody has proved that the email
     * is theirs yet, so the name, phone and password are replaced and a new code is sent. Otherwise
     * anybody could type somebody else's email and block them from ever signing up.
     *
     * <p>{@code @Transactional}: if one save fails, all of them are undone. The email is sent last, so
     * a failed save stops the method before any email goes out.
     */
    @Transactional
    public SignUpResponse signUp(SignUpRequest request) {

        //! Step 1 - tidy what was typed, and check it
        log.info("[signUp] Step 1: Checking the email, phone and password");
        String email = TextHelper.lowercaseOrNull(request.emailAddress());
        String phone = utils.normalisePhone(request.phoneNumber());
        utils.checkPassword(request.password(), email, phone);

        //! Step 2 - the email must not belong to a finished account
        log.info("[signUp] Step 2: Making sure the email and phone are not already used");
        // TODO: read user account
        UserAccount unfinished = accounts.findByNormalizedEmail(email).orElse(null);
        if (unfinished != null && unfinished.getStatus() != UserAccountStatus.PENDING_VERIFICATION) {
            throw ApiException.conflict("LOGIN_TAKEN",
                    "There is already an account with this email. Sign in, or use 'Forgot password'.");
        }

        //! Step 3 - nor the phone. An unfinished sign-up does not get to keep a phone: somebody who
        //! mistyped their email must be able to start again with the same number.
        UserAccount phoneHolder = null;
        if (phone != null) {
            // TODO: read user account
            phoneHolder = accounts.findByNormalizedPhone(phone).orElse(null);
        }
        boolean heldByAnother = phoneHolder != null && (unfinished == null || !phoneHolder.getId().equals(unfinished.getId()));
        if (heldByAnother && phoneHolder.getStatus() != UserAccountStatus.PENDING_VERIFICATION) {
            throw ApiException.conflict("LOGIN_TAKEN",
                    "There is already an account with this phone number. Sign in with it, or sign up "
                            + "without a phone number.");
        }
        UserAccount losesPhone = heldByAnother ? phoneHolder : null;

        //! Step 4 - not too many codes for one email
        Instant now = Instant.now();
        OneTimeCode waiting = null;
        if (unfinished != null) {
            // TODO: read one time code
            waiting = codes.findByUserAccountDocsIdAndPurpose(unfinished.getId(), OneTimeCodePurpose.VERIFY_EMAIL).orElse(null);
        }
        if (waiting != null) {
            utils.checkCodeNotAskedTooOften(waiting, now);
        }

        //! Step 5 - get the account and the code ready
        log.info("[signUp] Step 3: Preparing the account and a 6-digit code");
        UserAccount account = unfinished != null ? unfinished : UserAccount.builder().normalizedEmail(email).build();

        account.setFullName(request.fullName().trim());
        account.setNormalizedPhone(phone);
        account.setPasswordHash(passwords.encode(request.password()));
        account.setPasswordChangedAt(now);
        account.setStatus(UserAccountStatus.PENDING_VERIFICATION);

        String code = utils.newCode();
        OneTimeCode codeRow = waiting != null
                ? waiting
                : OneTimeCode.builder().purpose(OneTimeCodePurpose.VERIFY_EMAIL).build();
        utils.putNewCodeOn(codeRow, code, EMAIL_CODE_WORKS_FOR, now);

        //! Step 6 - save them together, so there is never an account without its code
        log.info("[signUp] Step 4: Saving the account and its code");
        if (losesPhone != null) {
            losesPhone.setNormalizedPhone(null);
            // TODO: update user account
            accounts.save(losesPhone);
        }

        // TODO: insert or update user account
        UserAccount saved = accounts.save(account);

        codeRow.setUserAccountDocsId(saved.getId());
        // TODO: insert or update one time code
        codes.save(codeRow);

        //! Step 7 - send the code. Always the LAST thing: an email cannot be taken back.
        log.info("[signUp] Step 5: Sending the code for account {}", account.getId());
        long minutes = EMAIL_CODE_WORKS_FOR.toMinutes();
        
        boolean sent = emails.send(email, "Your Orbit Sphere code", "Your code is " + code + "\n\n"
                        + "Enter it to finish signing up. It works for " + minutes + " minutes.\n\n"
                        + "If you did not sign up, you can ignore this email.");

        String nextStep;
        if (sent) {
            nextStep = "We sent a 6-digit code to " + email + ". It works for " + minutes
                    + " minutes.";
        } else if (emails.isEnabled()) {
            nextStep = "Your account is saved, but we could not send the email. Wait a minute, then "
                    + "ask for a new code.";
        } else {
            nextStep = "Email is switched off on this server, so the 6-digit code is in the server "
                    + "log. It works for " + minutes + " minutes.";
        }

        return new SignUpResponse(account.getId(), account.getStatus(), sent, nextStep);
    }
}
