package com.orbitastra.backend.models.identity;

import java.time.Instant;

import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.CompoundIndexes;
import org.springframework.data.mongodb.core.mapping.Document;

import com.orbitastra.backend.models.base.AuditedDocument;
import com.orbitastra.backend.models.common.enums.SchoolLocale;
import com.orbitastra.backend.models.common.enums.SchoolTimeZone;
import com.orbitastra.backend.models.identity.enums.UserAccountStatus;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.experimental.SuperBuilder;

/**
 * One person's login.
 *
 * <p><b>It holds nothing about any school.</b> Which schools the person belongs to, who they are in
 * each one and what they may do there are all in SchoolMembership, one row per school. An account
 * with no membership has no school yet, which is how every school owner starts after sign-up.
 *
 * <p>It was split this way on 2026-12-17. Before that the school, the person and the roles were
 * fields here, so a teacher who was also a parent, or a parent with children at two schools, could
 * not be stored: one email can have only one account.
 *
 * <p>{@code fullName} is kept here because a person who has just signed up has no Staff record
 * yet to hold their name. Inside a school, the name comes from the Staff, Guardian or Student
 * record.
 *
 * <p>Sign-in is by email or by phone number, and at least one of the two must be
 * filled in. <b>Both are unique across the whole platform</b>, not per school, so sign-in needs no
 * school name: the email or phone alone finds the account. Both are kept in a tidied-up form in {@code normalizedEmail} and
 * {@code normalizedPhone} so that "Priya@School.in" and "priya@school.in" are
 * recognised as the same person. Those tidied fields are for finding the account
 * only; what is shown on screen comes from the Staff or Guardian record.
 *
 * <p>The password is only ever kept as {@code passwordHash}, made with a slow
 * hashing algorithm such as bcrypt or argon2. The real password is never saved,
 * never logged and never sent back out, not even to an administrator. Anybody who
 * needs to get somebody back in resets the password instead of reading it.
 *
 * <p>This account is not tied to an academic year. A teacher signing in during
 * April 2027 uses the same account they used in 2026.
 *
 * <p>The 6-digit codes that prove an email, reset a password or accept an invite are in OneTimeCode.
 *
 * <p>{@code failedLoginCount} and {@code lockedUntil} are what hold the door shut
 * after too many wrong passwords. The count goes back to zero on any successful
 * sign-in. This is a delay, not a punishment, and it clears by itself.
 *
 * <p>{@code passwordChangedAt} matters more than it looks. Changing a password
 * must end every open session on every device, and comparing a session's start
 * time against this field is how that is done.
 *
 * <p>The service checks that at least one of email or phone is present, and that a password follows
 * the password rules before it is hashed.
 */
@Document(collection = "user_accounts")
@CompoundIndexes({
        @CompoundIndex(
                name = "account_email_uniq",
                def = "{'normalizedEmail': 1}",
                unique = true,
                partialFilter = "{'normalizedEmail': {'$type': 'string'}}"),
        @CompoundIndex(
                name = "account_phone_uniq",
                def = "{'normalizedPhone': 1}",
                unique = true,
                partialFilter = "{'normalizedPhone': {'$type': 'string'}}"),
        // Sign-up (#1) counts the new accounts made from one computer in the last day. Only
        // accounts made by sign-up have the address, so the rest stay out of this index.
        @CompoundIndex(
                name = "account_sign_up_ip",
                def = "{'signUpIpAddress': 1, 'createdAt': 1}",
                partialFilter = "{'signUpIpAddress': {'$type': 'string'}}"),
        // The platform users list (#20). Only platform users are in it, so it stays tiny.
        @CompoundIndex(
                name = "account_platform_user",
                def = "{'platformUserSince': 1}",
                partialFilter = "{'platformUser': true}")
})
@Data
@EqualsAndHashCode(callSuper = true)
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
public class UserAccount extends AuditedDocument {

