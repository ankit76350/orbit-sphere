package com.orbitastra.backend.services.identity;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.orbitastra.backend.common.error.exception.ApiException;
import com.orbitastra.backend.common.mail.EmailSender;
import com.orbitastra.backend.common.text.TextHelper;
import com.orbitastra.backend.common.time.Dates;
import com.orbitastra.backend.dto.identity.staffaccess.request.InviteStaffRequest;
import com.orbitastra.backend.dto.identity.staffaccess.response.InviteStaffResponse;
import com.orbitastra.backend.models.core.School;
import com.orbitastra.backend.models.identity.AuthSession;
import com.orbitastra.backend.models.identity.OneTimeCode;
import com.orbitastra.backend.models.identity.Role;
import com.orbitastra.backend.models.identity.SchoolMembership;
import com.orbitastra.backend.models.identity.UserAccount;
import com.orbitastra.backend.models.identity.embedded.RoleDefinition;
import com.orbitastra.backend.models.identity.enums.MembershipStatus;
import com.orbitastra.backend.models.identity.enums.OneTimeCodePurpose;
import com.orbitastra.backend.models.identity.enums.PersonType;
import com.orbitastra.backend.models.identity.enums.UserAccountStatus;
import com.orbitastra.backend.models.people.staff.Staff;
import com.orbitastra.backend.repositories.identity.RoleRepository;
import com.orbitastra.backend.repositories.identity.authsession.AuthSessionRepository;
import com.orbitastra.backend.repositories.identity.onetimecode.OneTimeCodeRepository;
import com.orbitastra.backend.repositories.identity.schoolmembership.SchoolMembershipRepository;
import com.orbitastra.backend.repositories.identity.useraccount.UserAccountRepository;
import com.orbitastra.backend.repositories.people.staff.StaffRepository;
import com.orbitastra.backend.services.identity.utils.AuthServiceUtils;
import com.orbitastra.backend.services.identity.utils.SchoolAccessServiceUtils;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Staff access: a school bringing its own people in, and managing who can use it (#12 to #16).
 *
 * <p>Only a SCHOOL_ADMIN of the school that is open in the sign-in may use these. A school only ever
 * changes its own memberships, never somebody's login: the password is always the person's own.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SchoolAccessService {

    /** How long an invite code works. */
    public static final Duration INVITE_CODE_WORKS_FOR = Duration.ofDays(7);

    /** The role that may manage who uses the school. */
    private static final String ADMIN_ROLE = "SCHOOL_ADMIN";

    private final AuthSessionRepository sessions;
    private final UserAccountRepository accounts;
    private final SchoolMembershipRepository memberships;
    private final OneTimeCodeRepository codes;
    private final StaffRepository staff;
    private final RoleRepository roles;
    private final AuthServiceUtils utils;
    private final SchoolAccessServiceUtils accessUtils;
    private final EmailSender emails;

    /**
     * Endpoint #12 — invite a staff member to use the school, with the roles they will have.
     *
     * <p>The email and phone come from their staff record. If either already has an Orbit Sphere login
     * (a teacher who also works at another school, or a parent here), the invite joins that login, and
     * they accept with their own password. Otherwise a new login is made, INVITED, with no password.
     *
     * <p>A 6-digit code that works for 7 days goes to their email. Somebody with no email and no other
     * school gets the code shown to the admin instead, once. Somebody already invited and not yet
     * joined is sent a new code, and their roles are replaced.
     *
     * <p>{@code @Transactional}: the login, the membership and the code are saved together. The email is
     * sent last.
     *
     * @param school        the school open in the sign-in; the controller has already checked it is
     *                      live and paying
     * @param accountDocsId from the idtoken, or null when there is none
     * @param sessionDocsId from the idtoken, or null when there is none
     */
    @Transactional
    public InviteStaffResponse inviteStaff(School school, String accountDocsId, String sessionDocsId,
            String staffDocsId, InviteStaffRequest request) {

        //! Step 1 - there has to be an open sign-in. The same check as #5.
        log.info("[inviteStaff] Step 1: Checking the sign-in of account {}", accountDocsId);
        if (accountDocsId == null || sessionDocsId == null) {
            throw ApiException.unauthorized("NOT_SIGNED_IN",
                    "Nobody is signed in on this browser. Sign in first.");
        }
        // TODO: read auth session
        AuthSession session = sessions.findById(sessionDocsId).orElse(null);
        Instant now = Instant.now();
        boolean sessionOpen = session != null
                && accountDocsId.equals(session.getUserAccountDocsId())
                && Boolean.TRUE.equals(session.getActive())
                && now.isBefore(session.getExpiresAt());

        // TODO: read user account
        UserAccount admin = sessionOpen ? accounts.findById(accountDocsId).orElse(null) : null;
        boolean startedBeforePasswordChange = admin != null
                && admin.getPasswordChangedAt() != null
                && session.getAuthenticatedAt().isBefore(admin.getPasswordChangedAt());
        if (admin == null || startedBeforePasswordChange) {
            throw ApiException.unauthorized("NOT_SIGNED_IN",
                    "This sign-in has ended: you signed out, it ran out, or the password was "
                            + "changed. Sign in again.");
        }
        if (admin.getStatus() != UserAccountStatus.ACTIVE) {
            throw ApiException.forbidden("ACCOUNT_NOT_ACTIVE",
                    "This login has been turned off. Contact support.");
        }

        //! Step 2 - the person inviting must be an active SCHOOL_ADMIN of this school
        log.info("[inviteStaff] Step 2: Checking account {} may manage access to school {}", accountDocsId,
                school.getId());
        String adminMembershipDocsId = session.getSchoolMembershipDocsId();
        // TODO: read school membership
        SchoolMembership adminMembership = adminMembershipDocsId == null ? null
                : memberships.findById(adminMembershipDocsId).orElse(null);
        boolean isAdmin = adminMembership != null
                && school.getId().equals(adminMembership.getSchoolId())
                && accountDocsId.equals(adminMembership.getUserAccountDocsId())
                && adminMembership.getStatus() == MembershipStatus.ACTIVE
                && adminMembership.getRoleKeys().contains(ADMIN_ROLE);
        if (!isAdmin) {
            throw ApiException.forbidden("NOT_ALLOWED",
                    "Only a school admin can invite staff. Ask somebody with the " + ADMIN_ROLE
                            + " role to do it.");
        }

        //! Step 3 - the staff member, in this school only
        log.info("[inviteStaff] Step 3: Finding staff member {}", staffDocsId);
        // TODO: read staff
        Staff person = staff.findByIdAndSchoolId(staffDocsId, school.getId())
                .orElseThrow(() -> ApiException.notFound("STAFF_NOT_FOUND",
                        "No staff member with this id in your school. Add them as staff first."));

        //! Step 4 - every role must be an active role of this school. Repeats are dropped.
        List<String> roleKeys = new ArrayList<>(new LinkedHashSet<>(
                request.roleKeys().stream().map(String::trim).toList()));
        // TODO: read roles
        Role schoolRoles = roles.findBySchoolId(school.getId()).orElse(null);
        Set<String> activeKeys = schoolRoles == null ? Set.of()
                : schoolRoles.getRoles().stream()
                        .filter(role -> Boolean.TRUE.equals(role.getActive()))
                        .map(RoleDefinition::getRoleKey)
                        .collect(Collectors.toSet());
        List<String> unknown = roleKeys.stream().filter(key -> !activeKeys.contains(key)).toList();
        if (!unknown.isEmpty()) {
            throw ApiException.badRequest("ROLE_NOT_FOUND",
                    "These are not active roles of your school: " + String.join(", ", unknown)
                            + ". Your school's roles are: " + String.join(", ", activeKeys.stream().sorted().toList())
                            + ".");
        }

        //! Step 5 - have they been given a login here already? Waiting on an invite means send it
        //! again; anything else means they already have one.
        // TODO: read school membership
        SchoolMembership membership = memberships
                .findBySchoolIdAndPersonTypeAndPersonDocsId(school.getId(), PersonType.STAFF, person.getId())
                .orElse(null);
        boolean sentAgain = membership != null;
        if (sentAgain && membership.getStatus() != MembershipStatus.INVITED) {
            throw ApiException.conflict("ALREADY_HAS_LOGIN",
                    person.getFullName() + " already has a login for this school, and it is "
                            + membership.getStatus() + ". There is nothing to invite. Their roles and access "
                            + "are changed from the list of people who can use the school.");
        }

        //! Step 6 - the login the invite joins: the one already invited, or the one their email or
        //! phone already has, or none and a new one is made
        log.info("[inviteStaff] Step 4: Finding the login for staff member {}", person.getId());
        String staffEmail = TextHelper.lowercaseOrNull(person.getEmailAddress());
        String staffPhone = person.getPhoneNumber();
        UserAccount account;
        if (sentAgain) {
            // TODO: read user account
            account = accounts.findById(membership.getUserAccountDocsId()).orElse(null);
        } else {
            if (staffEmail == null && staffPhone == null) {
                throw ApiException.badRequest("STAFF_HAS_NO_EMAIL_OR_PHONE",
                        person.getFullName() + " has no email and no phone on their staff record, so "
                                + "they would have nothing to sign in with. Add one to the staff record first.");
            }
            // TODO: read user account
            UserAccount byEmail = staffEmail == null ? null : accounts.findByNormalizedEmail(staffEmail).orElse(null);
            // TODO: read user account
            UserAccount byPhone = staffPhone == null ? null : accounts.findByNormalizedPhone(staffPhone).orElse(null);
            if (byEmail != null && byPhone != null && !byEmail.getId().equals(byPhone.getId())) {
                throw ApiException.conflict("EMAIL_AND_PHONE_ON_TWO_LOGINS",
                        "The email and the phone on " + person.getFullName() + "'s staff record belong to "
                                + "two different Orbit Sphere logins. Correct the staff record so both are "
                                + "this person's own, then invite again.");
            }
            account = byEmail != null ? byEmail : byPhone;
        }
        boolean hadLoginAlready = account != null && account.getStatus() != UserAccountStatus.INVITED;
        if (account != null && (account.getStatus() == UserAccountStatus.SUSPENDED
                || account.getStatus() == UserAccountStatus.DISABLED)) {
            throw ApiException.conflict("LOGIN_NOT_ACTIVE",
                    person.getFullName() + "'s Orbit Sphere login has been turned off, so they cannot be "
                            + "invited. Contact support.");
        }

        //! Step 7 - the other schools of that login: it may not be staff here twice, and a code is
        //! only shown to the admin when it is in no other school
        // TODO: read school memberships
        List<SchoolMembership> theirMemberships = account == null ? List.of()
                : memberships.findByUserAccountDocsId(account.getId());
        boolean staffHereAlready = theirMemberships.stream().anyMatch(m -> school.getId().equals(m.getSchoolId())
                && m.getPersonType() == PersonType.STAFF && !person.getId().equals(m.getPersonDocsId()));
        if (staffHereAlready) {
            throw ApiException.conflict("LOGIN_USED_BY_OTHER_STAFF",
                    "The email or phone on " + person.getFullName() + "'s staff record is already the login "
                            + "of another staff member of this school. Correct the staff record first.");
        }
        boolean inOtherSchool = theirMemberships.stream().anyMatch(m -> !school.getId().equals(m.getSchoolId()));

        //! Step 8 - where the code goes: the login's own email, else the one on the staff record. With
        //! neither, the admin sees it, but only when no other school uses that login: otherwise this
        //! school's admin could get into it.
        String sendTo = account != null && account.getNormalizedEmail() != null ? account.getNormalizedEmail() : staffEmail;
        boolean showCode = sendTo == null && !inOtherSchool;
        if (sendTo == null && inOtherSchool) {
            throw ApiException.conflict("NO_WAY_TO_SEND_CODE",
                    person.getFullName() + " has no email, and their login is used by another school, so "
                            + "the code cannot be shown to you. Add an email to their staff record, then "
                            + "invite again.");
        }

        //! Step 9 - not too many codes. Only a code sent again can be too soon.
        OneTimeCode codeRow = null;
        if (sentAgain && account != null) {
            // TODO: read one time code
            codeRow = codes.findByUserAccountDocsIdAndPurposeAndSchoolMembershipDocsId(
                    account.getId(), OneTimeCodePurpose.INVITE, membership.getId()).orElse(null);
        }
        if (codeRow != null) {
            utils.checkCodeNotAskedTooOften(codeRow, now);
        }

        //! Step 10 - get the login, the membership and the code ready
        log.info("[inviteStaff] Step 5: Preparing the invite for staff member {}", person.getId());
        if (account == null) {
            account = UserAccount.builder()
                    .fullName(person.getFullName())
                    .normalizedEmail(staffEmail)
                    .normalizedPhone(staffPhone)
                    .status(UserAccountStatus.INVITED)
                    .build();
        }
        if (membership == null) {
            membership = SchoolMembership.builder()
                    .schoolId(school.getId())
                    .personType(PersonType.STAFF)
                    .personDocsId(person.getId())
                    .status(MembershipStatus.INVITED)
                    .build();
        }
        membership.setRoleKeys(roleKeys);
        membership.setStatusChangedByDocsId(accountDocsId);
        membership.setStatusChangedAt(now);

        String code = utils.newCode();
        if (codeRow == null) {
            codeRow = OneTimeCode.builder().purpose(OneTimeCodePurpose.INVITE).build();
        }
        utils.putNewCodeOn(codeRow, code, INVITE_CODE_WORKS_FOR, now);

        //! Step 11 - save them together, so there is never an invite without its code
        UserAccount savedAccount = account;
        if (account.getId() == null) {
            // TODO: insert user account
            savedAccount = accounts.save(account);
        }
        membership.setUserAccountDocsId(savedAccount.getId());
        // TODO: insert school membership (or update it, when sent again)
        SchoolMembership savedMembership = memberships.save(membership);

        codeRow.setUserAccountDocsId(savedAccount.getId());
        codeRow.setSchoolMembershipDocsId(savedMembership.getId());
        // TODO: insert one time code (or update it, when sent again)
        OneTimeCode savedCode = codes.save(codeRow);
        log.info("[inviteStaff] Step 6: Invite {} saved for staff member {}", savedMembership.getId(), person.getId());

        //! Step 12 - email the code. Always the LAST thing: an email cannot be taken back.
        String worksUntil = Dates.readable(savedCode.getExpiresAt(), school.getDefaultTimeZone());
        boolean emailed = false;
        if (sendTo != null) {
            String login = sendTo;
            emailed = emails.send(sendTo, "You are invited to " + school.getSchoolName() + " on Orbit Sphere",
                    accessUtils.inviteEmailText(person.getFullName(), admin.getFullName(), school.getSchoolName(),
                            roleKeys, login, code, worksUntil, hadLoginAlready, sentAgain));
        }
        log.info("[inviteStaff] Step 7: Invite {} {}", savedMembership.getId(),
                emailed ? "emailed" : showCode ? "code shown to the admin" : "not emailed");
        String nextStep = accessUtils.inviteNextStep(sendTo, emailed, emails.isEnabled(), showCode, worksUntil);

        return new InviteStaffResponse(savedMembership.getId(), savedAccount.getId(), person.getId(),
                person.getFullName(), savedMembership.getStatus(), savedMembership.getRoleKeys(), hadLoginAlready,
                sentAgain, savedCode.getExpiresAt(), emailed, showCode ? code : null, nextStep);
    }
}
