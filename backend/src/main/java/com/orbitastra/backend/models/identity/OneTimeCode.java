package com.orbitastra.backend.models.identity;

import java.time.Instant;

import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.CompoundIndexes;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import com.orbitastra.backend.models.base.AuditedDocument;
import com.orbitastra.backend.models.identity.enums.OneTimeCodePurpose;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.experimental.SuperBuilder;

/**
 * One 6-digit code waiting to be used — to prove an email, choose a new password or accept an
 * invite.
 *
 * <p><b>Each purpose has its own row.</b> Codes are not kept on UserAccount because an account could
 * then hold only one, and anybody who typed a teacher's email into "forgot password" would wipe out
 * that teacher's waiting invite. An invite also names its membership, so invites from two schools
 * do not replace each other.
 *
 * <p>Asking for a new code changes the same row: new hash, new end time, wrong tries back to zero.
 * A row is deleted as soon as its code is used.
 *
 * <p><b>The hash is made with a secret kept on the server (HMAC-SHA256), not plain SHA-256.</b> There
 * are only a million 6-digit codes, so anybody with a copy of plain hashes could try them all in a
 * moment. Without the server's secret they cannot.
 *
 * <p>The service refuses a code that is wrong, past {@code expiresAt}, for another purpose, or has
 * had five wrong tries. It also limits how often a new code can be asked for, because every new code
 * gives five more guesses. MongoDB deletes a row by itself (a TTL index) one hour after
 * {@code expiresAt}. Not sooner, because the "five codes an hour" count is kept on this row, and not
 * later, because nothing needs it after that. The code stops working at {@code expiresAt} anyway: the
 * service always checks it, since MongoDB only deletes about once a minute, and only once the indexes
 * are built.
 */
@Document(collection = "one_time_codes")
@CompoundIndexes({
        // One waiting code per purpose, and per membership for an invite. Purposes with no
        // membership count as one empty value, so they are kept to one row as well.
        @CompoundIndex(
                name = "account_code_purpose_uniq",
                def = "{'userAccountDocsId': 1, 'purpose': 1, 'schoolMembershipDocsId': 1}",
                unique = true)
})
@Data
@EqualsAndHashCode(callSuper = true)
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
public class OneTimeCode extends AuditedDocument {

    // Links to UserAccount.id. Example: "67b11223dc3f7d0011223344"
    @NotBlank
    private String userAccountDocsId;

    // What the code is for. Example: OneTimeCodePurpose.VERIFY_EMAIL
    @NotNull
    private OneTimeCodePurpose purpose;

    // Links to SchoolMembership.id. Only for INVITE, and empty for the others.
    // Example: "67b11223dc3f7d0099887766"
    private String schoolMembershipDocsId;

    // HMAC-SHA256 of the code, made with the server's secret. The code itself is never saved.
    // Example: "9f86d081884c7d65..."
    @NotBlank
    private String codeHash;

    // When the code stops working. Example: 2026-12-17T06:35:00Z
    @NotNull
    // "1h": deleted an hour after expiresAt, so the "five codes an hour" count is kept until it ends.
    @Indexed(name = "one_time_code_expiry_ttl", expireAfter = "1h")
    private Instant expiresAt;

    // Wrong tries at this code. After five it stops working. Example: 0
    @NotNull
    @Builder.Default
    private Integer wrongTries = 0;

    // When the latest code was made. A new one is refused for a minute after this.
    // Example: 2026-12-17T06:20:00Z
    @NotNull
    private Instant lastRequestedAt;

    // How many codes were asked for since requestCountStartedAt. Example: 2
    @NotNull
    @Builder.Default
    private Integer requestCount = 1;

    // When this count began. It starts again after an hour. Example: 2026-12-17T06:00:00Z
    @NotNull
    private Instant requestCountStartedAt;
}