    // The person's name, as typed at sign-up or on the invite. Example: "Sunita Rao"
    @NotBlank
    private String fullName;

    // Email tidied to lower case with spaces trimmed, used to find the account
    // at sign-in. Null when the person signs in by phone.
    // Example: "priya.sharma@orbitastra.edu.in"
    //!we will pass email id and phone number during the 
    private String normalizedEmail;

    // Phone tidied to international form, used to find the account at sign-in.
    // Null when the person signs in by email. Example: "+919876543210"
    private String normalizedPhone;

    // When the person proved the email is theirs with a code. Null until then; a school owner
    // cannot set up a school before it is set. Example: 2026-11-30T06:20:00Z
    private Instant emailVerifiedAt;

    // When the person proved the phone is theirs. Always null for now, because we do not send SMS
    // yet. Example: 2027-04-10T06:20:00Z
    private Instant phoneVerifiedAt;

    // The password after slow hashing. The real password is never saved.
    // Null while the account is still INVITED. Example: "$2b$12$Xy7f..."
    private String passwordHash;

    // Example: UserAccountStatus.ACTIVE
    @NotNull
    @Builder.Default
    private UserAccountStatus status = UserAccountStatus.INVITED;

    // True when the person has to pick a new password before doing anything
    // else, such as after an administrator reset it. Example: false
    @NotNull
    @Builder.Default
    private Boolean mustChangePassword = false;

    // When the password was last changed. Any session that started before this
    // moment is no longer valid. Example: 2026-08-14T06:20:00Z
    private Instant passwordChangedAt;

    // Wrong passwords in a row. Goes back to zero on any successful sign-in.
    // Example: 0
    @NotNull
    @Builder.Default
    private Integer failedLoginCount = 0;

    // Sign-in is refused until this moment. Null when the account is not held
    // shut. Example: 2026-08-14T07:05:00Z
    private Instant lockedUntil;

    // Last successful sign-in. Example: 2026-08-14T05:40:00Z
    private Instant lastLoginAt;


    // Language this person wants the app and their messages in.
    // Example: SchoolLocale.EN_IN
    private SchoolLocale preferredLanguage;

    // Time zone used to show dates and to decide when to send them a message.
    // Example: SchoolTimeZone.ASIA_KOLKATA
    private SchoolTimeZone timeZone;

    // Whether this person has to give a second factor as well as a password.
    // The factors themselves are not modelled yet. Example: false
    @NotNull
    @Builder.Default
    private Boolean twoFactorRequired = false;

    // Links to the UserAccount.id that suspended or closed the account.
    // Example: "67aa15d9dc3f7d0055555555"
    private String statusChangedByDocsId;

    // Example: 2026-08-14T09:15:00Z
    private Instant statusChangedAt;

    // Needed whenever the status becomes SUSPENDED or DISABLED.
    // Example: "Asked us to close their login."
    private String statusReason;


    //! for the platform users
    // True for somebody who runs the platform itself: plans, schools, subscriptions. Everything
    // under /platform/** is refused to anybody else. It has nothing to do with schools: a platform
    // user needs no membership, and gets none.
    // NEVER read from a request body. The first one is set by hand in the database; later ones by a
    // platform user, through #19. Example: false
    @NotNull
    @Builder.Default
    private Boolean platformUser = false;

    // When platformUser was made true. Null for everybody else. Example: 2026-12-23T06:20:00Z
    private Instant platformUserSince;

    // The platform user who made this account a platform user, through #19. Null for the first one,
    // who was set by hand in the database. Example: "6765a1f0c2b3d4e5f6a7b8c9"
    private String platformUserAddedByDocsId;

    // The internet address of the computer that made this account through sign-up (#1). Used only
    // to stop one computer making a lot of accounts, which would use up the day's free emails.
    // Null for accounts made by an invite or by a platform user. Example: "203.0.113.25"
    private String signUpIpAddress;
}
