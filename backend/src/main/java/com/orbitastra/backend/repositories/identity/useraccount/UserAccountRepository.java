package com.orbitastra.backend.repositories.identity.useraccount;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.data.mongodb.repository.MongoRepository;

import com.orbitastra.backend.models.identity.UserAccount;

/**
 * Reads and writes logins.
 *
 * <p><b>Nothing here takes a school</b>, unlike most repositories in this project. An account belongs
 * to a person, not to a school, and an email or phone is unique across the whole platform.
 */
public interface UserAccountRepository extends MongoRepository<UserAccount, String> {

    /** The account with this email. Tidy the email first: trimmed and lower case. */
    Optional<UserAccount> findByNormalizedEmail(String normalizedEmail);

    /** The account with this phone. Tidy the phone first: "+919876543210". */
    Optional<UserAccount> findByNormalizedPhone(String normalizedPhone);

    /** Every platform user, the oldest first. */
    List<UserAccount> findByPlatformUserTrueOrderByPlatformUserSinceAsc();

    /** Accounts made by sign-up from this internet address since this time. At most a handful. */
    List<UserAccount> findBySignUpIpAddressAndCreatedAtAfter(String signUpIpAddress, Instant after);
}
